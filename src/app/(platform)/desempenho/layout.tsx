import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Meu Desempenho | Hippocampus',
  description: 'Métricas de acertos, especialidades, raio-X e tempo de estudo.'
};

export default function DesempenhoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
