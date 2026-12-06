import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Banco de Questões | Hippocampus',
  description: 'Filtros inteligentes e resolução comentada alternativa por alternativa.'
};

export default function QuestoesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
