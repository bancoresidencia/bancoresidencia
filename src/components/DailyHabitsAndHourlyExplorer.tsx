'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid
} from 'recharts';
import {
  Calendar as CalendarIcon,
  Clock,
  Sunrise,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Zap,
  TrendingUp,
  AlertTriangle,
  Flame
} from 'lucide-react';
import { UserAnswerItem } from '@/types';
import { useTheme } from '@/context/ThemeContext';

interface DailyHabitsAndHourlyExplorerProps {
  userAnswers?: Record<string, UserAnswerItem>;
  period: string;
  dailyGoal?: number;
  totalAnsweredInPeriod?: number;
}

// Converte Date em string YYYY-MM-DD local
const toLocalDateStr = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Formata data legível: ex: "Terça-feira, 27 de Outubro"
const formatHumanDate = (dateStr: string): string => {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
  } catch {
    return dateStr;
  }
};

// Formata data no padrão brasileiro DD/MM/AAAA
const formatDateBR = (dateStr: string): string => {
  try {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  } catch {
    return dateStr;
  }
};

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

// Tooltip refinado do gráfico de horas
interface HourlyTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: {
      hour: number;
      label: string;
      resolvidas: number;
      acertos: number;
      erros: number;
      taxa: number;
    };
  }>;
}

const HourlyTooltip: React.FC<HourlyTooltipProps> = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    if (data.resolvidas === 0) {
      return (
        <div className="bg-[var(--bg-card)]/95 backdrop-blur-md border border-[var(--card-border)] rounded-xl p-3 shadow-xl text-xs pointer-events-none select-none">
          <p className="font-bold text-zinc-800 dark:text-zinc-200">
            {data.label} às {String(data.hour + 1).padStart(2, '0')}h
          </p>
          <p className="text-zinc-500 dark:text-zinc-400 mt-1">Nenhuma questão resolvida neste horário</p>
        </div>
      );
    }
    const isGood = data.taxa >= 75;
    return (
      <div className="bg-[var(--bg-card)]/95 backdrop-blur-md border border-[var(--card-border)] rounded-xl p-3.5 shadow-2xl min-w-[190px] text-xs space-y-2 pointer-events-none select-none">
        <div className="flex items-center justify-between border-b border-[var(--card-border)] pb-2">
          <span className="font-bold text-zinc-900 dark:text-white font-heading">
            {data.label} - {String(data.hour + 1).padStart(2, '0')}h
          </span>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
              isGood
                ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
                : 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/25'
            }`}
          >
            {data.taxa.toFixed(0)}% acerto
          </span>
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-zinc-600 dark:text-zinc-400 font-medium">Total Feitas:</span>
            <span className="font-bold text-zinc-900 dark:text-white tabular-nums">{data.resolvidas}</span>
          </div>
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-medium">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Acertos:
            </span>
            <span className="font-bold tabular-nums">{data.acertos}</span>
          </div>
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 font-medium">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              Erros:
            </span>
            <span className="font-bold tabular-nums">{data.erros}</span>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export const DailyHabitsAndHourlyExplorer: React.FC<DailyHabitsAndHourlyExplorerProps> = ({
  userAnswers = {},
  period,
  dailyGoal = 30,
  totalAnsweredInPeriod = 0
}) => {
  const { mode } = useTheme();
  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);

  // Data selecionada para inspeção hora a hora (padrão: hoje)
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  // Respostas indexadas por dia (YYYY-MM-DD) e hora (0-23)
  const answersByDateAndHour = useMemo(() => {
    const map: Record<string, Record<number, { resolvidas: number; acertos: number; erros: number }>> = {};

    Object.values(userAnswers).forEach((ans) => {
      if (!ans || !ans.timestamp) return;
      const d = new Date(ans.timestamp);
      const dateKey = toLocalDateStr(d);
      const hour = d.getHours();

      if (!map[dateKey]) {
        map[dateKey] = {};
      }
      if (!map[dateKey][hour]) {
        map[dateKey][hour] = { resolvidas: 0, acertos: 0, erros: 0 };
      }

      map[dateKey][hour].resolvidas += 1;
      if (ans.isCorrect) {
        map[dateKey][hour].acertos += 1;
      } else {
        map[dateKey][hour].erros += 1;
      }
    });

    return map;
  }, [userAnswers]);

  // Estado do calendário interativo para selecionar qualquer dia
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);

  const [calYear, setCalYear] = useState(() => {
    const [y] = (todayStr || '2026-10-31').split('-').map(Number);
    return y;
  });
  const [calMonth, setCalMonth] = useState(() => {
    const [, m] = (todayStr || '2026-10-31').split('-').map(Number);
    return m - 1;
  });


  // Fecha calendário ao clicar fora
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setIsCalendarOpen(false);
      }
    };
    if (isCalendarOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isCalendarOpen]);

  // Células do mês no calendário
  const calendarDays = useMemo(() => {
    const firstDayIndex = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

    const cells: Array<{
      dateStr: string;
      dayNum: number;
      isFuture: boolean;
      isSelected: boolean;
      isToday: boolean;
      hasActivity: boolean;
      activityCount: number;
    } | null> = [];

    // Preenchimento dos dias vazios do início da semana
    for (let i = 0; i < firstDayIndex; i++) {
      cells.push(null);
    }

    // Dias do mês
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isFuture = dateStr > todayStr;
      const isSelected = dateStr === selectedDate;
      const isToday = dateStr === todayStr;

      let activityCount = 0;
      const dayData = answersByDateAndHour[dateStr];
      if (dayData) {
        Object.values(dayData).forEach((h) => {
          activityCount += h.resolvidas;
        });
      }

      cells.push({
        dateStr,
        dayNum: d,
        isFuture,
        isSelected,
        isToday,
        hasActivity: activityCount > 0,
        activityCount
      });
    }

    return cells;
  }, [calYear, calMonth, selectedDate, todayStr, answersByDateAndHour]);

  const isNextMonthDisabled = useMemo(() => {
    const [todayY, todayM] = todayStr.split('-').map(Number);
    if (calYear > todayY) return true;
    if (calYear === todayY && calMonth >= todayM - 1) return true;
    return false;
  }, [calYear, calMonth, todayStr]);

  // Navegação: dia anterior / próximo dia
  const handlePrevDay = () => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() - 1);
    setSelectedDate(toLocalDateStr(date));
  };

  const handleNextDay = () => {
    if (selectedDate >= todayStr) return;
    const [y, m, d] = selectedDate.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() + 1);
    const nextStr = toLocalDateStr(date);
    if (nextStr <= todayStr) {
      setSelectedDate(nextStr);
    }
  };

  // Cálculo das 24 horas para o dia selecionado
  const hourlyData = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, h) => {
      const dayData = answersByDateAndHour[selectedDate]?.[h];
      const resolvidas = dayData?.resolvidas || 0;
      const acertos = dayData?.acertos || 0;
      const erros = dayData?.erros || 0;
      const taxa = resolvidas > 0 ? (acertos / resolvidas) * 100 : 0;

      return {
        hour: h,
        label: `${String(h).padStart(2, '0')}h`,
        resolvidas,
        acertos,
        erros,
        taxa
      };
    });

    return hours;
  }, [answersByDateAndHour, selectedDate, todayStr, totalAnsweredInPeriod]);

  // Resumo estatístico do dia selecionado
  const daySummary = useMemo(() => {
    const total = hourlyData.reduce((acc, h) => acc + h.resolvidas, 0);
    const acertos = hourlyData.reduce((acc, h) => acc + h.acertos, 0);
    const erros = total - acertos;
    const taxa = total > 0 ? (acertos / total) * 100 : 0;

    let peakHour = -1;
    let peakCount = 0;
    hourlyData.forEach((h) => {
      if (h.resolvidas > peakCount) {
        peakCount = h.resolvidas;
        peakHour = h.hour;
      }
    });

    return {
      total,
      acertos,
      erros,
      taxa,
      peakHour: peakHour >= 0 ? `${String(peakHour).padStart(2, '0')}h:00` : '—',
      peakCount
    };
  }, [hourlyData]);

  // =========================================================================
  // CRONOBIOLOGIA: Distribuição de questões e acerto por Turno
  // =========================================================================
  const shiftsStats = useMemo(() => {
    // 4 turnos clínicos
    const shifts = {
      morning: { label: 'Manhã', range: '06h – 12h', icon: Sunrise, resolvidas: 0, acertos: 0 },
      afternoon: { label: 'Tarde', range: '12h – 18h', icon: Sun, resolvidas: 0, acertos: 0 },
      night: { label: 'Noite', range: '18h – 23h', icon: Moon, resolvidas: 0, acertos: 0 },
      dawn: { label: 'Madrugada', range: '23h – 06h', icon: Zap, resolvidas: 0, acertos: 0 }
    };

    let totalAnswersExamined = 0;

    Object.values(userAnswers).forEach((ans) => {
      if (!ans || !ans.timestamp) return;
      totalAnswersExamined++;
      const h = new Date(ans.timestamp).getHours();

      if (h >= 6 && h < 12) {
        shifts.morning.resolvidas++;
        if (ans.isCorrect) shifts.morning.acertos++;
      } else if (h >= 12 && h < 18) {
        shifts.afternoon.resolvidas++;
        if (ans.isCorrect) shifts.afternoon.acertos++;
      } else if (h >= 18 && h < 23) {
        shifts.night.resolvidas++;
        if (ans.isCorrect) shifts.night.acertos++;
      } else {
        shifts.dawn.resolvidas++;
        if (ans.isCorrect) shifts.dawn.acertos++;
      }
    });



    const calcShift = (s: {
      resolvidas: number;
      acertos: number;
      label: string;
      range: string;
      icon: React.ComponentType<{ className?: string }>;
    }) => {
      const share = totalAnswersExamined > 0 ? (s.resolvidas / totalAnswersExamined) * 100 : 0;
      const taxa = s.resolvidas > 0 ? (s.acertos / s.resolvidas) * 100 : 0;
      return {
        ...s,
        share,
        taxa
      };
    };

    const morning = calcShift(shifts.morning);
    const afternoon = calcShift(shifts.afternoon);
    const night = calcShift(shifts.night);
    const dawn = calcShift(shifts.dawn);

    // Identificação de fadiga cognitiva (queda >= 12% em relação ao melhor turno com dados reais)
    const activeShifts = [morning, afternoon, night, dawn].filter((s) => s.resolvidas > 0);
    const bestShift = activeShifts.length > 0
      ? activeShifts.reduce((max, curr) => (curr.taxa > max.taxa ? curr : max), activeShifts[0])
      : morning;
    const fatigueAlert = totalAnswersExamined >= 8 && (
      (night.taxa > 0 && bestShift.taxa - night.taxa >= 12) ||
      (dawn.taxa > 0 && bestShift.taxa - dawn.taxa >= 14)
    );

    return {
      shifts: [morning, afternoon, night, dawn],
      bestShift,
      fatigueAlert
    };
  }, [userAnswers]);

  // =========================================================================
  // MÉTRICAS GERAIS: Médias diárias e mensais no período selecionado
  // =========================================================================
  const generalHabits = useMemo(() => {
    let daysCount = 7;
    if (period === '30d') daysCount = 30;
    else if (period === 'mes') daysCount = Math.max(1, new Date().getDate());
    else if (period === '6m') daysCount = 180;
    else if (period === 'all') daysCount = 240;

    const answered = totalAnsweredInPeriod > 0 ? totalAnsweredInPeriod : Object.keys(userAnswers).length;
    const mediaDiaria = answered > 0 ? Math.max(1, Math.round(answered / daysCount)) : 0;
    const projecaoMensal = Math.round(mediaDiaria * 30);

    // Contagem de dias ativos no histórico
    const activeDays = Object.keys(answersByDateAndHour).length;
    const regularidade = daysCount > 0 ? Math.min(100, Math.round((activeDays / daysCount) * 100)) : 0;

    return {
      mediaDiaria,
      projecaoMensal,
      activeDays,
      daysCount,
      regularidade
    };
  }, [period, totalAnsweredInPeriod, userAnswers, answersByDateAndHour]);

  const isTodaySelected = selectedDate === todayStr;

  return (
    <div className="space-y-6 pt-2">
      {/* =========================================================================
          SEÇÃO 1: CARDS DE MÉTRICAS GERAIS DE RITMO & ASSIDUIDADE
      ========================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Média Diária */}
        <div className="bg-[var(--bg-card)] border border-[var(--card-border)] rounded-2xl p-5 flex flex-col justify-between group hover:border-zinc-400 dark:hover:border-zinc-700 transition-colors">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                Média Diária
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Meta: {dailyGoal}/dia
              </span>
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight mb-1 font-sans tabular-nums flex items-baseline gap-1.5">
              <span>{generalHabits.mediaDiaria}</span>
              <span className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">q / dia</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {generalHabits.mediaDiaria >= dailyGoal ? 'Meta diária atingida!' : `Abaixo da meta de ${dailyGoal}q/dia`}
            </p>
          </div>
          <div className="mt-4 w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-emerald-500 h-full rounded-full transition-all duration-700 ease-out"
              style={{ width: `${Math.min(100, (generalHabits.mediaDiaria / dailyGoal) * 100)}%` }}
            />
          </div>
        </div>

        {/* Card 2: Projeção Mensal */}
        <div className="bg-[var(--bg-card)] border border-[var(--card-border)] rounded-2xl p-5 flex flex-col justify-between group hover:border-zinc-400 dark:hover:border-zinc-700 transition-colors">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                Volume Projetado
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-subtle)] text-[var(--primary-color)] border border-[var(--accent-border)]">
                <TrendingUp className="w-3 h-3" />
                30 dias
              </span>
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight mb-1 font-sans tabular-nums flex items-baseline gap-1.5">
              <span>~{generalHabits.projecaoMensal.toLocaleString('pt-BR')}</span>
              <span className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">q / mês</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">Estimativa baseada no seu ritmo recente</p>
          </div>
          <div className="mt-4 w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-[var(--primary-color)] h-full rounded-full transition-all duration-700 ease-out"
              style={{ width: `${Math.min(100, Math.round((generalHabits.projecaoMensal / Math.max(1, dailyGoal * 30)) * 100))}%` }}
            />
          </div>
        </div>

        {/* Card 3: Assiduidade */}
        <div className="bg-[var(--bg-card)] border border-[var(--card-border)] rounded-2xl p-5 flex flex-col justify-between group hover:border-zinc-400 dark:hover:border-zinc-700 transition-colors">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                Assiduidade
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <Flame className="w-3 h-3" />
                Constância
              </span>
            </div>
            <div className="text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight mb-1 font-sans tabular-nums flex items-baseline gap-1.5">
              <span>{generalHabits.regularidade}%</span>
              <span className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">dos dias</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {generalHabits.activeDays} {generalHabits.activeDays === 1 ? 'dia' : 'dias'} com resoluções no período
            </p>
          </div>
          <div className="mt-4 w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-amber-500 h-full rounded-full transition-all duration-700 ease-out"
              style={{ width: `${generalHabits.regularidade}%` }}
            />
          </div>
        </div>

        {/* Card 4: Pico Cognitivo */}
        <div className="bg-[var(--bg-card)] border border-[var(--card-border)] rounded-2xl p-5 flex flex-col justify-between group hover:border-zinc-400 dark:hover:border-zinc-700 transition-colors">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                Pico Cognitivo
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                Melhor turno
              </span>
            </div>
            <div className="text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight mb-1 font-sans flex items-center gap-2">
              <span>{shiftsStats.bestShift.label}</span>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                {shiftsStats.bestShift.taxa.toFixed(0)}%
              </span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Horário com maior taxa de acerto ({shiftsStats.bestShift.range})
            </p>
          </div>
          <div className="mt-4 w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-purple-500 h-full rounded-full transition-all duration-700 ease-out"
              style={{ width: `${shiftsStats.bestShift.taxa}%` }}
            />
          </div>
        </div>
      </div>

      {/* =========================================================================
          SEÇÃO 2: CRONOBIOLOGIA DO ESTUDO (RENDIMENTO POR TURNO DO DIA)
      ========================================================================== */}
      <div className="bg-[var(--bg-card)] border border-[var(--card-border)] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-zinc-900 dark:text-white font-heading">
                Cronobiologia de Estudo & Rendimento por Turno
              </h2>
              {shiftsStats.fatigueAlert && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Queda de rendimento noturno
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              Distribuição de volume e taxa de acerto conforme o horário biológico
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
          {shiftsStats.shifts.map((shift) => {
            const Icon = shift.icon;
            const isBest = shift.label === shiftsStats.bestShift.label;
            const isHighAcc = shift.taxa >= 75;

            return (
              <div
                key={shift.label}
                className={`p-4 rounded-xl border transition-all ${
                  isBest
                    ? 'border-emerald-500/30 bg-emerald-500/5'
                    : 'border-[var(--card-border)] bg-[var(--bg-muted)]/30'
                }`}
              >
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                        isBest ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-zinc-900 dark:text-white">{shift.label}</h4>
                      <span className="text-[10px] text-zinc-600 dark:text-zinc-400">{shift.range}</span>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full border tabular-nums ${
                      isHighAcc
                        ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
                        : shift.taxa >= 60
                        ? 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/25'
                        : 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/25'
                    }`}
                  >
                    {shift.taxa.toFixed(0)}% acerto
                  </span>
                </div>

                <div className="space-y-1.5 mt-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-600 dark:text-zinc-400">Volume:</span>
                    <span className="font-semibold text-zinc-900 dark:text-white tabular-nums">
                      {shift.resolvidas} q ({shift.share.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="w-full bg-zinc-200 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        isHighAcc ? 'bg-emerald-500' : shift.taxa >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100, shift.share * 1.5)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* =========================================================================
          SEÇÃO 3: EXPLORADOR HORA A HORA POR DIA ESPECÍFICO (GRÁFICO DE BARRAS)
      ========================================================================== */}
      <div className="bg-[var(--bg-card)] border border-[var(--card-border)] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-zinc-900 dark:text-white font-heading">
                Detalhamento de Questões por Hora do Dia
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 capitalize">
                {formatHumanDate(selectedDate)}
              </span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              Selecione o dia desejado para analisar o volume e a taxa de acerto a cada hora (00h às 23h)
            </p>
          </div>

          {/* Seletor de Data com Calendário Interativo */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handlePrevDay}
              title="Dia anterior"
              className="p-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-muted)]/50 hover:bg-[var(--bg-muted)] text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Popover de Calendário Interativo para Escolher Qualquer Dia */}
            <div className="relative" ref={calendarRef}>
              <button
                type="button"
                onClick={() => {
                  if (!isCalendarOpen) {
                    const [y, m] = selectedDate.split('-').map(Number);
                    setCalYear(y);
                    setCalMonth(m - 1);
                  }
                  setIsCalendarOpen((prev) => !prev);
                }}
                className="flex items-center gap-2 px-3 py-1.5 text-xs font-bold rounded-xl border border-[var(--card-border)] bg-[var(--bg-card)] hover:border-emerald-500/50 text-zinc-900 dark:text-white transition-all shadow-xs cursor-pointer group"
                title="Abrir calendário para selecionar qualquer dia"
              >
                <CalendarIcon className="w-4 h-4 text-emerald-500 group-hover:scale-110 transition-transform" />
                <span className="font-mono">{formatDateBR(selectedDate)}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-200 ${isCalendarOpen ? 'rotate-180' : ''}`} />
              </button>

              {isCalendarOpen && (
                <div className="fixed inset-x-3 top-[calc(4.5rem+env(safe-area-inset-top,0px))] sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 z-50 sm:w-72 bg-[var(--bg-card)] border border-[var(--card-border)] rounded-2xl shadow-2xl p-3.5 space-y-3 animate-in fade-in zoom-in-95 duration-150 select-none">
                  {/* Cabeçalho do Mês / Ano */}
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        if (calMonth === 0) {
                          setCalMonth(11);
                          setCalYear((y) => y - 1);
                        } else {
                          setCalMonth((m) => m - 1);
                        }
                      }}
                      className="p-1 rounded-lg hover:bg-[var(--bg-muted)] text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                      title="Mês anterior"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <span className="text-xs font-bold text-zinc-900 dark:text-white capitalize">
                      {MONTH_NAMES[calMonth]} {calYear}
                    </span>

                    <button
                      type="button"
                      disabled={isNextMonthDisabled}
                      onClick={() => {
                        if (calMonth === 11) {
                          setCalMonth(0);
                          setCalYear((y) => y + 1);
                        } else {
                          setCalMonth((m) => m + 1);
                        }
                      }}
                      className={`p-1 rounded-lg transition-colors ${
                        isNextMonthDisabled
                          ? 'opacity-30 cursor-not-allowed text-zinc-400'
                          : 'hover:bg-[var(--bg-muted)] text-zinc-700 dark:text-zinc-300 cursor-pointer'
                      }`}
                      title="Próximo mês"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Dias da Semana */}
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day) => (
                      <div key={day} className="py-1">
                        {day}
                      </div>
                    ))}
                  </div>

                  {/* Grid de Dias */}
                  <div className="grid grid-cols-7 gap-1">
                    {calendarDays.map((cell, idx) => {
                      if (!cell) {
                        return <div key={`empty-${idx}`} className="h-8" />;
                      }

                      const { dateStr, dayNum, isFuture, isSelected, isToday, hasActivity, activityCount } = cell;

                      return (
                        <button
                          key={dateStr}
                          type="button"
                          disabled={isFuture}
                          onClick={() => {
                            setSelectedDate(dateStr);
                            setIsCalendarOpen(false);
                          }}
                          className={`relative h-8 rounded-lg text-xs font-semibold flex flex-col items-center justify-center transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-500 text-white font-bold shadow-xs'
                              : isToday
                              ? 'border border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                              : isFuture
                              ? 'opacity-25 cursor-not-allowed text-zinc-400 dark:text-zinc-600'
                              : 'hover:bg-[var(--bg-muted)] text-zinc-800 dark:text-zinc-200'
                          }`}
                          title={`${dayNum} de ${MONTH_NAMES[calMonth]} de ${calYear}${
                            activityCount > 0 ? ` (${activityCount} resolvidas)` : ''
                          }`}
                        >
                          <span>{dayNum}</span>
                          {hasActivity && !isSelected && (
                            <span className="w-1 h-1 rounded-full bg-emerald-500 absolute bottom-1" />
                          )}
                          {hasActivity && isSelected && (
                            <span className="w-1 h-1 rounded-full bg-white absolute bottom-1" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Rodapé do Popover */}
                  <div className="pt-2 border-t border-[var(--card-border)] flex items-center justify-between text-xs">
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Com resoluções
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(todayStr);
                        const [y, m] = todayStr.split('-').map(Number);
                        setCalYear(y);
                        setCalMonth(m - 1);
                        setIsCalendarOpen(false);
                      }}
                      className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Ir para Hoje
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={handleNextDay}
              disabled={isTodaySelected}
              title={isTodaySelected ? 'Você já está no dia de hoje' : 'Próximo dia'}
              className={`p-2 rounded-xl border border-[var(--card-border)] transition-colors ${
                isTodaySelected
                  ? 'opacity-40 cursor-not-allowed text-zinc-400 dark:text-zinc-600'
                  : 'bg-[var(--bg-muted)]/50 hover:bg-[var(--bg-muted)] text-zinc-700 dark:text-zinc-300 cursor-pointer'
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {!isTodaySelected && (
              <button
                onClick={() => setSelectedDate(todayStr)}
                className="px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-emerald-500 text-white hover:bg-emerald-600 transition-colors shadow-xs cursor-pointer"
              >
                Voltar para Hoje
              </button>
            )}
          </div>
        </div>

        {/* Resumo Rápido do Dia Selecionado */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[var(--bg-muted)]/20 border border-[var(--card-border)] rounded-xl p-3.5 text-xs">
          <div>
            <span className="text-zinc-600 dark:text-zinc-400 block mb-0.5">Total no Dia</span>
            <span className="text-base font-extrabold text-zinc-900 dark:text-white tabular-nums">
              {daySummary.total} {daySummary.total === 1 ? 'questão' : 'questões'}
            </span>
          </div>
          <div>
            <span className="text-zinc-600 dark:text-zinc-400 block mb-0.5">Acertos</span>
            <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {daySummary.acertos} ({daySummary.taxa.toFixed(0)}%)
            </span>
          </div>
          <div>
            <span className="text-zinc-600 dark:text-zinc-400 block mb-0.5">Erros</span>
            <span className="text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
              {daySummary.erros}
            </span>
          </div>
          <div>
            <span className="text-zinc-600 dark:text-zinc-400 block mb-0.5">Horário de Pico</span>
            <span className="text-base font-extrabold text-zinc-900 dark:text-white tabular-nums">
              {daySummary.peakHour} {daySummary.peakCount > 0 && `(${daySummary.peakCount}q)`}
            </span>
          </div>
        </div>

        {/* Legenda do Gráfico de Barras */}
        <div className="flex items-center justify-end gap-4 text-xs pt-1">
          <span className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
            Acertos
          </span>
          <span className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
            Erros
          </span>
        </div>

        {/* Gráfico de Barras 24 Horas */}
        <div className="h-60 sm:h-68 w-full pt-2">
          {daySummary.total === 0 ? (
            <div className="h-full w-full flex flex-col items-center justify-center border border-dashed border-[var(--card-border)] rounded-xl text-center p-6 bg-[var(--bg-muted)]/10">
              <Clock className="w-8 h-8 text-zinc-400 dark:text-zinc-500 mb-2 stroke-[1.5]" />
              <p className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                Nenhuma resolução registrada em {formatHumanDate(selectedDate)}
              </p>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-400 max-w-sm mt-1">
                Selecione outro dia nos botões acima ou resolva novas questões hoje para alimentar sua linha do tempo.
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyData} margin={{ top: 10, right: 10, left: -24, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={mode === 'dark' ? '#27272A' : '#E2E8F0'}
                  strokeOpacity={0.6}
                />
                <XAxis
                  dataKey="label"
                  axisLine={{ stroke: mode === 'dark' ? '#27272A' : '#CBD5E1' }}
                  tickLine={false}
                  tick={{ fill: mode === 'dark' ? '#71717A' : '#64748B', fontSize: 10, fontWeight: 500 }}
                  interval={1}
                  dy={6}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  tick={{ fill: mode === 'dark' ? '#71717A' : '#64748B', fontSize: 10 }}
                />
                <Tooltip content={<HourlyTooltip />} wrapperStyle={{ pointerEvents: 'none' }} />
                <Bar dataKey="acertos" name="Acertos" stackId="a" fill="#10B981" radius={[0, 0, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="erros" name="Erros" stackId="a" fill="#F43F5E" radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
};
