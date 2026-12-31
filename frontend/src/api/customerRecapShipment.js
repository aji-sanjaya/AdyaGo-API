import api from './client';

export const customerRecapShipmentApi = {
  getOptions: async () => {
    const res = await api.get('/customer-recap-shipment/options');
    return res.data;
  },

  getReport: async (params = {}) => {
    const res = await api.get('/customer-recap-shipment', { params });
    return res.data;
  },
};
