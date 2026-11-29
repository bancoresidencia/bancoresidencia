'use client';

import React, { useState, useRef, memo } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  MoreVertical,
  Trash2,
  FileQuestion,
  CalendarClock
} from 'lucide-react';
import { UserScheduleItem, ScheduleItemType } from '@/types/studySchedule';
import { SPECIALTY_COLORS } from '@/utils/specialtyColors';
import { Tooltip } from '@/components/ui';

interface CalendarItemCardProps {
  item: UserScheduleItem;
  onToggleComplete: (itemId: string, completed: boolean) => void;
  onDeleteItem: (itemId: string) => void;
  onNavigateToResumo: (especialidade: string, foco: string) => void;
  onNavigateToQuestoes: (especialidade: string, foco: string) => void;
  onQuickReschedule?: (itemId: string, newDate: string) => void;
}

function getItemTypeBadge(type: ScheduleItemType) {
  switch (type) {
    case 'review_1':
      return { label: 'R1', badgeClass: 'bg-[var(--accent-subtle)] text-[var(--primary-color)]' };
    case 'review_2':
      return { label: 'R2', badgeClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-400' };
    case 'review_3':
      return { label: 'R3', badgeClass: 'bg-violet-500/15 text-violet-600 dark:text-violet-400' };
    case 'questions':
      return { label: 'Questões', badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' };
    case 'custom':
      return { label: 'Livre', badgeClass: 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300' };
    case 'theory':
    default:
      return { label: 'Teoria', badgeClass: 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300' };
  }
}

const CalendarItemCardComponent: React.FC<CalendarItemCardProps> = ({
  item,
  onToggleComplete,
  onDeleteItem,
  onNavigateToResumo,
  onNavigateToQuestoes,
  onQuickReschedule
}) => {
  const [showMenu, setShowMenu] = useState(false);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(item.scheduledDate);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);

  const color = SPECIALTY_COLORS[item.especialidade] || '#8b5cf6';
  const typeBadge = getItemTypeBadge(item.itemType);

  const handleOpenMenu = () => {
    if (showMenu) {
      setShowMenu(false);
      setIsRescheduling(false);
      return;
    }
    const rect = menuBtnRef.current?.getBoundingClientRect();
    if (rect) {
      const menuWidth = 192;
      const estimatedHeight = 175;
      const left = Math.max(
        8,
        Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8)
      );
      const top =
        rect.bottom + estimatedHeight > window.innerHeight
          ? Math.max(8, rect.top - estimatedHeight)
          : rect.bottom + 4;
      setMenuPos({ top, left });
    }
    setRescheduleDate(item.scheduledDate);
    setIsRescheduling(false);
    setShowMenu(true);
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData('text/plain', item.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleConfirmReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (onQuickReschedule && rescheduleDate && rescheduleDate !== item.scheduledDate) {
      onQuickReschedule(item.id, rescheduleDate);
    }
    setIsRescheduling(false);
    setShowMenu(false);
  };

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      className={`group relative p-2 sm:p-2.5 rounded-xl text-left transition-all duration-150 cursor-grab active:cursor-grabbing select-none ${
        item.isCompleted
          ? 'bg-zinc-50/70 dark:bg-[#18181b]/40 opacity-65'
          : 'bg-zinc-100/80 dark:bg-[#18181b] hover:bg-zinc-100 dark:hover:bg-zinc-800/80'
      }`}
    >
      <div className="flex items-start justify-between gap-1.5 min-w-0">
        {/* Checkbox de Conclusão */}
        <button
          type="button"
          onClick={() => onToggleComplete(item.id, !item.isCompleted)}
          className="mt-0.5 shrink-0 text-zinc-400 dark:text-zinc-500 hover:text-emerald-500 dark:hover:text-emerald-400 transition-colors cursor-pointer"
          title={item.isCompleted ? 'Desmarcar' : 'Concluir'}
          aria-label={item.isCompleted ? 'Desmarcar' : 'Concluir'}
        >
          {item.isCompleted ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 fill-emerald-500/15" />
          ) : (
            <Circle className="w-3.5 h-3.5" />
          )}
        </button>

        {/* Título do Foco com suporte a 2 linhas */}
        <div className="flex-1 min-w-0 pr-0.5">
          <Tooltip content={`${item.especialidade} › ${item.tema}: ${item.foco}`} position="top">
            <span
              className={`block font-sans text-[11px] sm:text-xs font-semibold leading-tight line-clamp-2 break-words ${
                item.isCompleted
                  ? 'text-zinc-400 dark:text-zinc-500 line-through'
                  : 'text-zinc-900 dark:text-zinc-100'
              }`}
            >
              {item.foco}
            </span>
          </Tooltip>

          {/* Badge de Modalidade & Categoria */}
          <div className="flex items-center gap-1.5 mt-1.5">
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: color }}
              aria-hidden="true"
            />
            <span
              className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${typeBadge.badgeClass}`}
            >
              {typeBadge.label}
            </span>
            <span
              className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate"
              title={`${item.especialidade} • ${item.tema}`}
            >
              {item.tema}
            </span>
          </div>
        </div>

        {/* Botão de Ações Rápidas (Menu em Portal para nunca cortar em células com scroll) */}
        <div className="relative shrink-0">
          <button
            ref={menuBtnRef}
            type="button"
            onClick={handleOpenMenu}
            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 opacity-80 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
            title="Ações do item"
            aria-label="Ações do item"
          >
            <MoreVertical className="w-3 h-3" />
          </button>

          {showMenu &&
            typeof document !== 'undefined' &&
            createPortal(
              <>
                <div
                  className="fixed inset-0 z-50"
                  onClick={() => {
                    setShowMenu(false);
                    setIsRescheduling(false);
                  }}
                  aria-hidden="true"
                />
                <div
                  style={{ top: menuPos.top, left: menuPos.left }}
                  className="fixed z-50 w-48 bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl py-1 text-xs animate-in fade-in zoom-in-95 duration-100"
                >
                  {onQuickReschedule && !isRescheduling && (
                    <button
                      type="button"
                      onClick={() => setIsRescheduling(true)}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                    >
                      <CalendarClock className="w-3.5 h-3.5 text-[var(--primary-color)]" />
                      Reagendar data
                    </button>
                  )}

                  {onQuickReschedule && isRescheduling && (
                    <form onSubmit={handleConfirmReschedule} className="p-2 space-y-2 border-b border-zinc-100 dark:border-zinc-800">
                      <label
                        htmlFor={`reschedule-${item.id}`}
                        className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 block"
                      >
                        Mover para:
                      </label>
                      <input
                        id={`reschedule-${item.id}`}
                        type="date"
                        required
                        value={rescheduleDate}
                        onChange={(e) => setRescheduleDate(e.target.value)}
                        className="w-full px-2 py-1 text-xs tabular-nums rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100"
                      />
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setIsRescheduling(false)}
                          className="px-2 py-1 text-[11px] text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                        >
                          Voltar
                        </button>
                        <button
                          type="submit"
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[var(--primary-color)] text-[var(--primary-contrast)] cursor-pointer"
                        >
                          Mover
                        </button>
                      </div>
                    </form>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onNavigateToResumo(item.especialidade, item.foco);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Ler Resumo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onNavigateToQuestoes(item.especialidade, item.foco);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                  >
                    <FileQuestion className="w-3.5 h-3.5" />
                    Questões
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onDeleteItem(item.id);
                    }}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-t border-zinc-100 dark:border-zinc-800 mt-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remover
                  </button>
                </div>
              </>,
              document.body
            )}
        </div>
      </div>
    </div>
  );
};

export const CalendarItemCard = memo(CalendarItemCardComponent);
