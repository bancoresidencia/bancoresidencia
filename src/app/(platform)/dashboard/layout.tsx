import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Início | Hippocampus',
  description: 'Painel inicial de metas, sequência e retomada de estudo.'
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
