import api from './client';

export const agingApReportApi = {
  getAging: (params) => api.get('/aging-ap-invoice-report', { params }).then((r) => r.data),
  getOptions: () => api.get('/aging-ap-invoice-report/options').then((r) => r.data),
};
