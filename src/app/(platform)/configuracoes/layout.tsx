import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Perfil & Ajustes | Hippocampus',
  description: 'Preferências da conta, meta diária, aparência e assinatura.'
};

export default function ConfiguracoesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
