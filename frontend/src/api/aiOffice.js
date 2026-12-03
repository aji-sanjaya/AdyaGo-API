import api, { getActiveSessionToken } from './client';
import { idempiereConfig } from '../config/idempiere';

const LONG_TIMEOUT = { timeout: 120000 };

export const aiOfficeApi = {
  getHealth: () => api.get('/ai-office/health'),
  getSchemaStatus: () => api.get('/ai-office/schema-status'),
  getBootstrap: () => api.get('/ai-office/bootstrap'),
  seedOffice: () => api.post('/ai-office/seed', {}, LONG_TIMEOUT),

  getEmployees: () => api.get('/ai-office/employees'),
  getEmployeeDetail: (idOrCode) =>
    api.get(`/ai-office/employees/${encodeURIComponent(idOrCode)}`),
  getEmployeeConfig: (idOrCode) =>
    api.get(`/ai-office/employees/${encodeURIComponent(idOrCode)}/config`),
  updateEmployeeConfig: (idOrCode, payload) =>
    api.put(`/ai-office/employees/${encodeURIComponent(idOrCode)}/config`, payload, LONG_TIMEOUT),

  getEmployeeConversations: (idOrCode) =>
    api.get(`/ai-office/employees/${encodeURIComponent(idOrCode)}/conversations`),
  chatEmployee: (idOrCode, payload) =>
    api.post(`/ai-office/employees/${encodeURIComponent(idOrCode)}/chat`, payload, LONG_TIMEOUT),

  getTasks: (limit = 25) => api.get('/ai-office/tasks', { params: { limit } }),
  createTask: (payload) => api.post('/ai-office/tasks', payload, LONG_TIMEOUT),
  runTask: (taskId) => api.post(`/ai-office/tasks/${encodeURIComponent(taskId)}/run`, {}, LONG_TIMEOUT),

  getEmailTriggers: () => api.get('/ai-office/email-triggers'),
  saveEmailTrigger: (payload) => api.post('/ai-office/email-triggers', payload, LONG_TIMEOUT),
  testEmailTrigger: (connId) =>
    api.post(`/ai-office/email-triggers/${encodeURIComponent(connId)}/test`, {}, LONG_TIMEOUT),
  pollEmailTrigger: (connId) =>
    api.post(`/ai-office/email-triggers/${encodeURIComponent(connId)}/poll`, {}, LONG_TIMEOUT),

  getCustomerPOs: ({ status = '', limit = 25 } = {}) =>
    api.get('/ai-office/customer-pos', { params: { status, limit } }),
  getDashboard: (period = 'monthly') =>
    api.get('/ai-office/dashboard', { params: { period } }),

  getEventsStreamUrl: () => {
    const token = getActiveSessionToken();
    if (!token) return null;
    const baseUrl = String(idempiereConfig.api.baseUrl || '/api/v1').replace(/\/+$/, '');
    return `${baseUrl}/ai-office/events?token=${encodeURIComponent(token)}`;
  },
};

export default aiOfficeApi;
