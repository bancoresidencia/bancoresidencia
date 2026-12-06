import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Simulados Oficiais | Hippocampus',
  description: 'Simulados cronometrados no formato oficial das bancas.'
};

export default function SimuladosLayout({ children }: { children: React.ReactNode }) {
  return children;
}
