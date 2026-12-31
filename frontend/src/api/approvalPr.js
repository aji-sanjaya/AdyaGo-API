import api from './client';

export const approvalPrApi = {
  getOptions: () => api.get('/approval-pr/options').then((r) => r.data),
  list: (params) => api.get('/approval-pr', { params }).then((r) => r.data),
  getDetail: (id) => api.get(`/approval-pr/${id}`).then((r) => r.data),
  process: (id, payload) => api.post(`/approval-pr/${id}/process`, payload).then((r) => r.data),
};
