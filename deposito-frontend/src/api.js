import axios from 'axios';
import { shouldRedirectOnUnauthorized } from './utils/format';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'https://gestao-deposito.onrender.com';

export const api = axios.create({
  baseURL: API_BASE_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('@Deposito:token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || '';
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';

    if (shouldRedirectOnUnauthorized(status, requestUrl, currentPath)) {
      localStorage.removeItem('@Deposito:token');
      localStorage.removeItem('@Deposito:user');
      if (typeof window !== 'undefined') {
        window.location.assign('/login');
      }
    }

    return Promise.reject(error);
  }
);