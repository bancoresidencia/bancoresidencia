'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { MockExams } from '@/components/MockExams';
import { PageContainer } from '@/components/ui';

export default function SimuladosPage() {
  const router = useRouter();

  const handleStartExam = (examId: string) => {
    router.push(`/questoes?examId=${encodeURIComponent(examId)}&examMode=exam`);
  };

  return (
    <PageContainer>
      <MockExams onStartExam={handleStartExam} />
    </PageContainer>
  );
}

