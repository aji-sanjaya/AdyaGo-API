import api from './client';

export const procurementReportApi = {
  getReport: (params) => api.get('/procurement-report', { params }).then((r) => r.data),
  getOptions: () => api.get('/procurement-report/options').then((r) => r.data),
};
