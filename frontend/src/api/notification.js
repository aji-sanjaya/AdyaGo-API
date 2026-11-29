import api from './client';
import { idempiereConfig } from '../config/idempiere';

const NOTIF_CACHE_KEY = 'adyago_notif_cache';
const NOTIF_CACHE_TTL = 60 * 1000; // 60 seconds

let notificationCache = {
  key: '',
  timestamp: 0,
  data: null,
};

const inflightRequests = new Map();

const buildCacheKey = (params = {}) => {
  return `${params.client_id || ''}_${params.user_id || ''}_${params.username || ''}`;
};

export const getCachedNotifications = (params = {}) => {
  const cacheKey = buildCacheKey(params);
  const now = Date.now();

  // 1. Check in-memory cache
  if (
    notificationCache.key === cacheKey &&
    now - notificationCache.timestamp < NOTIF_CACHE_TTL &&
    notificationCache.data
  ) {
    return notificationCache.data;
  }

  // 2. Check sessionStorage fallback
  try {
    const stored = sessionStorage.getItem(NOTIF_CACHE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (
        parsed.key === cacheKey &&
        now - parsed.timestamp < NOTIF_CACHE_TTL &&
        parsed.data
      ) {
        notificationCache = parsed;
        return parsed.data;
      }
    }
  } catch {}

  return null;
};

export const clearNotificationCache = () => {
  notificationCache = { key: '', timestamp: 0, data: null };
  inflightRequests.clear();
  try {
    sessionStorage.removeItem(NOTIF_CACHE_KEY);
  } catch {}
};

export const notificationApi = {
  getNotifications: async (params = {}, forceRefresh = false) => {
    const cacheKey = buildCacheKey(params);

    if (!forceRefresh) {
      const cached = getCachedNotifications(params);
      if (cached) {
        return cached;
      }
    }

    if (!forceRefresh && inflightRequests.has(cacheKey)) {
      return inflightRequests.get(cacheKey);
    }

    const promise = api
      .get('/notifications', { params })
      .then((response) => {
        inflightRequests.delete(cacheKey);
        const cacheEntry = {
          key: cacheKey,
          timestamp: Date.now(),
          data: response.data,
        };
        notificationCache = cacheEntry;
        try {
          sessionStorage.setItem(NOTIF_CACHE_KEY, JSON.stringify(cacheEntry));
        } catch {}
        return response.data;
      })
      .catch((err) => {
        inflightRequests.delete(cacheKey);
        throw err;
      });

    inflightRequests.set(cacheKey, promise);
    return promise;
  },
};
