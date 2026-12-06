import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Flashcards | Hippocampus',
  description: 'Repetição espaçada FSRS com baralhos clínicos e remediação de erros.'
};

export default function FlashcardsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
