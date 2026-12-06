import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Listas & Pastas | Hippocampus',
  description: 'Cadernos personalizados e pastas organizadas de questões.'
};

export default function ListasLayout({ children }: { children: React.ReactNode }) {
  return children;
}
