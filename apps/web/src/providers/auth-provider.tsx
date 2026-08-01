'use client';

import { createContext, useEffect, type ReactNode } from 'react';
import { useAuthStore, type User } from '@/stores/auth.store';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

/**
 * AuthProvider hydrates auth state from the persisted Zustand store and
 * exposes it via AuthContext for components that prefer context over the store.
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const { user, isAuthenticated, isLoading, setLoading } = useAuthStore();

  // Hydration: mark loading complete once the Zustand persist middleware
  // has rehydrated from localStorage.
  useEffect(() => {
    setLoading(false);
  }, [setLoading]);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}
