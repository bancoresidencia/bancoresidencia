'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { StudentProfileSettings } from '@/components/StudentProfileSettings';
import { PageContainer, PageHeader } from '@/components/ui';
import { Settings } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';

export default function ConfiguracoesPage() {
  const router = useRouter();
  const { logout } = useAuth();
  const { fontSize, setFontSize } = useStudentData();

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  return (
    <PageContainer>
      <PageHeader
        title="Perfil & Ajustes"
        icon={<Settings className="w-5 h-5" />}
      />
      <StudentProfileSettings
        fontSize={fontSize}
        onChangeFontSize={setFontSize}
        onLogout={handleLogout}
      />
    </PageContainer>
  );
}

