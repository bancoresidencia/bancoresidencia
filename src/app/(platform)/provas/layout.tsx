import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Provas na Íntegra | Hippocampus',
  description: 'Catálogo completo de provas oficiais de residência médica.'
};

export default function ProvasLayout({ children }: { children: React.ReactNode }) {
  return children;
}
