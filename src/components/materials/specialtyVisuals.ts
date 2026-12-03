import {
  Activity,
  Baby,
  BookOpen,
  HeartPulse,
  Layers,
  ShieldCheck,
  Stethoscope,
  type LucideIcon
} from 'lucide-react';

export interface SpecialtyVisualMeta {
  icon: LucideIcon;
  iconBgClass: string;
  iconTextClass: string;
  barClass: string;
  accentBorderClass: string;
}

const SPECIALTY_VISUALS: Record<string, SpecialtyVisualMeta> = {
  'Clínica Médica': {
    icon: Stethoscope,
    iconBgClass: 'bg-[var(--accent-subtle)] border border-[var(--accent-border)]',
    iconTextClass: 'text-[var(--primary-color)]',
    barClass: 'bg-[var(--primary-color)]',
    accentBorderClass: 'hover:border-[var(--accent-border)]'
  },
  'Cirurgia Geral': {
    icon: Activity,
    iconBgClass: 'bg-emerald-500/10 border border-emerald-500/20',
    iconTextClass: 'text-emerald-600 dark:text-emerald-400',
    barClass: 'bg-emerald-500',
    accentBorderClass: 'hover:border-emerald-500/35'
  },
  Pediatria: {
    icon: Baby,
    iconBgClass: 'bg-amber-500/10 border border-amber-500/20',
    iconTextClass: 'text-amber-600 dark:text-amber-400',
    barClass: 'bg-amber-500',
    accentBorderClass: 'hover:border-amber-500/35'
  },
  Ginecologia: {
    icon: Layers,
    iconBgClass: 'bg-rose-500/10 border border-rose-500/20',
    iconTextClass: 'text-rose-600 dark:text-rose-400',
    barClass: 'bg-rose-500',
    accentBorderClass: 'hover:border-rose-500/35'
  },
  Obstetrícia: {
    icon: HeartPulse,
    iconBgClass: 'bg-purple-500/10 border border-purple-500/20',
    iconTextClass: 'text-purple-600 dark:text-purple-400',
    barClass: 'bg-purple-500',
    accentBorderClass: 'hover:border-purple-500/35'
  },
  'Medicina Preventiva e Social': {
    icon: ShieldCheck,
    iconBgClass: 'bg-cyan-500/10 border border-cyan-500/20',
    iconTextClass: 'text-cyan-600 dark:text-cyan-400',
    barClass: 'bg-cyan-500',
    accentBorderClass: 'hover:border-cyan-500/35'
  }
};

const DEFAULT_VISUAL: SpecialtyVisualMeta = {
  icon: BookOpen,
  iconBgClass: 'bg-[var(--accent-subtle)] border border-[var(--accent-border)]',
  iconTextClass: 'text-[var(--primary-color)]',
  barClass: 'bg-[var(--primary-color)]',
  accentBorderClass: 'hover:border-[var(--accent-border)]'
};

export function getSpecialtyVisual(especialidade: string): SpecialtyVisualMeta {
  return SPECIALTY_VISUALS[especialidade] ?? DEFAULT_VISUAL;
}
