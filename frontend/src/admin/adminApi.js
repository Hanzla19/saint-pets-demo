import axios from 'axios';

const http = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', withCredentials: true, timeout: 30000 });

// Any 401 from a protected call means the session ended: tell the auth context.
http.interceptors.response.use((r) => r, (e) => {
  const url = e.config?.url || '';
  if (e.response?.status === 401 && !url.includes('/auth/login') && !url.endsWith('/auth/me')) window.dispatchEvent(new Event('admin-unauthorized'));
  return Promise.reject(e);
});

const d = (p) => p.then((r) => r.data);
const clean = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== '' && v != null));

export const adminApi = {
  login: (email, password) => d(http.post('/admin/auth/login', { email, password })),
  logout: () => d(http.post('/admin/auth/logout')),
  me: () => d(http.get('/admin/auth/me')),
  changePassword: (body) => d(http.put('/admin/auth/password', body)),
  stats: () => d(http.get('/admin/stats')),
  members: (params) => d(http.get('/admin/members', { params: clean(params) })),
  member: (id) => d(http.get(`/admin/members/${id}`)),
  updateMember: (id, body) => d(http.put(`/admin/members/${id}`, body)),
  pets: (params) => d(http.get('/admin/pets', { params: clean(params) })),
  updatePet: (id, body) => d(http.put(`/admin/pets/${id}`, body)),
  deletePet: (id) => d(http.delete(`/admin/pets/${id}`)),
  memberships: (params) => d(http.get('/admin/memberships', { params: clean(params) })),
  updateMembership: (id, body) => d(http.patch(`/admin/memberships/${id}`, body)),
  expireOverdue: () => d(http.post('/admin/memberships/expire-overdue')),
  payments: (params) => d(http.get('/admin/payments', { params: clean(params) })),
  discounts: () => d(http.get('/admin/discounts')),
  createDiscount: (body) => d(http.post('/admin/discounts', body)),
  updateDiscount: (id, body) => d(http.put(`/admin/discounts/${id}`, body)),
  appliedDiscounts: (params) => d(http.get('/admin/discounts/applied', { params: clean(params) })),
  settings: () => d(http.get('/admin/settings')),
  updateSettings: (body) => d(http.put('/admin/settings', body)),
  plans: () => d(http.get('/admin/plans')),
  updatePlan: (id, body) => d(http.put(`/admin/plans/${id}`, body)),
  requests: (params) => d(http.get('/admin/assistance', { params: clean(params) })),
  request: (id) => d(http.get(`/admin/assistance/${id}`)),
  setRequestStatus: (id, body) => d(http.patch(`/admin/assistance/${id}/status`, body)),
  addRequestNote: (id, text) => d(http.post(`/admin/assistance/${id}/notes`, { text })),
  updateRequest: (id, body) => d(http.put(`/admin/assistance/${id}`, body)),
  documentBlob: (id, download = false) => http.get(`/admin/documents/${id}`, { params: download ? { download: 1 } : {}, responseType: 'blob' }).then((r) => r.data),
  renewalLink: (membershipId, send = false) => d(http.post(`/admin/memberships/${membershipId}/renewal-link`, { send })),
  qrInfo: () => d(http.get('/admin/qr/info')),
  qrBlob: (format, download = false) => http.get('/admin/qr', { params: { format, size: 1024, download }, responseType: 'blob' }).then((r) => r.data),
  audit: (params) => d(http.get('/admin/audit', { params: clean(params) })),
  exportMembers: (params) => http.get('/admin/members/export', { params: clean(params), responseType: 'blob' }).then((r) => ({ blob: r.data, filename: /filename="([^"]+)"/.exec(r.headers['content-disposition'] || '')?.[1] || 'saint-pets-members.csv' })),
};

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
