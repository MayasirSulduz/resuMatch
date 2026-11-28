'use client';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { AuthContext } from '@/lib/auth';
import type { User } from '@/lib/types';
import { AppShell } from '@/components/AppShell';
import { Spinner } from '@/components/ui';

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  const refresh = useCallback(async () => {
    try { setUser(await api<User>('/auth/me')); } catch { router.replace('/login'); }
  }, [router]);
  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    router.replace('/login');
  }, [router]);

  useEffect(() => { refresh(); }, [refresh]);

  if (!user) return <div className="flex h-screen items-center justify-center"><Spinner label="Loading Resumatch" /></div>;
  return (
    <AuthContext.Provider value={{ user, refresh, logout }}>
      <AppShell>{children}</AppShell>
    </AuthContext.Provider>
  );
}
