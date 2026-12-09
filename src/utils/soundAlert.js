let sharedAudioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Synthesizes a crisp, non-intrusive 2-tone emergency dispatch chime
 * using the browser's built-in Web Audio API.
 */
export function playAlertChime(variant = 'critical', isMuted = false) {
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const notes =
    variant === 'critical'
      ? [
          { freq: 880, start: 0, duration: 0.14 },
          { freq: 660, start: 0.16, duration: 0.18 },
        ]
      : [
          { freq: 587.33, start: 0, duration: 0.11 },
          { freq: 783.99, start: 0.13, duration: 0.15 },
        ];

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = variant === 'critical' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(note.freq, now + note.start);

    gain.gain.setValueAtTime(0.001, now + note.start);
    gain.gain.exponentialRampToValueAtTime(0.08, now + note.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      now + note.start + note.duration,
    );

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + note.start);
    osc.stop(now + note.start + note.duration + 0.02);
  }
}
