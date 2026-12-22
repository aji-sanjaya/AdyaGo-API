import api from './client';

export const salesOrderApi = {
  getSalesOrders: (params) => api.get('/sales-orders', { params }).then((r) => r.data),
  getMasterOptions: (params) => api.get('/sales-orders/options', { params }).then((r) => r.data),
  getReadiness: (params) => api.get('/sales-orders/readiness', { params }).then((r) => r.data),
  getModuleConfig: () => api.get('/sales-orders/module-config').then((r) => r.data),
  saveModuleConfig: (payload) => api.put('/sales-orders/module-config', payload).then((r) => r.data),
  getWarehouses: (orgId) =>
    api.get('/sales-orders/warehouses', { params: { org_id: orgId } }).then((r) => r.data),
  getCustomers: (params) => api.get('/sales-orders/customers', { params }).then((r) => r.data),
  getBPartnerLocations: (bpartnerId) =>
    api.get('/sales-orders/bpartner-locations', { params: { bpartner_id: bpartnerId } }).then((r) => r.data),
  getProducts: (params) => api.get('/sales-orders/products', { params }).then((r) => r.data),
  getProductPrice: (productId, priceListId) =>
    api
      .get('/sales-orders/product-price', {
        params: { product_id: productId, pricelist_id: priceListId },
      })
      .then((r) => r.data),

  getDetail: (id) => api.get(`/sales-orders/${id}`).then((r) => r.data),
  getLines: (id, params) => api.get(`/sales-orders/${id}/lines`, { params }).then((r) => r.data),
  create: (payload, params) => api.post('/sales-orders', payload, { params }).then((r) => r.data),
  update: (id, payload) => api.put(`/sales-orders/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/sales-orders/${id}`).then((r) => r.data),
  process: (id, docAction) =>
    api.post(`/sales-orders/${id}/process`, { doc_action: docAction }).then((r) => r.data),
  copy: (id, params) => api.post(`/sales-orders/${id}/copy`, {}, { params }).then((r) => r.data),

  createLine: (id, payload) => api.post(`/sales-orders/${id}/lines`, payload).then((r) => r.data),
  importLineRow: (id, payload) =>
    api.post(`/sales-orders/${id}/lines/import-row`, payload).then((r) => r.data),
  updateLine: (id, lineId, payload) =>
    api.put(`/sales-orders/${id}/lines/${lineId}`, payload).then((r) => r.data),
  deleteLine: (id, lineId) => api.delete(`/sales-orders/${id}/lines/${lineId}`).then((r) => r.data),

  getAttachments: (id) => api.get(`/sales-orders/${id}/attachments`).then((r) => r.data),
  uploadAttachment: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post(`/sales-orders/${id}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  downloadAttachmentBlob: (id, filename) =>
    api
      .get(`/sales-orders/${id}/attachments/${encodeURIComponent(filename)}`, { responseType: 'blob' })
      .then((r) => r.data),
  deleteAttachment: (id, filename) =>
    api.delete(`/sales-orders/${id}/attachments/${encodeURIComponent(filename)}`).then((r) => r.data),
};
