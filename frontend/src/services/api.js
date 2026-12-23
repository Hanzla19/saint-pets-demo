import axios from 'axios';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', timeout: 20000 });

export const getSettings = () => api.get('/public/settings').then((r) => r.data);
export const getPlans = () => api.get('/public/plans').then((r) => r.data);
export const getMemberCount = () => api.get('/public/member-count').then((r) => r.data);
export const getQuote = (planKey, petCount) => api.post('/public/quote', { planKey, petCount }).then((r) => r.data);
export const registerMember = (payload) => api.post('/public/register', payload).then((r) => r.data);
export const getRegistrationStatus = (sessionId) =>
  api.get('/public/registration-status', { params: { session_id: sessionId } }).then((r) => r.data);

export const submitAssistance = (formData, onProgress) =>
  api.post('/public/assistance', formData, { timeout: 120000, onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)) }).then((r) => r.data);
export const getRenewal = (token) => api.get(`/public/renewal/${encodeURIComponent(token)}`).then((r) => r.data);
export const startRenewal = (token, body) => api.post(`/public/renewal/${encodeURIComponent(token)}`, body).then((r) => r.data);

/** Normalises any failure into { message, fields } where fields maps "owner.email" -> message. */
export function apiError(e) {
  const data = e?.response?.data;
  const fields = {};
  (data?.details || []).forEach((d) => { if (d.field) fields[d.field] = d.message; });
  const message = data?.error && data.error !== 'Validation failed'
    ? data.error
    : e?.response ? 'Please check the highlighted fields.' : 'We couldn\u2019t reach the server. Check your connection and try again.';
  return { message, fields };
}
