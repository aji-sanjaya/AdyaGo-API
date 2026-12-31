import api from './client';

export const agingArReportApi = {
  getAging: (params) => api.get('/aging-ar-invoice-report', { params }).then((r) => r.data),
  getOptions: () => api.get('/aging-ar-invoice-report/options').then((r) => r.data),
};
