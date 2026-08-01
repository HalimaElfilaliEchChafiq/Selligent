'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore, type User, type AuthTokens } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { destroyAllSockets } from '@/lib/websocket-client';

interface LoginCredentials {
  email: string;
  password: string;
  rememberMe?: boolean;
}

interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export function useAuth() {
  const router = useRouter();
  const { user, tokens, isAuthenticated, isLoading, login, logout, setLoading } = useAuthStore();

  const handleLogin = useCallback(
    async (credentials: LoginCredentials): Promise<void> => {
      setLoading(true);
      try {
        const { data } = await apiClient.post<AuthResponse>('/auth/login', credentials);
        const authTokens: AuthTokens = {
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          expiresAt: data.expiresAt,
        };
        login(data.user, authTokens);
        router.push('/');
      } finally {
        setLoading(false);
      }
    },
    [login, router, setLoading],
  );

  const handleLogout = useCallback(async (): Promise<void> => {
    try {
      // Attempt server-side logout (invalidate refresh token)
      if (tokens?.refreshToken) {
        await apiClient.post('/auth/logout', { refreshToken: tokens.refreshToken });
      }
    } catch {
      // Logout locally regardless
    } finally {
      destroyAllSockets();
      logout();
      router.push('/login');
    }
  }, [logout, router, tokens]);

  const refreshUser = useCallback(async (): Promise<void> => {
    try {
      const { data } = await apiClient.get<User>('/auth/me');
      useAuthStore.getState().setUser(data);
    } catch {
      // Token invalid — logout will happen via response interceptor
    }
  }, []);

  return {
    user,
    tokens,
    isAuthenticated,
    isLoading,
    login: handleLogin,
    logout: handleLogout,
    refreshUser,
  };
}
