import api from './client';

export const arInvoiceApi = {
  getInvoices: (params) => api.get('/ar-invoices', { params }).then((r) => r.data),
  getMasterOptions: (params) => api.get('/ar-invoices/options', { params }).then((r) => r.data),
  getReadiness: () => api.get('/ar-invoices/readiness').then((r) => r.data),
  getModuleConfig: () => api.get('/ar-invoices/module-config').then((r) => r.data),
  saveModuleConfig: (payload) => api.put('/ar-invoices/module-config', payload).then((r) => r.data),
  getBPartnerDetails: (bpartnerId) =>
    api.get('/ar-invoices/bpartner-details', { params: { bpartner_id: bpartnerId } }).then((r) => r.data),
  getProducts: (params) => api.get('/ar-invoices/products', { params }).then((r) => r.data),

  getDetail: (id) => api.get(`/ar-invoices/${id}`).then((r) => r.data),
  getLines: (id, params) => api.get(`/ar-invoices/${id}/lines`, { params }).then((r) => r.data),
  getShipmentLines: (id, params) =>
    api.get(`/ar-invoices/${id}/shipment-lines`, { params }).then((r) => r.data),

  create: (payload) => api.post('/ar-invoices', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/ar-invoices/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/ar-invoices/${id}`).then((r) => r.data),
  process: (id, docAction) =>
    api.post(`/ar-invoices/${id}/process`, { doc_action: docAction }).then((r) => r.data),

  createLine: (id, payload) => api.post(`/ar-invoices/${id}/lines`, payload).then((r) => r.data),
  updateLine: (id, lineId, payload) =>
    api.put(`/ar-invoices/${id}/lines/${lineId}`, payload).then((r) => r.data),
  deleteLine: (id, lineId) => api.delete(`/ar-invoices/${id}/lines/${lineId}`).then((r) => r.data),

  getAttachments: (id) => api.get(`/ar-invoices/${id}/attachments`).then((r) => r.data),
  uploadAttachment: (id, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return api
      .post(`/ar-invoices/${id}/attachments`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  downloadAttachment: (id, filename) =>
    api
      .get(`/ar-invoices/${id}/attachments/${encodeURIComponent(filename)}`, { responseType: 'blob' })
      .then((r) => r.data),
  deleteAttachment: (id, filename) =>
    api.delete(`/ar-invoices/${id}/attachments/${encodeURIComponent(filename)}`).then((r) => r.data),
  getAuditLogs: (id) => api.get(`/ar-invoices/${id}/audit-logs`).then((r) => r.data),
  getPrintTemplates: (params = {}) =>
    api.get('/ar-invoices/print-templates', { params }).then((r) => r.data),
  savePrintTemplates: (payload) =>
    api.put('/ar-invoices/print-templates', payload).then((r) => r.data),
};
