import api from './client';

export const apInvoiceApi = {
  getInvoices: async (params = {}) => {
    const res = await api.get('/ap-invoices', { params });
    return res.data;
  },

  getMasterOptions: async (params = {}) => {
    const res = await api.get('/ap-invoices/options', { params });
    return res.data;
  },

  getReceiptLines: async (params = {}) => {
    const res = await api.get('/ap-invoices/receipt-lines', { params });
    return res.data;
  },

  getInvoiceDetail: async (id) => {
    const res = await api.get(`/ap-invoices/${id}`);
    return res.data;
  },

  createInvoice: async (payload) => {
    const res = await api.post('/ap-invoices', payload);
    return res.data;
  },

  updateInvoice: async (id, payload) => {
    const res = await api.put(`/ap-invoices/${id}`, payload);
    return res.data;
  },

  deleteInvoice: async (id) => {
    const res = await api.delete(`/ap-invoices/${id}`);
    return res.data;
  },

  processInvoice: async (id, docAction) => {
    const res = await api.post(`/ap-invoices/${id}/process`, { doc_action: docAction });
    return res.data;
  },

  createInvoiceLine: async (id, payload) => {
    const res = await api.post(`/ap-invoices/${id}/lines`, payload);
    return res.data;
  },

  updateInvoiceLine: async (id, lineId, payload) => {
    const res = await api.put(`/ap-invoices/${id}/lines/${lineId}`, payload);
    return res.data;
  },

  deleteInvoiceLine: async (id, lineId) => {
    const res = await api.delete(`/ap-invoices/${id}/lines/${lineId}`);
    return res.data;
  },

  importFromReceipt: async (id, lines) => {
    const res = await api.post(`/ap-invoices/${id}/from-receipt`, { lines });
    return res.data;
  },

  getCounts: async (id) => {
    const res = await api.get(`/ap-invoices/${id}/counts`);
    return res.data;
  },

  getLinkedOrders: async (id) => {
    const res = await api.get(`/ap-invoices/${id}/orders`);
    return res.data;
  },

  getLinkedReceipts: async (id) => {
    const res = await api.get(`/ap-invoices/${id}/receipts`);
    return res.data;
  },

  getAttachments: async (id) => {
    const res = await api.get(`/ap-invoices/${id}/attachments`);
    return res.data;
  },

  uploadAttachment: async (id, file) => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await api.post(`/ap-invoices/${id}/attachments`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  downloadAttachmentBlob: async (id, fileName) => {
    const res = await api.get(`/ap-invoices/${id}/attachments/${encodeURIComponent(fileName)}`, {
      responseType: 'blob',
    });
    return res.data;
  },

  deleteAttachment: async (id, fileName) => {
    const res = await api.delete(`/ap-invoices/${id}/attachments/${encodeURIComponent(fileName)}`);
    return res.data;
  },

  getChat: async (id) => {
    const res = await api.get(`/ap-invoices/${id}/chat`);
    return res.data;
  },

  sendChatMessage: async (id, message, file = null) => {
    const fd = new FormData();
    if (message) fd.append('message', message);
    if (file) fd.append('file', file);
    const res = await api.post(`/ap-invoices/${id}/chat`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  getChangeLogs: async (id) => {
    const res = await api.get(`/ap-invoices/${id}/changelogs`);
    return res.data;
  },

  getJournals: async (id) => {
    const res = await api.get(`/ap-invoices/${id}/journals`);
    return res.data;
  },

  repostInvoice: async (id) => {
    const res = await api.post(`/ap-invoices/${id}/repost`);
    return res.data;
  },

  getReadiness: async (params = {}) => {
    const res = await api.get('/ap-invoices/readiness', { params });
    return res.data;
  },

  syncReadiness: async (params = {}) => {
    const res = await api.post('/ap-invoices/readiness/sync', {}, { params });
    return res.data;
  },

  downloadSync2Pack: async (params = {}) => {
    const res = await api.get('/ap-invoices/readiness/sync-2pack', { params, responseType: 'blob' });
    return res;
  },

  getModuleConfig: async () => {
    const res = await api.get('/ap-invoices/module-config');
    return res.data;
  },

  saveModuleConfig: async (payload) => {
    const res = await api.put('/ap-invoices/module-config', payload);
    return res.data;
  },
};
