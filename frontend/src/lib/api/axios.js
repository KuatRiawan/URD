import axios from 'axios';

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  headers: {
    'X-Requested-With': 'XMLHttpRequest'
  }
});

let memoryAccessToken = null;
let onUnauthorizedCallback = null;
let refreshPromise = null;

export function setAccessToken(token) {
  memoryAccessToken = token;
}

export function setOnUnauthorized(cb) {
  onUnauthorizedCallback = cb;
}

export function getErrorMessage(err, fallback = 'Terjadi kendala saat memproses permintaan.') {
  if (err?.code === 'ERR_NETWORK') {
    return 'Koneksi internet terputus atau server belum dapat dijangkau. Data offline tetap tersimpan di perangkat.';
  }
  const backendMsg = err?.response?.data?.error?.message;
  if (backendMsg) return backendMsg;

  if (err?.response?.status === 500 || err?.message?.includes('status code 500')) {
    return 'Server backend tidak merespons (HTTP 500). Pastikan server backend dan PostgreSQL sudah berjalan.';
  }
  return err?.message || fallback;
}

export async function extractBlobErrorMessage(err, fallback = 'Gagal memproses dokumen.') {
  const data = err?.response?.data;
  if (data && typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text);
      return parsed?.error?.message || parsed?.message || fallback;
    } catch {
      return fallback;
    }
  }
  return getErrorMessage(err, fallback);
}

// Backend selalu mengirim galat dalam bentuk { error: { code, message } }.
// Sebagian besar komponen membaca error.response.data.message, sehingga tanpa
// normalisasi ini pengguna hanya melihat pesan generik dan tidak tahu penyebab
// kegagalan sebenarnya (mis. alasan penolakan jadwal atau aturan status PO).
export function normalizeErrorPayload(error) {
  const payload = error?.response?.data;
  if (payload && typeof payload === 'object' && !payload.message && payload.error?.message) {
    payload.message = payload.error.message;
  }
  return error;
}

export async function performRefresh() {
  if (!refreshPromise) {
    refreshPromise = api
      .post('/auth/refresh')
      .then((res) => {
        setAccessToken(res.data?.accessToken);
        return res.data;
      })
      .finally(() => {
        setTimeout(() => {
          refreshPromise = null;
        }, 500);
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  if (memoryAccessToken) {
    config.headers.Authorization = `Bearer ${memoryAccessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const method = String(response?.config?.method || '').toLowerCase();
    const url = String(response?.config?.url || '');
    const isAuthMutation =
      url.includes('/auth/login') || url.includes('/auth/refresh') || url.includes('/auth/logout');
    if (
      typeof window !== 'undefined' &&
      ['post', 'put', 'patch', 'delete'].includes(method) &&
      !isAuthMutation
    ) {
      window.dispatchEvent(new CustomEvent('urd:work-updated'));
    }
    return response;
  },
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const isAuthRoute =
      original?.url?.includes('/auth/login') ||
      original?.url?.includes('/auth/refresh') ||
      original?.url?.includes('/auth/logout');

    if (status === 401 && !original?._retry && !isAuthRoute) {
      original._retry = true;
      try {
        const data = await performRefresh();
        original.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(original);
      } catch (refreshErr) {
        setAccessToken(null);
        if (onUnauthorizedCallback) onUnauthorizedCallback();
        return Promise.reject(normalizeErrorPayload(refreshErr));
      }
    }
    return Promise.reject(normalizeErrorPayload(error));
  }
);
