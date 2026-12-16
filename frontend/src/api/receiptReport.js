import api from './client';

export const receiptReportApi = {
  getReport: (params) => api.get('/material-receipt-reports', { params }).then((r) => r.data),
  getOptions: () => api.get('/material-receipt-reports/options').then((r) => r.data),
};
