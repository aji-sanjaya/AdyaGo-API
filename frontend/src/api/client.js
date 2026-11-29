import axios from 'axios';
import { idempiereConfig } from '../config/idempiere';

const SESSION_KEY = idempiereConfig.storage.sessionKey;
const LEGACY_SESSION_KEY = idempiereConfig.storage.legacySessionKey;

// Helper to retrieve active token from storage
export function getActiveSessionToken() {
  try {
    const raw =
      localStorage.getItem(SESSION_KEY) ||
      sessionStorage.getItem(SESSION_KEY) ||
      localStorage.getItem(LEGACY_SESSION_KEY) ||
      sessionStorage.getItem(LEGACY_SESSION_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return parsed?.token || '';
  } catch {
    return '';
  }
}

// Queue for holding requests while token is refreshing
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Global event listeners for token refresh outcomes
if (typeof window !== 'undefined') {
  window.addEventListener('adyago:token_refreshed', (e) => {
    const newToken = e.detail?.token;
    isRefreshing = false;
    processQueue(null, newToken);
  });

  window.addEventListener('adyago:reauth_cancelled', (e) => {
    isRefreshing = false;
    processQueue(e.detail?.error || new Error('Re-authentication cancelled by user.'), null);
  });
}

// Centralized Axios instance with secure defaults
const api = axios.create({
  baseURL: idempiereConfig.api.baseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 20000,
});

// Request Interceptor: Automatically injects Bearer token into all outgoing requests
api.interceptors.request.use(
  (config) => {
    const token = getActiveSessionToken();
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Catches 401 Unauthorized for centralized session timeout handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
      const isAuthFlow =
        currentPath.startsWith('/login') ||
        currentPath.startsWith('/select-role');

      // Do not intercept if it's the authentication API itself
      const requestUrl = originalRequest.url || '';
      const isAuthApi =
        requestUrl.includes('/auth/login') ||
        requestUrl.includes('/auth/select-context');

      if (!isAuthFlow && !isAuthApi) {
        originalRequest._retry = true;

        if (!isRefreshing) {
          isRefreshing = true;
          console.warn('[AdyaGo Auth] Session expired or unauthorized (HTTP 401). Triggering Reauth Modal.');
          window.dispatchEvent(
            new CustomEvent('adyago:session_expired', {
              detail: { error: error.response?.data },
            })
          );
        }

        // Return a promise that waits for token refresh and then replays the original request
        return new Promise((resolve, reject) => {
          failedQueue.push({
            resolve: (token) => {
              if (token) {
                if (originalRequest.headers?.set) {
                  originalRequest.headers.set('Authorization', `Bearer ${token}`);
                } else {
                  originalRequest.headers['Authorization'] = `Bearer ${token}`;
                }
              }
              resolve(api(originalRequest));
            },
            reject: (err) => {
              reject(err);
            },
          });
        });
      }
    }
    return Promise.reject(error);
  }
);

export default api;

