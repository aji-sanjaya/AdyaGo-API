import api from './client';

export const poReportApi = {
  getReport: (params) => api.get('/purchase-order-report', { params }).then((r) => r.data),
  getOptions: () => api.get('/purchase-order-report/options').then((r) => r.data),
};
