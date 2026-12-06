import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Agenda & Plantões | Hippocampus',
  description: 'Organização de blocos de estudo, revisões e plantões.'
};

export default function AgendaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
