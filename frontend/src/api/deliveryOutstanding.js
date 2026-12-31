import api from './client';

export const deliveryOutstandingApi = {
  getOptions: async () => {
    const res = await api.get('/delivery-outstanding/options');
    return res.data;
  },

  getReport: async (params = {}) => {
    const res = await api.get('/delivery-outstanding', { params });
    return res.data;
  },
};
