const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export function getToken() {
  try {
    return localStorage.getItem('krikbuzz_token') || '';
  } catch {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem('krikbuzz_token', token);
    else localStorage.removeItem('krikbuzz_token');
  } catch {
    // ignore storage quota errors
  }
}

export function getWsUrl(matchId, since) {
  const configured = import.meta.env.VITE_WS_URL;
  let base;
  if (configured) {
    base = configured.replace(/\/$/, '');
  } else if (API_BASE) {
    base = API_BASE.replace(/^http/, 'ws');
  } else {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    base = `${proto}//${window.location.host}`;
  }
  const params = new URLSearchParams({ matchId });
  if (since !== null && since !== undefined) {
    params.set('since', String(since));
  }
  return `${base}/ws?${params.toString()}`;
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const authToken = token ?? getToken();
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    err.retryAfterSec = data.retryAfterSec;
    throw err;
  }
  return data;
}

export const api = {
  signup: (payload) => apiRequest('/api/auth/signup', { method: 'POST', body: payload }),
  login: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload }),
  me: () => apiRequest('/api/auth/me'),
  getMatches: () => apiRequest('/api/matches'),
  getMatch: (id) => apiRequest(`/api/matches/${encodeURIComponent(id)}`),
  getBalls: (id, since = 0) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/balls?since=${since}`),
  getMyPredictions: (id) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/predictions/me`),
  submitPrediction: (id, payload) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/predictions`, {
      method: 'POST',
      body: payload,
    }),
  getLeaderboard: (id) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/leaderboard`),
  getChat: (id) => apiRequest(`/api/matches/${encodeURIComponent(id)}/chat`),
  sendChat: (id, text) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/chat`, {
      method: 'POST',
      body: { text },
    }),
  askMatch: (id, question) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/ask`, {
      method: 'POST',
      body: { question },
    }),
  simulate: (id, payload = {}) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/simulate`, {
      method: 'POST',
      body: payload,
    }),
  syncMatches: (force = false) =>
    apiRequest('/api/matches/sync', {
      method: 'POST',
      body: { force },
    }),
};
