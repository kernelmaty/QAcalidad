// ── api.js — Axios instance con JWT automático ───────────
import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3001/api',
});

// Inject token
api.interceptors.request.use(config => {
  const token = localStorage.getItem('qa_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 / 402
api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('qa_token');
      window.location.href = '/login';
    }
    if (err.response?.status === 402) {
      window.location.href = '/billing';
    }
    return Promise.reject(err);
  }
);
