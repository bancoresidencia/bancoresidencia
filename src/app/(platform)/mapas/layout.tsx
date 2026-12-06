import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Mapas de Recorrência | Hippocampus',
  description: 'Raio-X tático de incidência por banca, tema e período.'
};

export default function MapasLayout({ children }: { children: React.ReactNode }) {
  return children;
}
