import api from './client';

export const salesCostingApi = {
  getOptions: () => api.get('/sales-costing/options').then((r) => r.data),
  list: (params) => api.get('/sales-costing', { params }).then((r) => r.data),
};
