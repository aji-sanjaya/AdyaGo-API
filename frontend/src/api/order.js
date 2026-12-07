import api, { getActiveSessionToken } from './client';
import { idempiereConfig } from '../config/idempiere';

const inflightRequests = new Map();

const dedupedGet = async (url, options = {}) => {
  const cacheKey = `${url}_${JSON.stringify(options.params || {})}`;
  if (inflightRequests.has(cacheKey)) {
    return inflightRequests.get(cacheKey);
  }

  const promise = api
    .get(url, options)
    .then((res) => {
      inflightRequests.delete(cacheKey);
      return res.data;
    })
    .catch((err) => {
      inflightRequests.delete(cacheKey);
      throw err;
    });

  inflightRequests.set(cacheKey, promise);
  return promise;
};

const masterOptionsCache = new Map();
const masterOptionsPromises = new Map();

export const getCachedMasterOptions = (params = {}) => {
  const cacheKey = `${params.client_id || ''}_${params.org_id || ''}`;
  if (masterOptionsCache.has(cacheKey)) {
    return masterOptionsCache.get(cacheKey);
  }
  try {
    const raw = sessionStorage.getItem(`adyago_order_opts_${cacheKey}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      masterOptionsCache.set(cacheKey, parsed);
      return parsed;
    }
  } catch {}
  return null;
};

export const clearMasterOptionsCache = () => {
  masterOptionsCache.clear();
  masterOptionsPromises.clear();
  inflightRequests.clear();
  try {
    Object.keys(sessionStorage).forEach((k) => {
      if (k.startsWith('adyago_order_opts_')) {
        sessionStorage.removeItem(k);
      }
    });
  } catch {}
};

export const orderApi = {
  getOrders: async (params = {}) => {
    return dedupedGet('/orders', { params });
  },

  getOrder: async (id) => {
    return dedupedGet(`/orders/${id}`);
  },

  getOrderDetail: async (id) => {
    return dedupedGet(`/orders/${id}`);
  },

  getOrderLines: async (id) => {
    return dedupedGet(`/orders/${id}/lines`);
  },

  getOrderCounts: async (id) => {
    return dedupedGet(`/orders/${id}/counts`);
  },

  getMasterOptions: async (paramsOrClientId = {}, userIdOrForce = false, maybeToken = '') => {
    let params = {};
    let forceRefresh = false;

    if (typeof paramsOrClientId === 'object' && paramsOrClientId !== null) {
      params = paramsOrClientId;
      forceRefresh = Boolean(userIdOrForce);
    } else {
      params = { client_id: paramsOrClientId };
      if (typeof userIdOrForce === 'boolean') {
        forceRefresh = userIdOrForce;
      } else if (typeof userIdOrForce === 'number' || typeof userIdOrForce === 'string') {
        params.user_id = userIdOrForce;
      }
    }

    const cacheKey = `${params.client_id || ''}_${params.org_id || ''}`;
    if (!forceRefresh) {
      const cached = getCachedMasterOptions(params);
      if (cached) return cached;
    }
    if (!forceRefresh && masterOptionsPromises.has(cacheKey)) {
      return masterOptionsPromises.get(cacheKey);
    }

    const fetchPromise = api
      .get('/orders/options', { params })
      .then((response) => {
        masterOptionsCache.set(cacheKey, response.data);
        try {
          sessionStorage.setItem(`adyago_order_opts_${cacheKey}`, JSON.stringify(response.data));
        } catch {}
        masterOptionsPromises.delete(cacheKey);
        return response.data;
      })
      .catch((err) => {
        masterOptionsPromises.delete(cacheKey);
        throw err;
      });

    masterOptionsPromises.set(cacheKey, fetchPromise);
    return fetchPromise;
  },

  getVendors: async (params = {}) => {
    return dedupedGet('/orders/vendors', { params });
  },

  searchVendors: async (clientId, search = '') => {
    return dedupedGet('/orders/vendors', { params: { client_id: clientId, search } });
  },

  getContacts: async (bpartnerId, search = '') => {
    return dedupedGet('/orders/contacts', { params: { bpartner_id: bpartnerId, search } });
  },

  searchContacts: async (clientId, bpartnerId, search = '') => {
    const bpId = bpartnerId || clientId;
    return dedupedGet('/orders/contacts', {
      params: { client_id: clientId, bpartner_id: bpId, search: search || '' },
    });
  },

  downloadAttachment: (id, filename) => {
    const url = `${idempiereConfig.api.baseUrl}/orders/${id}/attachments/${encodeURIComponent(filename)}?download=true`;
    window.open(url, '_blank');
  },

  getProducts: async (params = {}) => {
    return dedupedGet('/orders/products', { params });
  },

  getCharges: async (params = {}) => {
    return dedupedGet('/orders/charges', { params });
  },

  getRequisitionLines: async (params = {}) => {
    return dedupedGet('/orders/requisition-lines', { params });
  },

  getRequisitionLineDetail: async (id, params = {}) => {
    return dedupedGet(`/orders/requisition-line/${id}`, { params });
  },

  createOrder: async (data, paramsOrToken = {}, maybeToken = '') => {
    let params = {};
    let token = '';
    if (typeof paramsOrToken === 'string') {
      token = paramsOrToken;
    } else if (paramsOrToken && typeof paramsOrToken === 'object') {
      params = paramsOrToken;
      token = typeof maybeToken === 'string' ? maybeToken : '';
    }
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await api.post('/orders', data, { params, headers });
    return response.data;
  },

  updateOrder: async (id, data, token = '') => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await api.put(`/orders/${id}`, data, { headers });
    return response.data;
  },

  deleteOrder: async (id, token = '') => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await api.delete(`/orders/${id}`, { headers });
    return response.data;
  },

  createOrderLine: async (id, data, paramsOrToken = {}, maybeToken = '') => {
    let params = {};
    let token = '';
    if (typeof paramsOrToken === 'string') {
      token = paramsOrToken;
    } else if (paramsOrToken && typeof paramsOrToken === 'object') {
      params = paramsOrToken;
      token = typeof maybeToken === 'string' ? maybeToken : '';
    }
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await api.post(`/orders/${id}/lines`, data, { params, headers });
    return response.data;
  },

  updateOrderLine: async (id, lineId, data, token = '') => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await api.put(`/orders/${id}/lines/${lineId}`, data, { headers });
    return response.data;
  },

  deleteOrderLine: async (id, lineId, token = '') => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await api.delete(`/orders/${id}/lines/${lineId}`, { headers });
    return response.data;
  },

  processOrder: async (id, docAction, token = '') => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await api.post(`/orders/${id}/process`, { doc_action: docAction }, { headers });
    return response.data;
  },

  getAttachments: async (id) => {
    return dedupedGet(`/orders/${id}/attachments`);
  },

  uploadAttachment: async (id, file, token = '') => {
    const formData = new FormData();
    formData.append('file', file);
    const headers = {
      'Content-Type': 'multipart/form-data',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    const response = await api.post(`/orders/${id}/attachments`, formData, { headers });
    return response.data;
  },

  deleteAttachment: async (id, filename, token = '') => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await api.delete(`/orders/${id}/attachments/${encodeURIComponent(filename)}`, { headers });
    return response.data;
  },

  getAttachmentDownloadUrl: (id, filename, download = false) => {
    const token = getActiveSessionToken();
    const query = [
      download ? 'download=true' : '',
      token ? `token=${encodeURIComponent(token)}` : '',
    ].filter(Boolean).join('&');
    return `${idempiereConfig.api.baseUrl}/orders/${id}/attachments/${encodeURIComponent(filename)}${query ? `?${query}` : ''}`;
  },

  getChat: async (id) => {
    return dedupedGet(`/orders/${id}/chat`);
  },

  sendChatMessage: async (id, message, file = null, clientID = 0, userID = 0, token = '') => {
    const formData = new FormData();
    if (message) formData.append('message', message);
    if (file) formData.append('image', file);
    if (clientID) formData.append('client_id', String(clientID));
    if (userID) formData.append('user_id', String(userID));
    const headers = {
      'Content-Type': 'multipart/form-data',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    const response = await api.post(`/orders/${id}/chat`, formData, { headers });
    return response.data;
  },

  getChatAttachmentUrl: (chatEntryId, filename) => {
    return `${idempiereConfig.api.baseUrl}/orders/chat/attachments/${chatEntryId}/${encodeURIComponent(filename)}`;
  },

  getChangeLogs: async (id) => {
    return dedupedGet(`/orders/${id}/changelogs`);
  },

  getLinkedRequisitions: async (id) => {
    return dedupedGet(`/orders/${id}/requisitions`);
  },

  getLinkedReceipts: async (id) => {
    return dedupedGet(`/orders/${id}/receipts`);
  },

  getAuthorizers: async (id) => {
    return api.get(`/orders/${id}/authorizers`).then((res) => res.data);
  },

  getReadiness: async (params = {}) => {
    const response = await api.get('/orders/readiness', { params });
    return response.data;
  },

  syncReadiness: async (params = {}) => {
    const response = await api.post('/orders/readiness/sync', null, { params });
    return response.data;
  },

  downloadSync2Pack: async (params = {}) => {
    const response = await api.get('/orders/readiness/sync-2pack', {
      params,
      responseType: 'blob',
    });
    return response;
  },

  getModuleConfig: async () => {
    const response = await api.get('/orders/module-config');
    return response.data;
  },

  saveModuleConfig: async (payload) => {
    const response = await api.put('/orders/module-config', payload);
    return response.data;
  },
};

