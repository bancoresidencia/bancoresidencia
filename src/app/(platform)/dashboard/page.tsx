'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { DeferredSkeleton } from '@/components/ui';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';

const StudentHomeDashboard = dynamic(
  () => import('@/components/StudentHomeDashboard').then((mod) => mod.StudentHomeDashboard),
  {
    ssr: false,
    loading: () => (
      <DeferredSkeleton delayMs={150}>
        <DashboardSkeleton />
      </DeferredSkeleton>
    )
  }
);
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';
import { ActiveTab, QuestionList } from '@/types';

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    stats,
    dailyGoal,
    updateDailyGoal,
    lists,
    performanceFilters,
    userAnswers
  } = useStudentData();

  const handleNavigate = (tab: ActiveTab) => {
    const routeMap: Record<string, string> = {
      home: '/dashboard',
      agenda: '/agenda',
      banco: '/questoes',
      caderno_erros: '/caderno-de-erros',
      flashcards: '/flashcards',
      resumos: '/materiais',
      listas: '/listas',
      provas: '/provas',
      simulados: '/simulados',
      stats: '/desempenho',
      ranking: '/ranking',
      configuracoes: '/configuracoes'
    };
    router.push(routeMap[tab] || '/dashboard');
  };

  const handleContinueList = (list: QuestionList) => {
    router.push(`/questoes?listId=${encodeURIComponent(list.id)}`);
  };

  const handleStartOfficialExam = (institution: string, year: number) => {
    router.push(`/provas?institution=${encodeURIComponent(institution)}&year=${year}`);
  };

  const handleNavigateToBancoWithSpecialty = (specialty: string) => {
    router.push(`/questoes?especialidade=${encodeURIComponent(specialty)}`);
  };

  const handleStartTopicPractice = (specialty: string, tema?: string) => {
    router.push(
      `/questoes?especialidade=${encodeURIComponent(specialty)}${tema ? `&tema=${encodeURIComponent(tema)}` : ''
      }`
    );
  };

  const handleNavigateToBancoWithSubfoco = (specialty: string, tema: string, subfoco: string, subSubfoco?: string) => {
    const params = new URLSearchParams({
      especialidade: specialty,
      tema,
      subfoco,
      mode: 'resolucao'
    });
    if (subSubfoco) params.set('subSubfoco', subSubfoco);
    router.push(`/questoes?${params.toString()}`);
  };

  return (
    <div className="px-3 sm:px-6 py-3.5 sm:py-6 max-w-7xl mx-auto space-y-4 sm:space-y-5 animate-in fade-in duration-200 min-w-0 overflow-x-clip">
      <StudentHomeDashboard
        studentName={user?.name || 'Médico Residente'}
        stats={stats}
        dailyGoal={dailyGoal}
        onUpdateDailyGoal={updateDailyGoal}
        allLists={lists}
        modalidade={performanceFilters.modalidade}
        onNavigate={handleNavigate}
        onContinueList={handleContinueList}
        onStartOfficialExam={handleStartOfficialExam}
        onNavigateToBancoWithSpecialty={handleNavigateToBancoWithSpecialty}
        onStartTopicPractice={handleStartTopicPractice}
        onNavigateToBancoWithSubfoco={handleNavigateToBancoWithSubfoco}
        userAnswers={userAnswers}
      />
    </div>
  );
}

