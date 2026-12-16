import api from './client';

export const apPaymentApi = {
  getPayments: (params) => api.get('/ap-payments', { params }).then((r) => r.data),
  getOptions: () => api.get('/ap-payments/options').then((r) => r.data),
  getReadiness: () => api.get('/ap-payments/readiness').then((r) => r.data),
  getPartnerBankAccounts: (vendorId) =>
    api.get('/ap-payments/partner-bank-accounts', { params: { vendor_id: vendorId } }).then((r) => r.data),
  getPaymentDetail: (id) => api.get(`/ap-payments/${id}`).then((r) => r.data),
  createPayment: (payload) => api.post('/ap-payments', payload).then((r) => r.data),
  updatePayment: (id, payload) => api.put(`/ap-payments/${id}`, payload).then((r) => r.data),
  deletePayment: (id) => api.delete(`/ap-payments/${id}`).then((r) => r.data),
  processPayment: (id, docAction) =>
    api.post(`/ap-payments/${id}/process`, { doc_action: docAction }).then((r) => r.data),

  // Allocations
  getOpenInvoices: (id, params) => api.get(`/ap-payments/${id}/open-invoices`, { params }).then((r) => r.data),
  storeAllocation: (id, payload) => api.post(`/ap-payments/${id}/allocations`, payload).then((r) => r.data),
  updateAllocation: (id, allocId, payload) =>
    api.put(`/ap-payments/${id}/allocations/${allocId}`, payload).then((r) => r.data),
  deleteAllocations: (id, lineIds) =>
    api.delete(`/ap-payments/${id}/allocations`, { data: { line_ids: lineIds } }).then((r) => r.data),

  // Journals & Print
  getJournals: (id) => api.get(`/ap-payments/${id}/journals`).then((r) => r.data),
  repostPayment: (id) => api.post(`/ap-payments/${id}/repost`).then((r) => r.data),
  getPrintData: (id) => api.get(`/ap-payments/${id}/print-data`).then((r) => r.data),
  getCounts: (id) => api.get(`/ap-payments/${id}/counts`).then((r) => r.data),

  // Attachments
  getAttachments: (id) => api.get(`/ap-payments/${id}/attachments`).then((r) => r.data),
  uploadAttachment: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post(`/ap-payments/${id}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  downloadAttachmentBlob: (id, filename) =>
    api
      .get(`/ap-payments/${id}/attachments/${encodeURIComponent(filename)}`, { responseType: 'blob' })
      .then((r) => r.data),
  deleteAttachment: (id, filename) =>
    api.delete(`/ap-payments/${id}/attachments/${encodeURIComponent(filename)}`).then((r) => r.data),

  // Chat / Discussion
  getChat: (id) => api.get(`/ap-payments/${id}/chat`).then((r) => r.data),
  sendChat: (id, { message, image }) => {
    const formData = new FormData();
    if (message) formData.append('message', message);
    if (image) formData.append('image', image);
    return api
      .post(`/ap-payments/${id}/chat`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  getChatAttachmentBlob: (chatEntryId, filename) =>
    api
      .get(`/ap-payments/chat/attachments/${chatEntryId}/${encodeURIComponent(filename)}`, {
        responseType: 'blob',
      })
      .then((r) => r.data),

  // Audit Logs
  getAuditLogs: (id) => api.get(`/ap-payments/${id}/audit-logs`).then((r) => r.data),

  // Static Module Config
  getModuleConfig: () => api.get('/ap-payments/module-config').then((r) => r.data),
  saveModuleConfig: (payload) => api.put('/ap-payments/module-config', payload).then((r) => r.data),
};
