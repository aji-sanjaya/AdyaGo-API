import api from './client';

export const deliveryScheduleApi = {
  getSalesOrders: (params) => api.get('/delivery-schedules', { params }).then((r) => r.data),
  getMasterOptions: (params) => api.get('/delivery-schedules/options', { params }).then((r) => r.data),
  getReadiness: (params) => api.get('/delivery-schedules/readiness', { params }).then((r) => r.data),
  getModuleConfig: () => api.get('/delivery-schedules/module-config').then((r) => r.data),
  saveModuleConfig: (payload) => api.put('/delivery-schedules/module-config', payload).then((r) => r.data),
  getWarehouses: (orgId) =>
    api.get('/delivery-schedules/warehouses', { params: { org_id: orgId } }).then((r) => r.data),
  getCustomers: (params) => api.get('/delivery-schedules/customers', { params }).then((r) => r.data),
  getBPartnerLocations: (bpartnerId) =>
    api.get('/delivery-schedules/bpartner-locations', { params: { bpartner_id: bpartnerId } }).then((r) => r.data),
  getProducts: (params) => api.get('/delivery-schedules/products', { params }).then((r) => r.data),
  getProductPrice: (productId, priceListId) =>
    api
      .get('/delivery-schedules/product-price', {
        params: { product_id: productId, pricelist_id: priceListId },
      })
      .then((r) => r.data),

  getDetail: (id) => api.get(`/delivery-schedules/${id}`).then((r) => r.data),
  getLines: (id, params) => api.get(`/delivery-schedules/${id}/lines`, { params }).then((r) => r.data),
  create: (payload, params) => api.post('/delivery-schedules', payload, { params }).then((r) => r.data),
  update: (id, payload) => api.put(`/delivery-schedules/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/delivery-schedules/${id}`).then((r) => r.data),
  process: (id, docAction) =>
    api.post(`/delivery-schedules/${id}/process`, { doc_action: docAction }).then((r) => r.data),
  copy: (id, params) => api.post(`/delivery-schedules/${id}/copy`, {}, { params }).then((r) => r.data),

  createLine: (id, payload) => api.post(`/delivery-schedules/${id}/lines`, payload).then((r) => r.data),
  importLineRow: (id, payload) =>
    api.post(`/delivery-schedules/${id}/lines/import-row`, payload).then((r) => r.data),
  updateLine: (id, lineId, payload) =>
    api.put(`/delivery-schedules/${id}/lines/${lineId}`, payload).then((r) => r.data),
  deleteLine: (id, lineId) => api.delete(`/delivery-schedules/${id}/lines/${lineId}`).then((r) => r.data),

  getAttachments: (id) => api.get(`/delivery-schedules/${id}/attachments`).then((r) => r.data),
  uploadAttachment: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post(`/delivery-schedules/${id}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  downloadAttachmentBlob: (id, filename) =>
    api
      .get(`/delivery-schedules/${id}/attachments/${encodeURIComponent(filename)}`, { responseType: 'blob' })
      .then((r) => r.data),
  deleteAttachment: (id, filename) =>
    api.delete(`/delivery-schedules/${id}/attachments/${encodeURIComponent(filename)}`).then((r) => r.data),
};
