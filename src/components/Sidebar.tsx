'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarDays,
  FileQuestion,
  FolderOpen,
  ClipboardCheck,
  BarChart3,
  Trophy,
  Sliders,
  BookOpen,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  AlertOctagon,
  Flag,
  Layers,
  FileText,
  ShieldAlert,
  Clock,
  Users,
  CreditCard,
  Gift,
  DollarSign
} from 'lucide-react';
import { ActiveTab, Modalidade } from '@/types';
import { useTabAvailability } from '@/context/TabAvailabilityContext';
import { PlatformTabKey } from '@/types/tabAvailability';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { Logo } from '@/components/Logo';
import { Badge, Tooltip } from '@/components/ui';

interface SidebarProps {
  activeTab?: ActiveTab;
  onNavigate?: (tab: ActiveTab) => void;
  modalidade?: Modalidade;
  streakDays?: number;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  pendingErrorsCount?: number;
  isMobileDrawer?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onNavigate,
  modalidade = 'Residência Médica',
  streakDays: _streakDays = 1,
  isCollapsed = true,
  onToggleCollapse,
  pendingErrorsCount = 0,
  isMobileDrawer = false
}) => {
  const pathname = usePathname();
  const { accentConfig } = useTheme();
  const { isAdmin } = useAuth();
  const { isTabActive } = useTabAvailability();

  const [hoveredHref, setHoveredHref] = useState<string | null>(null);

  const menuItems = [
    { id: 'home', label: 'Início', icon: LayoutDashboard, href: '/dashboard' },
    { id: 'cronograma', label: 'Checklists e Cronograma', icon: CalendarDays, href: '/cronograma' },
    { id: 'agenda', label: 'Agenda & Plantões', icon: Clock, href: '/agenda' },
    { id: 'banco', label: 'Banco de Questões', icon: FileQuestion, href: '/questoes' },
    {
      id: 'caderno_erros',
      label: 'Caderno de Erros',
      icon: AlertOctagon,
      href: '/caderno-de-erros',
      badge: pendingErrorsCount > 0 ? pendingErrorsCount : undefined
    },
    { id: 'flashcards', label: 'Flashcards', icon: Layers, href: '/flashcards' },
    { id: 'resumos', label: 'Materiais', icon: BookOpen, href: '/materiais' },
    { id: 'listas', label: 'Listas & Pastas', icon: FolderOpen, href: '/listas' },
    { id: 'provas', label: 'Provas na Íntegra', icon: FileText, href: '/provas' },
    { id: 'simulados', label: 'Simulados Oficiais', icon: ClipboardCheck, href: '/simulados' },
    { id: 'stats', label: 'Meu Desempenho', icon: BarChart3, href: '/desempenho' },
    { id: 'ranking', label: 'Ranking Oficial', icon: Trophy, href: '/ranking' },
    { id: 'configuracoes', label: 'Perfil & Ajustes', icon: Sliders, href: '/configuracoes' },
    ...(isAdmin
      ? [
        { id: 'admin_usuarios' as ActiveTab, label: 'Usuários & Membros', icon: Users, href: '/admin/usuarios' },
        { id: 'admin_planos' as ActiveTab, label: 'Preços dos Planos', icon: DollarSign, href: '/admin/planos' },
        { id: 'admin_pagamentos' as ActiveTab, label: 'Histórico de Pagamentos', icon: CreditCard, href: '/admin/pagamentos' },
        { id: 'admin_embaixadores' as ActiveTab, label: 'Embaixadores & Saques', icon: Gift, href: '/admin/embaixadores' },
        { id: 'curadoria' as ActiveTab, label: 'Curadoria de Gabaritos', icon: ShieldCheck, href: '/admin/curadoria' },
        { id: 'reportes' as ActiveTab, label: 'Questões Reportadas', icon: Flag, href: '/admin/reportes' },
        { id: 'auditoria_medevo' as ActiveTab, label: 'Higienização MedEvo', icon: ShieldAlert, href: '/admin/medevo', badge: 410 },
        { id: 'admin_integridade' as ActiveTab, label: 'Integridade da Liga', icon: ShieldAlert, href: '/admin/integridade' }
      ]
      : [])
  ];

  return (
    <>
      {!isMobileDrawer && (
        <>
          {/* Trilho fixo de 64px no fluxo para impedir reflow global de layout/Recharts ao expandir */}
          <div className="hidden md:block w-16 shrink-0" aria-hidden="true" />
          {!isCollapsed && onToggleCollapse && (
            <div
              aria-hidden="true"
              onClick={onToggleCollapse}
              className="fixed inset-0 z-35 bg-black/15 dark:bg-black/35 backdrop-blur-[1px] hidden md:block animate-in fade-in duration-150 cursor-pointer"
            />
          )}
        </>
      )}
      <aside
        className={
          isMobileDrawer
            ? 'w-full flex flex-col select-none'
            : `${
                isCollapsed ? 'w-16' : 'w-60 shadow-2xl'
              } bg-[var(--bg-card,#ffffff)] dark:bg-[var(--card,#121215)] border-r border-[var(--card-border,#e2e8f0)] dark:border-[var(--card-border,#27272a)] flex flex-col shrink-0 h-screen max-h-screen fixed inset-y-0 left-0 z-40 hidden md:flex transition-[width,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] select-none ${isCollapsed ? 'overflow-visible' : 'overflow-hidden'}`
        }
        aria-label="Navegação Principal"
      >
      {/* 1. Topo: Logo Flat */}
      {!isMobileDrawer && (
        <div
          className={`h-16 w-full border-b border-[var(--card-border,#e4e4e7)] dark:border-[var(--card-border,#27272a)]/80 flex items-center ${
            isCollapsed ? 'justify-center' : 'justify-start px-3.5'
          }`}
        >
          <Link
            href="/dashboard"
            prefetch={false}
            onClick={() => onNavigate?.('home')}
            className="flex items-center gap-2.5 p-1 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer group min-w-0"
            title={`Hippocampus • ${modalidade}`}
            aria-label="Ir para a página inicial"
          >
            {isCollapsed ? (
              <Logo className="w-8 h-8 shrink-0 transition-transform duration-200 group-hover:scale-105" variant="symbol" />
            ) : (
              <Logo className="h-8.5 w-auto max-w-[175px] shrink-0 transition-transform duration-200 group-hover:scale-102" variant="full" />
            )}
          </Link>
        </div>
      )}

      {/* 2. Navegação Principal Flat */}
      <div
        className={`flex-1 py-3 space-y-1 w-full flex flex-col ${isMobileDrawer
            ? 'px-0 overflow-visible'
            : isCollapsed
              ? 'items-center px-2 overflow-y-auto no-scrollbar'
              : 'px-2.5 overflow-y-auto no-scrollbar'
          }`}
      >
        {menuItems.map((item) => {
          const Icon = item.icon;
          const showGroupDivider = item.id === 'listas' || item.id === 'stats' || item.id === 'admin_usuarios';
          const isActive = pathname
            ? pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))
            : activeTab === item.id;

          const isEagerRoute = item.href === '/dashboard' || item.href === '/questoes';
          const shouldPrefetch = isEagerRoute || hoveredHref === item.href;

          const linkContent = (
            <Link
              key={item.id}
              href={item.href}
              prefetch={shouldPrefetch ? null : false}
              onMouseEnter={() => setHoveredHref(item.href)}
              onFocus={() => setHoveredHref(item.href)}
              onClick={() => onNavigate?.(item.id as ActiveTab)}
              aria-current={isActive ? 'page' : undefined}
              title={isCollapsed ? undefined : item.label}
              aria-label={item.label}
              className={`rounded-xl flex items-center transition-all duration-150 cursor-pointer group relative ${isCollapsed
                  ? 'w-10 h-10 justify-center'
                  : isMobileDrawer
                    ? 'w-full px-3 py-2.5 min-h-[44px] gap-3 justify-start'
                    : 'w-full px-2.5 py-2 gap-2.5 justify-start'
                } ${isActive
                  ? 'shadow-xs font-semibold'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60'
                }`}
              style={{
                backgroundColor: isActive ? accentConfig.primaryHex : undefined,
                color: isActive ? accentConfig.primaryContrastHex : undefined
              }}
            >
              <div className="relative sidebar-icon-draw">
                <Icon
                  className={`w-4.5 h-4.5 shrink-0 stroke-[1.8] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-6 ${isActive
                      ? ''
                      : 'text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-200'
                    }`}
                />
                {isCollapsed && item.badge !== undefined && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#09090b]" />
                )}
              </div>

              {isCollapsed && !isMobileDrawer && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-full ml-3 z-50 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-white dark:text-zinc-900 whitespace-nowrap shadow-lg opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 ease-out"
                >
                  {item.label}
                </span>
              )}

              {!isCollapsed && (
                <>
                  <span
                    className={`text-xs font-medium tracking-tight truncate ${isActive
                        ? 'font-bold'
                        : 'text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-zinc-100'
                      }`}
                  >
                    {item.label}
                  </span>

                  {!isTabActive(item.id as PlatformTabKey) && (
                    <Badge variant="warning" size="sm" className="ml-auto text-[9px] px-1.5 py-0.2">
                      Em breve
                    </Badge>
                  )}

                  {item.badge !== undefined && isTabActive(item.id as PlatformTabKey) && (
                    <Badge
                      variant={isActive ? 'default' : 'destructive'}
                      size="sm"
                      className={`ml-auto font-mono text-[10px] px-1.5 py-0.2 ${isActive ? 'bg-white/20 text-white border-transparent' : ''
                        }`}
                    >
                      {item.badge}
                    </Badge>
                  )}
                </>
              )}
            </Link>
          );

          const groupDivider = showGroupDivider ? (
            <div
              className={
                isCollapsed
                  ? 'w-6 border-t border-zinc-200 dark:border-zinc-800 my-1.5'
                  : 'border-t border-zinc-200/80 dark:border-zinc-800/80 my-2 mx-2'
              }
              aria-hidden="true"
            />
          ) : null;

          if (isCollapsed && !isMobileDrawer) {
            return (
              <React.Fragment key={item.id}>
                {groupDivider}
                <Tooltip content={item.label} position="right">
                  {linkContent}
                </Tooltip>
              </React.Fragment>
            );
          }

          return (
            <React.Fragment key={item.id}>
              {groupDivider}
              {linkContent}
            </React.Fragment>
          );
        })}
      </div>

      {/* 3. Rodapé com Botão Flat de Expandir/Recolher */}
      {!isMobileDrawer && onToggleCollapse && (
        <div
          className={`p-2.5 border-t border-[var(--card-border,#e4e4e7)] dark:border-[var(--card-border,#27272a)]/80 w-full flex ${isCollapsed ? 'justify-center' : 'justify-between items-center'
            }`}
        >
          <button
            type="button"
            onClick={onToggleCollapse}
            className={`flex items-center gap-2 rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer active:scale-95 ${isCollapsed ? 'p-2' : 'px-2.5 py-1.5 w-full text-xs font-semibold'
              }`}
            title={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            aria-label={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4 stroke-[1.8]" />
            ) : (
              <>
                <PanelLeftClose className="w-3.5 h-3.5 shrink-0 stroke-[1.8] text-zinc-400" />
                <span className="truncate text-xs">Recolher barra</span>
              </>
            )}
          </button>
        </div>
      )}
      </aside>
    </>
  );
};
