'use client';

import React, { useMemo, useRef, useEffect } from 'react';
import { Clock, Check, CheckCircle2, Layers, X } from 'lucide-react';
import { DailyScheduleSlot } from './scheduleTypes';
import { getLocalDateStr } from '@/context/StudyTimerContext';

const GoogleIcon = ({ className = 'w-3 h-3' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
  </svg>
);

const START_HOUR = 0; // Início do dia (00:00) para que 00:00–00:59 também tenha posição real na grade
const END_HOUR = 24; // Final do dia (24:00)
const START_MINUTES = START_HOUR * 60; // 0
const END_MINUTES = END_HOUR * 60; // 1440
const HOUR_HEIGHT_PX = 64;
const TOTAL_GRID_HEIGHT_PX = (END_HOUR - START_HOUR) * HOUR_HEIGHT_PX; // 24 * 64 = 1536px

// Faixas de 1 em 1 hora (00h até 23h) e rótulos graduados de 01:00 (1 AM) até 23:00 (estilo Google Calendar)
const GRID_HOUR_SLOTS: number[] = Array.from(
  { length: END_HOUR - START_HOUR },
  (_, idx) => START_HOUR + idx
);
const LABELED_HOURS: number[] = Array.from({ length: 23 }, (_, idx) => idx + 1);

interface PositionedEvent {
  slot: DailyScheduleSlot;
  topPx: number;
  heightPx: number;
  column: number;
  totalColumns: number;
}

function layoutDayEvents(events: DailyScheduleSlot[]): PositionedEvent[] {
  if (events.length === 0) return [];

  const normalized = events
    .map((slot) => {
      const rawStart = Number.isFinite(slot.startMinutes) ? slot.startMinutes : START_MINUTES;
      const rawEnd = Number.isFinite(slot.endMinutes) && slot.endMinutes > rawStart
        ? slot.endMinutes
        : rawStart + 45;

      const clampedStart = Math.max(START_MINUTES, Math.min(END_MINUTES - 15, rawStart));
      const clampedEnd = Math.max(clampedStart + 15, Math.min(END_MINUTES, rawEnd));

      return { slot, start: clampedStart, end: clampedEnd };
    })
    .sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));

  // Agrupa eventos em clusters de sobreposição para calcular colunas lado a lado
  const clusters: Array<typeof normalized> = [];
  let currentCluster: typeof normalized = [];
  let clusterMaxEnd = -1;

  for (const item of normalized) {
    if (currentCluster.length === 0 || item.start < clusterMaxEnd) {
      currentCluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, item.end);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.end;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const positioned: PositionedEvent[] = [];

  for (const cluster of clusters) {
    const columnEnds: number[] = [];
    const assignments: Array<{ item: (typeof normalized)[number]; col: number }> = [];

    for (const item of cluster) {
      let assignedCol = columnEnds.findIndex((endMin) => endMin <= item.start);
      if (assignedCol === -1) {
        assignedCol = columnEnds.length;
        columnEnds.push(item.end);
      } else {
        columnEnds[assignedCol] = item.end;
      }
      assignments.push({ item, col: assignedCol });
    }

    const totalColumns = Math.max(1, columnEnds.length);
    for (const { item, col } of assignments) {
      const topPx = ((item.start - START_MINUTES) / 60) * HOUR_HEIGHT_PX;
      const rawHeightPx = ((item.end - item.start) / 60) * HOUR_HEIGHT_PX;
      const maxAvailableHeight = Math.max(32, TOTAL_GRID_HEIGHT_PX - topPx);
      const heightPx = Math.min(maxAvailableHeight, Math.max(36, rawHeightPx));

      positioned.push({
        slot: item.slot,
        topPx,
        heightPx,
        column: col,
        totalColumns
      });
    }
  }

  return positioned;
}

export interface DayTimelineGridProps {
  filteredEvents: DailyScheduleSlot[];
  nowDate: Date;
  currentDate: Date;
  currentMinutesNow: number;
  isSelectedDateToday: boolean;
  getEventStyle: (slot: DailyScheduleSlot) => { cardBg: string; badgeBg: string; dotColor: string };
  isHospitalOrDutyEvent: (slot: DailyScheduleSlot) => boolean;
  onExportSlotToGoogle?: (slot: DailyScheduleSlot) => void | Promise<void>;
  exportingSlotId?: string | null;
  exportedSlotIds?: Record<string, boolean>;
  onRemoveTask: (taskId: string) => void;
  onAction?: (action: string, slot: DailyScheduleSlot) => void;
  primaryAccentHex: string;
}

export const DayTimelineGrid: React.FC<DayTimelineGridProps> = ({
  filteredEvents,
  nowDate,
  currentDate,
  currentMinutesNow,
  isSelectedDateToday,
  getEventStyle,
  isHospitalOrDutyEvent,
  onExportSlotToGoogle,
  exportingSlotId,
  exportedSlotIds = {},
  onRemoveTask,
  onAction,
  primaryAccentHex
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const selectedDateStr = useMemo(() => getLocalDateStr(currentDate), [currentDate]);

  const dayFilteredEvents = useMemo(() => {
    return filteredEvents.filter((s) => {
      const slotDate =
        s.date ||
        (s.startTime && s.startTime.includes('-')
          ? s.startTime.split('T')[0]
          : getLocalDateStr(new Date()));
      return slotDate === selectedDateStr;
    });
  }, [filteredEvents, selectedDateStr]);

  const positionedEvents = useMemo(
    () => layoutDayEvents(dayFilteredEvents),
    [dayFilteredEvents]
  );

  const isCurrentTimeInRange =
    isSelectedDateToday &&
    currentMinutesNow >= START_MINUTES &&
    currentMinutesNow <= END_MINUTES;

  const currentTimeTopPx = useMemo(() => {
    const exactMinutes = currentMinutesNow + nowDate.getSeconds() / 60;
    const clamped = Math.min(END_MINUTES, Math.max(START_MINUTES, exactMinutes));
    return ((clamped - START_MINUTES) / 60) * HOUR_HEIGHT_PX;
  }, [currentMinutesNow, nowDate]);

  const formattedCurrentTime = useMemo(() => {
    const h = String(nowDate.getHours()).padStart(2, '0');
    const m = String(nowDate.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }, [nowDate]);

  // Posiciona o scroll inicial próximo ao horário atual (quando hoje) ou ao primeiro evento / 07:00
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    let targetMinutes = 7 * 60;
    if (isSelectedDateToday) {
      targetMinutes = Math.max(START_MINUTES, currentMinutesNow - 120);
    } else if (dayFilteredEvents.length > 0) {
      targetMinutes = Math.max(START_MINUTES, dayFilteredEvents[0].startMinutes - 60);
    }

    const targetScrollTop = ((targetMinutes - START_MINUTES) / 60) * HOUR_HEIGHT_PX;
    container.scrollTop = Math.max(0, targetScrollTop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDateStr]);

  return (
    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121215] overflow-hidden">
      <div
        ref={scrollContainerRef}
        className="relative max-h-[680px] overflow-y-auto custom-scrollbar"
      >
        <div
          className="relative flex"
          style={{ height: `${TOTAL_GRID_HEIGHT_PX + 20}px` }}
        >
          {/* Coluna fixa de horários graduada de 01:00 (1 AM) até o final do dia */}
          <div className="w-16 sm:w-[72px] shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#18181b]/50 relative select-none">
            {LABELED_HOURS.map((hour) => (
              <div
                key={hour}
                className="absolute left-0 right-0 flex items-center justify-end pr-2.5 sm:pr-3 -translate-y-1/2"
                style={{ top: `${hour * HOUR_HEIGHT_PX}px` }}
              >
                <span className="font-sans tabular-nums text-[11px] font-medium text-zinc-500 dark:text-zinc-400 leading-none">
                  {String(hour).padStart(2, '0')}:00
                </span>
              </div>
            ))}

            {/* Marcação de encerramento do dia (24:00) */}
            <div
              className="absolute left-0 right-0 flex items-center justify-end pr-2.5 sm:pr-3 -translate-y-1/2"
              style={{ top: `${TOTAL_GRID_HEIGHT_PX}px` }}
            >
              <span className="font-sans tabular-nums text-[11px] font-medium text-zinc-400 dark:text-zinc-500 leading-none">
                24:00
              </span>
            </div>

            {/* Horário atual suave na régua esquerda acompanhando a linha vermelha */}
            {isCurrentTimeInRange && (
              <div
                className="absolute right-1.5 z-30 -translate-y-1/2 pointer-events-none"
                style={{ top: `${currentTimeTopPx}px` }}
              >
                <span className="inline-block px-1.5 py-0.5 rounded-md bg-red-500/12 dark:bg-red-500/15 text-red-600 dark:text-red-400 font-sans tabular-nums text-[10px] font-semibold leading-none">
                  {formattedCurrentTime}
                </span>
              </div>
            )}
          </div>

          {/* Área principal graduada da timeline */}
          <div className="relative flex-1 min-w-0">
            {/* Linhas horizontais de hora em hora até o final do dia */}
            {GRID_HOUR_SLOTS.map((hour, index) => (
              <div
                key={hour}
                className={`absolute left-0 right-0 ${index > 0 ? 'border-t border-zinc-200/80 dark:border-zinc-800/80' : ''} pointer-events-none`}
                style={{ top: `${index * HOUR_HEIGHT_PX}px`, height: `${HOUR_HEIGHT_PX}px` }}
              >
                {/* Linha guia sutil de meia hora */}
                <div
                  className="absolute left-0 right-0 border-t border-dashed border-zinc-100 dark:border-zinc-800/40"
                  style={{ top: `${HOUR_HEIGHT_PX / 2}px` }}
                />
              </div>
            ))}

            {/* Linha de encerramento 24:00 */}
            <div
              className="absolute left-0 right-0 border-t border-zinc-200/80 dark:border-zinc-800/80 pointer-events-none"
              style={{ top: `${TOTAL_GRID_HEIGHT_PX}px` }}
            />

            {/* Camada de atividades posicionadas na grade */}
            <div className="absolute inset-x-1.5 sm:inset-x-2.5 top-0 bottom-0 z-10">
              {positionedEvents.map(({ slot, topPx, heightPx, column, totalColumns }, idx) => {
                const style = getEventStyle(slot);
                const isHospital = isHospitalOrDutyEvent(slot);
                const isCurrentActive =
                  isSelectedDateToday &&
                  currentMinutesNow >= slot.startMinutes &&
                  currentMinutesNow < slot.endMinutes;
                const isPast = isSelectedDateToday && slot.endMinutes <= currentMinutesNow;
                const isCompact = heightPx < 60;

                const widthPercent = 100 / totalColumns;
                const leftPercent = column * widthPercent;

                return (
                  <div
                    key={slot.id || idx}
                    className={`absolute px-0.5 py-0.5 transition-all`}
                    style={{
                      top: `${topPx}px`,
                      height: `${heightPx}px`,
                      left: `${leftPercent}%`,
                      width: `${widthPercent}%`
                    }}
                  >
                    <div
                      className={`h-full w-full rounded-xl px-2.5 sm:px-3 ${isCompact ? 'py-1' : 'py-2'} overflow-hidden flex flex-col justify-between gap-1 transition-colors ${slot.isStudySession || slot.category === 'estudo'
                        ? 'bg-[var(--accent-subtle)] hover:bg-[var(--accent-subtle)]'
                        : 'bg-zinc-100/90 dark:bg-[#18181b] hover:bg-zinc-100 dark:hover:bg-zinc-800/80'
                        } ${isPast ? 'opacity-70' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dotColor}`} />
                              <span className="font-sans tabular-nums text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 shrink-0">
                                {slot.startTime} – {slot.endTime}
                              </span>
                              <h5 className="font-sans text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {slot.title}
                              </h5>
                            </div>

                            {isCurrentActive && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Agora
                              </span>
                            )}

                            {!isCompact && (
                              <>
                                {slot.isStudySession ? (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--accent-subtle)] text-[var(--primary-color)]">
                                    <Clock className="w-2.5 h-2.5" />
                                    Sessão de Estudo
                                  </span>
                                ) : slot.isCalendarTask ? (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                                    Obrigação
                                  </span>
                                ) : (
                                  <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${style.badgeBg.replace(/\bborder\S*/g, '')}`}>
                                    {isHospital
                                      ? 'Plantão / Internato'
                                      : slot.category === 'flashcard'
                                        ? 'Flashcards FSRS'
                                        : slot.category === 'simulado'
                                          ? 'Simulado Blitz'
                                          : slot.category === 'revisao'
                                            ? 'Caderno de Erros'
                                            : 'Treino TRI'}
                                  </span>
                                )}

                                {slot.questionsCount !== undefined && slot.questionsCount > 0 && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--accent-subtle)] text-[var(--primary-color)] font-sans tabular-nums">
                                    {slot.questionsCount}Q ({slot.correctCount || 0} acertos)
                                  </span>
                                )}

                                {slot.source === 'google' && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                    <Check className="w-2.5 h-2.5" />
                                    Google Agenda
                                  </span>
                                )}

                                {slot.isAiSuggested && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400">
                                    <Layers className="w-2.5 h-2.5" />
                                    Sugerido por IA
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Ações rápidas do bloco */}
                        <div className="shrink-0 flex items-center gap-1">
                          {slot.action && onAction && (
                            <button
                              type="button"
                              onClick={() => onAction(slot.action!, slot)}
                              className="px-2 py-1 rounded-lg text-white text-[10px] font-semibold cursor-pointer transition-opacity hover:opacity-95"
                              style={{ backgroundColor: primaryAccentHex }}
                            >
                              {slot.action === 'treinar' && 'Treinar'}
                              {slot.action === 'flashcards' && 'Revisar FSRS'}
                              {slot.action === 'caderno_erros' && 'Abrir Erros'}
                              {slot.action === 'simulado' && 'Simulado'}
                            </button>
                          )}

                          {slot.source === 'plataforma' && onExportSlotToGoogle && (
                            exportedSlotIds[slot.id] ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold">
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                <span className="hidden sm:inline">Salvo</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onExportSlotToGoogle(slot)}
                                disabled={exportingSlotId === slot.id}
                                className="px-1.5 py-1 rounded-lg bg-[var(--accent-subtle)] text-[var(--primary-color)] text-[10px] font-semibold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                                title="Salvar no Google Agenda"
                              >
                                <GoogleIcon className="w-3 h-3" />
                                <span className="hidden sm:inline">+ Google</span>
                              </button>
                            )
                          )}

                          {onRemoveTask && (
                            <button
                              type="button"
                              onClick={() => onRemoveTask(slot.id)}
                              className="p-1 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title={slot.source === 'google' ? 'Excluir do Google Agenda' : 'Remover do cronograma'}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Linha vermelha suave de acompanhamento do horário atual */}
            {isCurrentTimeInRange && (
              <div
                className="absolute left-0 right-0 z-20 flex items-center pointer-events-none -translate-y-1/2"
                style={{ top: `${currentTimeTopPx}px` }}
                aria-label={`Horário atual: ${formattedCurrentTime}`}
              >
                <span className="w-2 h-2 rounded-full bg-red-500/80 dark:bg-red-400/80 -ml-1 shrink-0" />
                <div className="h-px w-full bg-red-500/65 dark:bg-red-400/60" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
