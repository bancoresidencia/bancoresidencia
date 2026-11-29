'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { StudentDataProvider } from '@/context/StudentDataContext';
import { TabAvailabilityProvider } from '@/context/TabAvailabilityContext';
import { StudyTimerProvider } from '@/context/StudyTimerContext';
import { AppShell } from '@/components/layout/AppShell';
import { AdminMfaGate } from '@/components/admin/AdminMfaGate';
import { ShieldAlert } from 'lucide-react';
import { HippocampusLoading } from '@/components/HippocampusLoading';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isAdmin, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && (!user || !isAdmin)) {
      router.replace('/dashboard');
    }
  }, [user, isAdmin, isLoading, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-page)] text-[var(--foreground)]">
        <HippocampusLoading size="md" message="Verificando permissões..." fullScreen={false} />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[var(--bg-page)] text-[var(--foreground)]">
        <ShieldAlert className="w-12 h-12 text-rose-500 mb-3" />
        <h1 className="text-xl font-bold">Acesso Restrito</h1>
        <p className="text-xs text-zinc-500 mt-1">
          Esta área é reservada para administradores e curadores médicos.
        </p>
      </div>
    );
  }

  return (
    <AdminMfaGate>
      <StudentDataProvider>
        <TabAvailabilityProvider>
          <StudyTimerProvider>
            <AppShell>{children}</AppShell>
          </StudyTimerProvider>
        </TabAvailabilityProvider>
      </StudentDataProvider>
    </AdminMfaGate>
  );
}

