import api, { getActiveSessionToken } from './client';
import { idempiereConfig } from '../config/idempiere';

export const receiptApi = {
  getReceipts: async (params = {}) => {
    const res = await api.get('/receipts', { params });
    return res.data;
  },

  getMasterOptions: async (params = {}) => {
    const res = await api.get('/receipts/options', { params });
    return res.data;
  },

  getVendors: async (params = {}) => {
    const res = await api.get('/receipts/vendors', { params });
    return res.data;
  },

  getOpenPOLines: async (orderId) => {
    const res = await api.get(`/receipts/po-lines/${orderId}`);
    return res.data;
  },

  getReceiptDetail: async (id) => {
    const res = await api.get(`/receipts/${id}`);
    return res.data;
  },

  getReceiptLines: async (id) => {
    const res = await api.get(`/receipts/${id}/lines`);
    return res.data;
  },

  getReceiptCounts: async (id) => {
    const res = await api.get(`/receipts/${id}/counts`);
    return res.data;
  },

  getLinkedOrders: async (id) => {
    const res = await api.get(`/receipts/${id}/orders`);
    return res.data;
  },

  createReceipt: async (payload) => {
    const res = await api.post('/receipts', payload);
    return res.data;
  },

  updateReceipt: async (id, payload) => {
    const res = await api.put(`/receipts/${id}`, payload);
    return res.data;
  },

  deleteReceipt: async (id) => {
    const res = await api.delete(`/receipts/${id}`);
    return res.data;
  },

  processReceipt: async (id, docAction) => {
    const res = await api.post(`/receipts/${id}/process`, { doc_action: docAction });
    return res.data;
  },

  createReceiptLine: async (id, payload) => {
    const res = await api.post(`/receipts/${id}/lines`, payload);
    return res.data;
  },

  updateReceiptLine: async (id, lineId, payload) => {
    const res = await api.put(`/receipts/${id}/lines/${lineId}`, payload);
    return res.data;
  },

  deleteReceiptLine: async (id, lineId) => {
    const res = await api.delete(`/receipts/${id}/lines/${lineId}`);
    return res.data;
  },

  copyLinesFromPO: async (id, payload) => {
    const res = await api.post(`/receipts/${id}/from-po`, payload);
    return res.data;
  },

  // Attachments
  getAttachments: async (id) => {
    const res = await api.get(`/receipts/${id}/attachments`);
    return res.data;
  },

  uploadAttachment: async (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const token = getActiveSessionToken();
    const res = await api.post(`/receipts/${id}/attachments`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    return res.data;
  },

  getAttachmentDownloadUrl: (id, fileName, forceDownload = false) => {
    const token = getActiveSessionToken();
    const query = [
      forceDownload ? 'download=1' : '',
      token ? `token=${encodeURIComponent(token)}` : '',
    ]
      .filter(Boolean)
      .join('&');
    return `${idempiereConfig.api.baseUrl}/receipts/${id}/attachments/${encodeURIComponent(fileName)}${
      query ? `?${query}` : ''
    }`;
  },

  downloadAttachment: async (id, fileName) => {
    const res = await api.get(`/receipts/${id}/attachments/${encodeURIComponent(fileName)}`, {
      params: { download: 1 },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  deleteAttachment: async (id, fileName) => {
    const res = await api.delete(`/receipts/${id}/attachments/${encodeURIComponent(fileName)}`);
    return res.data;
  },

  // Discussions (Chat)
  getChat: async (id) => {
    const res = await api.get(`/receipts/${id}/chat`);
    return res.data;
  },

  sendChatMessage: async (id, { message, file, clientId, userId }) => {
    const formData = new FormData();
    if (message) formData.append('message', message);
    if (file) formData.append('image', file);
    if (clientId) formData.append('client_id', String(clientId));
    if (userId) formData.append('user_id', String(userId));
    const token = getActiveSessionToken();
    const res = await api.post(`/receipts/${id}/chat`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    return res.data;
  },

  getChatAttachmentUrl: (chatEntryId, filename) => {
    const token = getActiveSessionToken();
    return `${idempiereConfig.api.baseUrl}/receipts/chat/attachments/${chatEntryId}/${encodeURIComponent(filename)}${
      token ? `?token=${encodeURIComponent(token)}` : ''
    }`;
  },

  // Audit Logs (ChangeLogs) & Workflow Authorizers
  getChangeLogs: async (id) => {
    const res = await api.get(`/receipts/${id}/changelogs`);
    return res.data;
  },

  getJournals: async (id) => {
    const res = await api.get(`/receipts/${id}/journals`);
    return res.data;
  },

  repostReceipt: async (id) => {
    const res = await api.post(`/receipts/${id}/repost`);
    return res.data;
  },

  getAuthorizers: async (id) => {
    const res = await api.get(`/receipts/${id}/authorizers`);
    return res.data;
  },

  // Schema & Configuration Readiness
  getReadiness: async (params = {}) => {
    const res = await api.get('/receipts/readiness', { params });
    return res.data;
  },

  syncReadiness: async (params = {}) => {
    const res = await api.post('/receipts/readiness/sync', null, { params });
    return res.data;
  },

  downloadSync2Pack: async (params = {}) => {
    const res = await api.get('/receipts/readiness/sync-2pack', {
      params,
      responseType: 'blob',
    });
    return res;
  },

  getModuleConfig: async () => {
    const res = await api.get('/receipts/module-config');
    return res.data;
  },

  saveModuleConfig: async (payload) => {
    const res = await api.put('/receipts/module-config', payload);
    return res.data;
  },
};
