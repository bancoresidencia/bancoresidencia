import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Ranking Oficial | Hippocampus',
  description: 'Liga nacional e classificação de desempenho entre candidatos.'
};

export default function RankingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
