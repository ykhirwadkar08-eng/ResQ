const TOKEN_KEY = 'resq_auth_token_v1';
const SESSION_KEY = 'resq_citizen_session_v1';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getCitizenSessionId() {
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `sess-${crypto.randomUUID()}`;
      localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return 'sess-ephemeral';
  }
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    'X-Session-Id': getCitizenSessionId(),
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    const err = new Error('Static hosting fallback (no API backend)');
    err.status = 404;
    throw err;
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(payload.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.payload = payload;
    throw err;
  }
  return payload;
}

export function isOfflineFallbackError(err) {
  if (!err) return false;
  if (err.status === 404 || err.status === 405 || !err.status) return true;
  return /404|failed to fetch|network|static hosting/i.test(err.message || '');
}

export function subscribeRealtimeStream(onEvent) {
  const source = new EventSource('/api/stream');
  const events = [
    'incident:created',
    'incident:updated',
    'assessment:created',
    'resource:updated',
    'dispatch:created',
    'shelter:updated',
    'team:updated',
    'volunteer:updated',
    'alert:created',
    'simulation:tick',
  ];

  const handlers = events.map((evtName) => {
    const handler = (e) => {
      try {
        onEvent(evtName, JSON.parse(e.data));
      } catch {
        onEvent(evtName, {});
      }
    };
    source.addEventListener(evtName, handler);
    return [evtName, handler];
  });

  return () => {
    for (const [evtName, handler] of handlers) {
      source.removeEventListener(evtName, handler);
    }
    source.close();
  };
}
