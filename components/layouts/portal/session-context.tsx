'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { getDefaultRouteForRole } from '@/lib/domain/rbac';
import type { SessionUser } from '@/lib/domain/types';

interface PortalSessionContextValue {
  user: SessionUser | null;
  demoAccounts: SessionUser[];
  demoEnabled: boolean;
  dataMode: 'mock' | 'supabase';
  isLoading: boolean;
  switchAccount: (
    accountId: string,
    navigateToDefault?: boolean
  ) => Promise<void>;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  resetDemoData: (preset?: 'clean' | 'full') => Promise<void>;
}

const PortalSessionContext = createContext<PortalSessionContextValue | null>(
  null
);

export function PortalSessionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [demoAccounts, setDemoAccounts] = useState<SessionUser[]>([]);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [dataMode, setDataMode] = useState<'mock' | 'supabase'>('mock');
  const [isLoading, setIsLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user ?? null);
      setDemoAccounts(data.demoAccounts ?? []);
      setDemoEnabled(Boolean(data.demoRoleSwitcherEnabled));
      setDataMode(data.dataMode === 'supabase' ? 'supabase' : 'mock');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const switchAccount = useCallback(
    async (accountId: string, navigateToDefault = false) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ accountId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Failed to switch role');
        return;
      }
      const data = await res.json();
      setUser(data.user);
      toast.success(`Switched active role to ${data.user.fullName}`);
      window.dispatchEvent(new Event('fmp-data-refresh'));
      if (navigateToDefault) {
        router.push(getDefaultRouteForRole(data.user.role));
      } else {
        router.refresh();
      }
    },
    [router]
  );

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
    setUser(null);
    router.replace('/auth/login');
  }, [router]);

  const resetDemoData = useCallback(
    async (preset: 'clean' | 'full' = 'clean') => {
      const res = await fetch('/api/demo/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ preset }),
      });
      if (res.ok) {
        toast.success(
          preset === 'full'
            ? 'Loaded all edge-case scenarios (Crossover, Diverted, Self-Offload, Overdue, GA).'
            : 'Cleared demo data — ready to start fresh from Step 1 (Airline Upload).'
        );
        window.dispatchEvent(new Event('fmp-data-refresh'));
        router.refresh();
      } else {
        toast.error('Unable to reset demo dataset.');
      }
    },
    [router]
  );

  return (
    <PortalSessionContext.Provider
      value={{
        user,
        demoAccounts,
        demoEnabled,
        dataMode,
        isLoading,
        switchAccount,
        refreshSession,
        logout,
        resetDemoData,
      }}
    >
      {children}
    </PortalSessionContext.Provider>
  );
}

export function usePortalSession() {
  const ctx = useContext(PortalSessionContext);
  if (!ctx) {
    throw new Error(
      'usePortalSession must be used within PortalSessionProvider'
    );
  }
  return ctx;
}
