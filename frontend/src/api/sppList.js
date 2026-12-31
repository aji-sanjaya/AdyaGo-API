import api from './client';

export const sppListApi = {
  getOptions: async () => {
    const res = await api.get('/spp-list/options');
    return res.data;
  },

  list: async (params = {}) => {
    const res = await api.get('/spp-list', { params });
    return res.data;
  },

  getShipments: async (sppno) => {
    const res = await api.get('/spp-list/shipments', { params: { sppno } });
    return res.data;
  },

  getPrintData: async (sppno, style = '') => {
    const res = await api.get('/spp-list/print-data', {
      params: { sppno, style: style || undefined },
    });
    return res.data;
  },

  getSyncPrices: async (sppno, versions = {}) => {
    const params = { sppno };
    Object.entries(versions || {}).forEach(([plId, verId]) => {
      if (plId && verId) {
        params[`versions[${plId}]`] = verId;
      }
    });
    const res = await api.get('/spp-list/sync-prices', { params });
    return res.data;
  },

  syncPrice: async (payload) => {
    const res = await api.post('/spp-list/sync-price', payload);
    return res.data;
  },
};
