const BASE = import.meta.env.VITE_API_URL || '';
const REQUEST_TIMEOUT_MS = 10000;

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
      signal: options.signal ?? controller.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Request timed out. Please try again.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error body */ }
  if (!res.ok) {
    const msg = [data?.error, ...(data?.details || [])].filter(Boolean).join(': ') || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) });

export const api = {
  list: (params) => request(`/api/incidents?${new URLSearchParams(params)}`),
  get: (id) => request(`/api/incidents/${id}`),
  create: (body) => post('/api/incidents', body),
  changeStatus: (id, status, message) => post(`/api/incidents/${id}/status`, { status, message }),
  addNote: (id, message) => post(`/api/incidents/${id}/notes`, { message }),
  remove: (id) => request(`/api/incidents/${id}`, { method: 'DELETE' }),
  stats: () => request('/api/incidents/stats'),
};