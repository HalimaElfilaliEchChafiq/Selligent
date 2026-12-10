import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/stores/auth.store';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

// Singleton Axios instance
export const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 15_000,
  // Sends/receives the httpOnly refresh-token cookie set by /auth/login
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ─── Request interceptor — attach JWT ────────────────────────────────────────
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const { tokens } = useAuthStore.getState();
    if (tokens?.accessToken) {
      config.headers.set('Authorization', `Bearer ${tokens.accessToken}`);
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error),
);

// ─── Flag to prevent concurrent refresh loops ────────────────────────────────
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

function processQueue(error: AxiosError | null, token: string | null = null): void {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  failedQueue = [];
}

// ─── Response normalisation ──────────────────────────────────────────────────
// The API wraps every success in { success, data, meta }. Pages expect the
// payload itself, and lists as { data: T[], meta: { total, page, ... } }.

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function toListShape(items: unknown[], src: Json): Json {
  const total = Number(src.total ?? src.totalItems ?? items.length);
  const page = Number(src.page ?? 1);
  const pageSize = Number(src.pageSize ?? src.limit ?? (items.length || 1));
  const totalPages = Number(src.totalPages ?? Math.max(1, Math.ceil(total / pageSize)));
  return {
    success: true,
    data: items,
    items,
    total,
    meta: {
      total,
      totalItems: total,
      page,
      pageSize,
      totalPages,
      hasNext: page < totalPages,
      hasPrevious: page > 1,
    },
  };
}

export function normaliseApiBody(body: unknown): unknown {
  if (!isObject(body) || body.success !== true || !('data' in body)) return body;
  const inner = body.data;
  if (isObject(inner) && Array.isArray(inner.items)) return toListShape(inner.items, inner);
  if (isObject(inner) && Array.isArray(inner.data) && isObject(inner.meta)) {
    return toListShape(inner.data, inner.meta);
  }
  return inner;
}

// ─── Response interceptor — handle 401 + token refresh ───────────────────────
apiClient.interceptors.response.use(
  (response) => {
    if (response.config.responseType !== 'blob') {
      response.data = normaliseApiBody(response.data);
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // Queue subsequent 401s until refresh completes
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.set('Authorization', `Bearer ${token as string}`);
          return apiClient(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const { tokens, login, logout, user } = useAuthStore.getState();

      // Never try to refresh the refresh call itself
      if (originalRequest.url?.includes('/auth/')) {
        isRefreshing = false;
        return Promise.reject(parseApiError(error));
      }

      try {
        // The refresh token travels in the httpOnly cookie, not in JS
        const res = await axios.post(`${BASE_URL}/auth/refresh`, {}, { withCredentials: true });
        const data = normaliseApiBody(res.data) as { accessToken: string; expiresIn: number };

        const newTokens = {
          accessToken: data.accessToken,
          refreshToken: tokens?.refreshToken ?? '',
          expiresAt: Date.now() + data.expiresIn * 1000,
        };

        if (user) {
          login(user, newTokens);
        }

        processQueue(null, data.accessToken);
        originalRequest.headers.set('Authorization', `Bearer ${data.accessToken}`);
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError as AxiosError, null);
        logout();
        if (typeof window !== 'undefined') {
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    // Parse and format the error for consumers
    const apiError = parseApiError(error);
    return Promise.reject(apiError);
  },
);

// ─── Error parsing ────────────────────────────────────────────────────────────
export interface ApiError {
  message: string;
  statusCode: number;
  errors?: Record<string, string[]>;
}

function parseApiError(error: AxiosError): ApiError {
  const data = error.response?.data as
    | {
        message?: string;
        errors?: Record<string, string[]>;
        error?: { message?: string | string[] };
      }
    | undefined;
  const nested = data?.error?.message;

  return {
    message:
      (Array.isArray(nested) ? nested.join(', ') : nested) ??
      data?.message ??
      error.message ??
      'An unexpected error occurred',
    statusCode: error.response?.status ?? 0,
    errors: data?.errors,
  };
}
