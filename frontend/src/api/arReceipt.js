import api from './client';

export const arReceiptApi = {
  getReceipts: (params) => api.get('/ar-receipts', { params }).then((r) => r.data),
  getOptions: () => api.get('/ar-receipts/options').then((r) => r.data),
  getReadiness: () => api.get('/ar-receipts/readiness').then((r) => r.data),
  getModuleConfig: () => api.get('/ar-receipts/module-config').then((r) => r.data),
  saveModuleConfig: (payload) => api.put('/ar-receipts/module-config', payload).then((r) => r.data),
  getReceiptDetail: (id) => api.get(`/ar-receipts/${id}`).then((r) => r.data),
  createReceipt: (payload) => api.post('/ar-receipts', payload).then((r) => r.data),
  updateReceipt: (id, payload) => api.put(`/ar-receipts/${id}`, payload).then((r) => r.data),
  deleteReceipt: (id) => api.delete(`/ar-receipts/${id}`).then((r) => r.data),
  processReceipt: (id, docAction) =>
    api.post(`/ar-receipts/${id}/process`, { doc_action: docAction }).then((r) => r.data),

  // Allocations
  getOpenInvoices: (id, params) => api.get(`/ar-receipts/${id}/open-invoices`, { params }).then((r) => r.data),
  storeAllocation: (id, payload) => api.post(`/ar-receipts/${id}/allocations`, payload).then((r) => r.data),
  storeBatchAllocation: (id, invoices) =>
    api.post(`/ar-receipts/${id}/allocations/batch`, { invoices }).then((r) => r.data),
  updateAllocation: (id, allocId, payload) =>
    api.put(`/ar-receipts/${id}/allocations/${allocId}`, payload).then((r) => r.data),
  deleteAllocations: (id, lineIds) =>
    api.delete(`/ar-receipts/${id}/allocations`, { data: { line_ids: lineIds } }).then((r) => r.data),

  // Journals & Counts
  getJournals: (id) => api.get(`/ar-receipts/${id}/journals`).then((r) => r.data),
  repostReceipt: (id) => api.post(`/ar-receipts/${id}/repost`).then((r) => r.data),
  getCounts: (id) => api.get(`/ar-receipts/${id}/counts`).then((r) => r.data),

  // Attachments
  getAttachments: (id) => api.get(`/ar-receipts/${id}/attachments`).then((r) => r.data),
  uploadAttachment: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post(`/ar-receipts/${id}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  downloadAttachmentBlob: (id, filename) =>
    api
      .get(`/ar-receipts/${id}/attachments/${encodeURIComponent(filename)}`, { responseType: 'blob' })
      .then((r) => r.data),
  deleteAttachment: (id, filename) =>
    api.delete(`/ar-receipts/${id}/attachments/${encodeURIComponent(filename)}`).then((r) => r.data),

  // Chat / Discussion
  getChat: (id) => api.get(`/ar-receipts/${id}/chat`).then((r) => r.data),
  sendChat: (id, { message, image }) => {
    const formData = new FormData();
    if (message) formData.append('message', message);
    if (image) formData.append('image', image);
    return api
      .post(`/ar-receipts/${id}/chat`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  getChatAttachmentBlob: (chatEntryId, filename) =>
    api
      .get(`/ar-receipts/chat/attachments/${chatEntryId}/${encodeURIComponent(filename)}`, {
        responseType: 'blob',
      })
      .then((r) => r.data),

  // Audit Logs
  getAuditLogs: (id) => api.get(`/ar-receipts/${id}/audit-logs`).then((r) => r.data),
};
