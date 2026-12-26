'use client';

import { createContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth.store';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string;
  timezone: string;
  defaultLanguage: string;
  defaultCurrency: string;
  /** Tenant settings as returned by GET /tenants/current */
  settings?: { features?: Record<string, boolean> } & Record<string, unknown>;
}

interface TenantContextValue {
  tenant: Tenant | null;
  isLoading: boolean;
  hasFeature: (feature: string) => boolean;
  refetchTenant: () => Promise<void>;
}

export const TenantContext = createContext<TenantContextValue | null>(null);

interface TenantProviderProps {
  children: ReactNode;
}

export function TenantProvider({ children }: TenantProviderProps) {
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const { isAuthenticated } = useAuthStore();
  const isLoading = isAuthenticated && !isLoaded;

  const fetchTenant = useCallback((): Promise<void> => {
    if (!isAuthenticated) return Promise.resolve();
    return apiClient
      .get<Tenant>('/tenants/current')
      .then(({ data }) => setTenant(data))
      .catch(() => {
        // Tenant fetch failure is non-critical; auth interceptor handles 401s
      })
      .finally(() => setIsLoaded(true));
  }, [isAuthenticated]);

  useEffect(() => {
    void fetchTenant();
  }, [fetchTenant]);

  const hasFeature = useCallback(
    (feature: string): boolean => {
      return tenant?.settings?.features?.[feature] === true;
    },
    [tenant],
  );

  return (
    <TenantContext.Provider value={{ tenant, isLoading, hasFeature, refetchTenant: fetchTenant }}>
      {children}
    </TenantContext.Provider>
  );
}
