import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Load .env from project root if present (without extra dependencies)
function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

const PORT = Number(process.env.PORT) || 3001;
const MAX_BODY_BYTES = 12 * 1024 * 1024; // ~12MB base64 audio limit
const GEMINI_MODEL = 'gemini-2.5-flash';

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    incident_type: {
      type: 'STRING',
      enum: ['FIRE', 'FLOOD', 'MEDICAL', 'ACCIDENT', 'OTHER'],
    },
    incident_title: { type: 'STRING', nullable: true },
    description: { type: 'STRING', nullable: true },
    suggested_priority: {
      type: 'STRING',
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    },
    location_text: { type: 'STRING', nullable: true },
    injuries_reported: { type: 'BOOLEAN', nullable: true },
    people_trapped: { type: 'BOOLEAN', nullable: true },
    hazards: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    additional_information_needed: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    transcription: { type: 'STRING', nullable: true },
  },
  required: [
    'incident_type',
    'incident_title',
    'description',
    'suggested_priority',
    'hazards',
    'additional_information_needed',
  ],
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function analyzeWithGemini({ audioBase64, mimeType, language }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the backend server.');
    err.status = 503;
    throw err;
  }

  const prompt = [
    'You are RESQ-AI, an emergency dispatch intake assistant for Pune, India.',
    'Listen carefully to the citizen audio recording (which may be in English, Hindi, Marathi, or mixed speech, with background noise, incomplete sentences, or repetition).',
    'Extract structured emergency incident details.',
    'Rules:',
    '- Do NOT invent coordinates, addresses, or facts not supported by the audio.',
    '- If a field cannot be determined confidently, return null (or empty array).',
    '- incident_type must be one of FIRE, FLOOD, MEDICAL, ACCIDENT, OTHER.',
    '- suggested_priority must be one of LOW, MEDIUM, HIGH, CRITICAL.',
    `- Preferred UI language context: ${language || 'en'}. Keep incident_title and description clear and concise in English so dispatchers can act immediately, while preserving any spoken location_text.`,
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const err = new Error(`Gemini API error (${response.status}): ${errText.slice(0, 200)}`);
    err.status = 502;
    throw err;
  }

  const payload = await response.json();
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    const err = new Error('Gemini returned an empty response.');
    err.status = 502;
    throw err;
  }

  return JSON.parse(rawText);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  if (req.url === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      model: GEMINI_MODEL,
    });
    return;
  }

  if (req.url === '/api/analyze-emergency-audio' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const { audioBase64, mimeType, language } = body || {};

      if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 100) {
        sendJson(res, 400, { error: 'Recorded audio is empty or invalid.' });
        return;
      }

      const extracted = await analyzeWithGemini({ audioBase64, mimeType, language });
      sendJson(res, 200, { ok: true, data: extracted });
    } catch (err) {
      if (err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'Audio recording is too long. Please keep it under 60 seconds.' });
        return;
      }
      if (err.message === 'INVALID_JSON') {
        sendJson(res, 400, { error: 'Invalid JSON request body.' });
        return;
      }
      sendJson(res, err.status || 500, {
        error: err.message || 'Unable to process audio with Gemini AI.',
      });
    }
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`RESQ backend listening on http://localhost:${PORT}`);
});
