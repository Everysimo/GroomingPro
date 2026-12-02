import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import { logApiCall } from '../lib/logger';

const getBaseUrl = () => {
  let url = import.meta.env.VITE_API_URL;
  
  // If no env var, default to localhost
  if (!url) {
      url = 'http://127.0.0.1:5000/api';
  }

  // Force local backend if running on localhost
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      console.log('[API] Detected localhost. Enforcing local backend URL.');
      url = 'http://127.0.0.1:5000/api';
  }

  console.log('[API] Base URL configured as:', url);
  return url;
};

const api = axios.create({
  baseURL: getBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  (config as any).__startTs = performance.now();
  return config;
});

api.interceptors.response.use(
  (response) => {
    try {
      const start = (response.config as any).__startTs || performance.now();
      const duration = performance.now() - start;
      logApiCall({
        method: (response.config.method || 'GET').toUpperCase(),
        url: response.config.url || '',
        status: response.status,
        durationMs: duration,
        timestamp: Date.now(),
      });
    } catch {}
    return response;
  },
  (error) => {
    try {
      const cfg = error.config || {};
      const start = (cfg as any).__startTs || performance.now();
      const duration = performance.now() - start;
      logApiCall({
        method: (cfg.method || 'GET').toUpperCase(),
        url: cfg.url || '',
        status: error.response?.status || 0,
        durationMs: duration,
        timestamp: Date.now(),
      });
    } catch {}
    if (error.response?.status === 401 || error.response?.status === 422) {
      useAuthStore.getState().logout();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
