import api from './client';

export const customerShipmentApi = {
  getShipments: (params) => api.get('/customer-shipments', { params }).then((r) => r.data),
  getMasterOptions: (params) => api.get('/customer-shipments/options', { params }).then((r) => r.data),
  getReadiness: (params) => api.get('/customer-shipments/readiness', { params }).then((r) => r.data),
  getModuleConfig: () => api.get('/customer-shipments/module-config').then((r) => r.data),
  saveModuleConfig: (payload) => api.put('/customer-shipments/module-config', payload).then((r) => r.data),
  getPrintConfigs: () => api.get('/customer-shipments/print-configs').then((r) => r.data),
  savePrintConfigs: (templates) =>
    api.put('/customer-shipments/print-configs', { templates }).then((r) => r.data),
  getWarehouses: (orgId) =>
    api.get('/customer-shipments/warehouses', { params: { org_id: orgId } }).then((r) => r.data),
  getLocators: (warehouseId) =>
    api.get('/customer-shipments/locators', { params: { warehouse_id: warehouseId } }).then((r) => r.data),
  getLocatorOnhand: (productId, locatorId) =>
    api
      .get('/customer-shipments/locator-onhand', {
        params: { m_product_id: productId, m_locator_id: locatorId },
      })
      .then((r) => r.data),
  getBPartnerLocations: (bpartnerId) =>
    api.get('/customer-shipments/bpartner-locations', { params: { bpartner_id: bpartnerId } }).then((r) => r.data),
  getSourceSalesOrders: (bpartnerId, q = '', page = 1, limit = 25) =>
    api
      .get('/customer-shipments/sales-orders', { params: { bpartner_id: bpartnerId, q, page, limit } })
      .then((r) => r.data),
  getSourceSOLines: (orderId) =>
    api.get('/customer-shipments/so-lines', { params: { c_order_id: orderId } }).then((r) => r.data),
  getProducts: (params) => api.get('/customer-shipments/products', { params }).then((r) => r.data),

  getDetail: (id) => api.get(`/customer-shipments/${id}`).then((r) => r.data),
  getLines: (id, params) => api.get(`/customer-shipments/${id}/lines`, { params }).then((r) => r.data),
  create: (payload, params) => api.post('/customer-shipments', payload, { params }).then((r) => r.data),
  update: (id, payload) => api.put(`/customer-shipments/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/customer-shipments/${id}`).then((r) => r.data),
  process: (id, docAction) =>
    api.post(`/customer-shipments/${id}/process`, { doc_action: docAction }).then((r) => r.data),

  createLine: (id, payload) => api.post(`/customer-shipments/${id}/lines`, payload).then((r) => r.data),
  updateLine: (id, lineId, payload) =>
    api.put(`/customer-shipments/${id}/lines/${lineId}`, payload).then((r) => r.data),
  deleteLine: (id, lineId) => api.delete(`/customer-shipments/${id}/lines/${lineId}`).then((r) => r.data),

  getAttachments: (id) => api.get(`/customer-shipments/${id}/attachments`).then((r) => r.data),
  uploadAttachment: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post(`/customer-shipments/${id}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  downloadAttachmentBlob: (id, filename) =>
    api
      .get(`/customer-shipments/${id}/attachments/${encodeURIComponent(filename)}`, { responseType: 'blob' })
      .then((r) => r.data),
  deleteAttachment: (id, filename) =>
    api.delete(`/customer-shipments/${id}/attachments/${encodeURIComponent(filename)}`).then((r) => r.data),
};
