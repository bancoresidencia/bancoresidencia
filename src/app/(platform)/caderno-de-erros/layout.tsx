import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Caderno de Erros | Hippocampus',
  description: 'Revisão estruturada de questões erradas e pontos vulneráveis.'
};

export default function CadernoDeErrosLayout({ children }: { children: React.ReactNode }) {
  return children;
}
