'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { DeferredSkeleton, PageContainer } from '@/components/ui';
import { DesempenhoSkeleton } from '@/components/layout/PlatformTabSkeletons';

const StatsDashboard = dynamic(
  () => import('@/components/StatsDashboard').then((mod) => mod.StatsDashboard),
  {
    ssr: false,
    loading: () => (
      <DeferredSkeleton delayMs={150}>
        <DesempenhoSkeleton />
      </DeferredSkeleton>
    )
  }
);
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';

export default function DesempenhoPage() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    stats,
    performanceFilters,
    setPerformanceFilters,
    handleResetPerformanceFilters,
    userAnswers
  } = useStudentData();

  const handleNavigateToBancoWithSubfoco = (specialty: string, tema: string, subfoco: string, subSubfoco?: string) => {
    const params = new URLSearchParams({
      especialidade: specialty,
      tema,
      subfoco,
      mode: 'filtros'
    });
    if (subSubfoco) params.set('subSubfoco', subSubfoco);
    router.push(`/questoes?${params.toString()}`);
  };

  const handleNavigateToRanking = () => {
    router.push('/ranking');
  };

  const handleNavigateToCadernoErros = () => {
    router.push('/caderno-de-erros');
  };

  return (
    <PageContainer>
      <StatsDashboard
        stats={stats}
        filters={performanceFilters}
        onFilterChange={setPerformanceFilters}
        onResetFilters={handleResetPerformanceFilters}
        onNavigateToBancoWithSubfoco={handleNavigateToBancoWithSubfoco}
        onNavigateToRanking={handleNavigateToRanking}
        onNavigateToCadernoErros={handleNavigateToCadernoErros}
        userAnswers={userAnswers}
        user={user}
      />
    </PageContainer>
  );
}

