import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Cronograma | Hippocampus',
  description: 'Planejamento diário e checklist de focos por incidência.'
};

export default function CronogramaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
