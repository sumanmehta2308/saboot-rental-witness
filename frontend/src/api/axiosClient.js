import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const rawStored = localStorage.getItem('saboot_access_token');
let accessTokenMemory =
  rawStored && rawStored !== 'null' && rawStored !== 'undefined' ? rawStored : null;
let inFlightRequests = 0;

export function setAccessToken(token) {
  accessTokenMemory = token && token !== 'null' && token !== 'undefined' ? token : null;
  if (accessTokenMemory) {
    localStorage.setItem('saboot_access_token', accessTokenMemory);
  } else {
    localStorage.removeItem('saboot_access_token');
  }
}

export function getAccessToken() {
  return accessTokenMemory;
}

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function emitWakeState(waking) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('saboot:server-waking', { detail: { waking } }));
  }
}

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 45000,
  headers: { 'Content-Type': 'application/json' },
});

axiosClient.interceptors.request.use((config) => {
  const url = String(config.url || '');
  const isPublicEndpoint =
    url.startsWith('/public') ||
    url.includes('/auth/login') ||
    url.includes('/auth/register') ||
    url.includes('/auth/forgot-password') ||
    url.includes('/auth/reset-password');

  if (accessTokenMemory && !isPublicEndpoint) {
    config.headers.Authorization = `Bearer ${accessTokenMemory}`;
  }

  const method = (config.method || 'get').toLowerCase();
  if ((method === 'post' || method === 'patch') && !config.headers['Idempotency-Key']) {
    config.headers['Idempotency-Key'] = generateIdempotencyKey();
  }

  inFlightRequests += 1;
  config._slowTimer = setTimeout(() => {
    if (inFlightRequests > 0) emitWakeState(true);
  }, 3500);

  return config;
});

function clearSlowTimer(config) {
  inFlightRequests = Math.max(0, inFlightRequests - 1);
  if (config?._slowTimer) {
    clearTimeout(config._slowTimer);
    config._slowTimer = null;
  }
  if (inFlightRequests === 0) {
    emitWakeState(false);
  }
}

let refreshPromise = null;

axiosClient.interceptors.response.use(
  (res) => {
    clearSlowTimer(res.config);
    return res;
  },
  async (error) => {
    const original = error.config;
    clearSlowTimer(original);

    const url = String(original?.url || '');
    const skipRefresh =
      url.startsWith('/public') ||
      url.includes('/auth/login') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/register') ||
      url.includes('/auth/forgot-password') ||
      url.includes('/auth/reset-password');

    if (error.response?.status === 401 && original && !original._retry && !skipRefresh) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true, timeout: 30000 })
            .finally(() => {
              refreshPromise = null;
            });
        }
        const { data } = await refreshPromise;
        setAccessToken(data.accessToken);
        original.headers.Authorization = `Bearer ${data.accessToken}`;
        return axiosClient(original);
      } catch {
        setAccessToken(null);
      }
    }
    return Promise.reject(error);
  }
);

export default axiosClient;
