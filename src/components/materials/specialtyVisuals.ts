import React from 'react';
import {
  Baby,
  BookOpen,
  ShieldCheck,
  Stethoscope,
  type LucideIcon
} from 'lucide-react';

type CustomSvgIconProps = React.SVGProps<SVGSVGElement> & { strokeWidth?: number | string };
type SpecialtyIconComponent = LucideIcon | React.FC<CustomSvgIconProps>;

const ScalpelIcon: React.FC<CustomSvgIconProps> = ({ className, strokeWidth = 1.5, ...props }) =>
  React.createElement(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      className,
      ...props
    },
    React.createElement('path', {
      d: 'M19.5 4.5a2.12 2.12 0 0 1 0 3L11 16l-4 1 1-4 8.5-8.5a2.12 2.12 0 0 1 3 0Z'
    }),
    React.createElement('path', { d: 'm14 7 3 3' }),
    React.createElement('path', { d: 'M4 20h6' })
  );

const GynecologyIcon: React.FC<CustomSvgIconProps> = ({ className, strokeWidth = 1.5, ...props }) =>
  React.createElement(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      className,
      ...props
    },
    React.createElement('circle', { cx: '12', cy: '9', r: '5' }),
    React.createElement('path', { d: 'M12 14v7' }),
    React.createElement('path', { d: 'M9 18h6' })
  );

const ObstetricsIcon: React.FC<CustomSvgIconProps> = ({ className, strokeWidth = 1.5, ...props }) =>
  React.createElement(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      className,
      ...props
    },
    React.createElement('path', {
      d: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'
    }),
    React.createElement('circle', { cx: '12', cy: '11.5', r: '2.2' })
  );

export interface SpecialtyVisualMeta {
  icon: SpecialtyIconComponent;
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
    icon: ScalpelIcon,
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
    icon: GynecologyIcon,
    iconBgClass: 'bg-rose-500/10 border border-rose-500/20',
    iconTextClass: 'text-rose-600 dark:text-rose-400',
    barClass: 'bg-rose-500',
    accentBorderClass: 'hover:border-rose-500/35'
  },
  Obstetrícia: {
    icon: ObstetricsIcon,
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
