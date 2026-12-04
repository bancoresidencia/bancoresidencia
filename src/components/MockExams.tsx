'use client';

import React from 'react';
import { FileCheck2, ArrowRight } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';

interface MockExamsProps {
  onStartExam: (examId: string) => void;
}

export const MockExams: React.FC<MockExamsProps> = ({ onStartExam }) => {
  const { accentConfig } = useTheme();

  const exams = [
    {
      id: 'ex-1',
      title: 'Simulado Nacional ENARE 2024 / 2025',
      banca: 'FGV Concursos',
      questions: 100,
      duration: '4h 00min',
      difficulty: 'Média / Alta',
      badge: 'Exame Oficial',
      badgeColor: '#2563eb'
    },
    {
      id: 'ex-2',
      title: 'Simulado Específico USP-SP 2024',
      banca: 'FUVEST Residência',
      questions: 100,
      duration: '4h 30min',
      difficulty: 'Alta Concorrência',
      badge: 'FUVEST',
      badgeColor: '#ea580c'
    },
    {
      id: 'ex-3',
      title: 'Simulado Express: Cirurgia e Clínica Médica',
      banca: 'Bancas Mistas',
      questions: 50,
      duration: '2h 00min',
      difficulty: 'Média',
      badge: 'Revisão Rápida',
      badgeColor: '#059669'
    },
    {
      id: 'ex-4',
      title: 'Simulado SUS-SP / UNIFESP',
      banca: 'Fundação VUNESP',
      questions: 80,
      duration: '3h 30min',
      difficulty: 'Média',
      badge: 'Treino Prático',
      badgeColor: '#7c3aed'
    }
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[var(--bg-card)] border border-zinc-200 dark:border-zinc-800/80 p-5 sm:p-6 rounded-2xl flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
          <FileCheck2 className="w-5 h-5" />
        </div>
        <h2 className="font-heading text-lg sm:text-xl font-bold text-zinc-900 dark:text-white">
          Simulados de Residência Médica
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {exams.map((exam) => (
          <div
            key={exam.id}
            className="bento-card bg-white dark:bg-[var(--bg-card)] border border-zinc-200 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-2xl p-5 sm:p-6 transition-colors flex flex-col justify-between space-y-5"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="text-xs font-semibold px-2.5 py-0.5 rounded-full border"
                  style={{
                    backgroundColor: `${exam.badgeColor}15`,
                    color: exam.badgeColor,
                    borderColor: `${exam.badgeColor}30`
                  }}
                >
                  {exam.badge}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {exam.banca}
                </span>
              </div>

              <h3 className="font-heading text-base sm:text-lg font-bold text-zinc-900 dark:text-white leading-snug">
                {exam.title}
              </h3>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 text-xs text-zinc-600 dark:text-zinc-400 font-sans tabular-nums">
                <span><strong className="text-zinc-900 dark:text-white">{exam.questions}</strong> questões</span>
                <span aria-hidden="true">·</span>
                <span><strong className="text-zinc-900 dark:text-white">{exam.duration}</strong></span>
                <span aria-hidden="true">·</span>
                <span>{exam.difficulty}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onStartExam(exam.id)}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-white text-xs font-semibold transition-opacity hover:opacity-95 cursor-pointer"
              style={{
                backgroundColor: accentConfig.primaryHex,
              }}
            >
              <span>Iniciar simulado</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
