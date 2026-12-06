'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutGrid,
  ListChecks,
  FileQuestion,
  Folder,
  ClipboardCheck,
  BarChart3,
  Trophy,
  Settings,
  BookOpen,
  Compass,
  ChevronRight,
  ShieldCheck,
  BookX,
  Flag,
  Copy,
  FileText,
  ShieldAlert,
  Calendar,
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
    { id: 'home', label: 'Início', icon: LayoutGrid, href: '/dashboard', group: 'Estudo' },
    { id: 'banco', label: 'Banco de Questões', icon: FileQuestion, href: '/questoes' },
    {
      id: 'caderno_erros',
      label: 'Caderno de Erros',
      icon: BookX,
      href: '/caderno-de-erros',
      badge: pendingErrorsCount > 0 ? pendingErrorsCount : undefined
    },
    { id: 'flashcards', label: 'Flashcards', icon: Copy, href: '/flashcards' },
    { id: 'resumos', label: 'Materiais', icon: BookOpen, href: '/materiais' },
    { id: 'mapas', label: 'Mapas', icon: Compass, href: '/mapas' },
    { id: 'cronograma', label: 'Checklists e Cronograma', icon: ListChecks, href: '/cronograma', group: 'Planejamento' },
    { id: 'agenda', label: 'Agenda & Plantões', icon: Calendar, href: '/agenda' },
    { id: 'listas', label: 'Listas & Pastas', icon: Folder, href: '/listas' },
    { id: 'provas', label: 'Provas na Íntegra', icon: FileText, href: '/provas' },
    { id: 'simulados', label: 'Simulados Oficiais', icon: ClipboardCheck, href: '/simulados' },
    { id: 'stats', label: 'Meu Desempenho', icon: BarChart3, href: '/desempenho', group: 'Evolução' },
    { id: 'ranking', label: 'Ranking Oficial', icon: Trophy, href: '/ranking' },
    { id: 'configuracoes', label: 'Perfil & Ajustes', icon: Settings, href: '/configuracoes' },
    ...(isAdmin
      ? [
        { id: 'admin_usuarios' as ActiveTab, label: 'Usuários & Membros', icon: Users, href: '/admin/usuarios', group: 'Administração' },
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
          {onToggleCollapse && (
            <div
              aria-hidden="true"
              onClick={onToggleCollapse}
              className={`fixed inset-0 z-35 bg-black/15 dark:bg-black/35 backdrop-blur-[1px] hidden md:block transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto cursor-pointer'
              }`}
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
              } bg-[var(--bg-card,#ffffff)] dark:bg-[var(--card,#121215)] border-r border-[var(--card-border,#e2e8f0)] dark:border-[var(--card-border,#27272a)] flex flex-col shrink-0 h-screen max-h-screen fixed inset-y-0 left-0 z-40 hidden md:flex transition-[width,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] select-none overflow-hidden`
        }
        aria-label="Navegação Principal"
      >
      {/* 1. Topo: Logo Flat */}
      {!isMobileDrawer && (
        <div className="h-16 w-full border-b border-[var(--card-border,#e4e4e7)] dark:border-[var(--card-border,#27272a)]/80 flex items-center justify-start px-3 shrink-0 overflow-hidden">
          <Link
            href="/dashboard"
            prefetch={false}
            onClick={() => onNavigate?.('home')}
            className="flex items-center gap-2.5 p-1 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer group min-w-0"
            title={`Hippocampus • ${modalidade}`}
            aria-label="Ir para a página inicial"
          >
            <div className="relative h-8.5 flex items-center">
              <Logo
                className={`w-8 h-8 shrink-0 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isCollapsed ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none absolute left-0'
                }`}
                variant="symbol"
              />
              <Logo
                className={`h-8.5 w-auto max-w-[175px] shrink-0 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isCollapsed ? 'opacity-0 -translate-x-2 pointer-events-none' : 'opacity-100 translate-x-0'
                }`}
                variant="full"
              />
            </div>
          </Link>
        </div>
      )}

      {/* 2. Navegação Principal Flat */}
      <div
        className={`flex-1 min-h-0 py-3 space-y-1 w-full flex flex-col ${
          isMobileDrawer
            ? 'px-0 overflow-visible'
            : 'px-2 overflow-y-auto overflow-x-hidden no-scrollbar'
        }`}
      >
        {menuItems.map((item, idx) => {
          const Icon = item.icon;
          const groupLabel = 'group' in item ? item.group : undefined;
          const isFirstGroup = idx === 0;
          const isActive = pathname
            ? pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))
            : activeTab === item.id;

          const isEagerRoute = item.href === '/dashboard' || item.href === '/questoes';
          const shouldPrefetch = isEagerRoute || hoveredHref === item.href;

          const linkContent = (
            <Link
              href={item.href}
              prefetch={shouldPrefetch ? null : false}
              onMouseEnter={() => setHoveredHref(item.href)}
              onFocus={() => setHoveredHref(item.href)}
              onClick={() => onNavigate?.(item.id as ActiveTab)}
              aria-current={isActive ? 'page' : undefined}
              title={isCollapsed ? item.label : undefined}
              aria-label={item.label}
              className={`rounded-xl flex items-center transition-colors duration-150 cursor-pointer group relative ${
                isMobileDrawer
                  ? 'w-full px-3 py-2.5 min-h-[44px] gap-3 justify-start'
                  : 'w-full h-10 px-3.5 gap-3 justify-start overflow-hidden'
              } ${isActive
                ? 'shadow-xs font-semibold'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60'
              }`}
              style={{
                backgroundColor: isActive ? accentConfig.primaryHex : undefined,
                color: isActive ? accentConfig.primaryContrastHex : undefined
              }}
            >
              <div className="relative sidebar-icon-draw shrink-0">
                <Icon
                  className={`w-5 h-5 shrink-0 stroke-[1.8] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-6 ${isActive
                      ? ''
                      : 'text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-200'
                    }`}
                />
                {item.badge !== undefined && (
                  <span
                    className={`absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#09090b] transition-opacity duration-150 ${
                      isCollapsed && !isMobileDrawer ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  />
                )}
              </div>

              <div
                className={`flex items-center flex-1 min-w-0 gap-1.5 transition-[opacity,max-width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isCollapsed && !isMobileDrawer
                    ? 'opacity-0 max-w-0 overflow-hidden pointer-events-none'
                    : 'opacity-100 max-w-[180px]'
                }`}
              >
                <span
                  className={`text-xs font-medium tracking-tight truncate ${isActive
                      ? 'font-bold'
                      : 'text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-zinc-100'
                    }`}
                >
                  {item.label}
                </span>

                {!isTabActive(item.id as PlatformTabKey) && (
                  <Badge variant="warning" size="sm" className="ml-auto text-[9px] px-1.5 py-0.2 shrink-0">
                    Em breve
                  </Badge>
                )}

                {item.badge !== undefined && isTabActive(item.id as PlatformTabKey) && (
                  <Badge
                    variant={isActive ? 'default' : 'destructive'}
                    size="sm"
                    className={`ml-auto font-mono text-[10px] px-1.5 py-0.2 shrink-0 ${isActive ? 'bg-white/20 text-white border-transparent' : ''
                      }`}
                  >
                    {item.badge}
                  </Badge>
                )}
              </div>
            </Link>
          );

          const groupDivider = groupLabel ? (
            !isFirstGroup ? (
              <div className="relative my-1.5 px-2" aria-hidden="true">
                <div
                  className={`border-t border-zinc-200/80 dark:border-zinc-800/80 transition-all duration-200 ${
                    isCollapsed && !isMobileDrawer ? 'mx-1.5' : 'mx-0'
                  }`}
                />
                <span
                  className={`block text-[10px] font-bold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500 select-none overflow-hidden whitespace-nowrap transition-[max-height,opacity,margin] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isCollapsed && !isMobileDrawer ? 'max-h-0 opacity-0 mt-0' : 'max-h-6 opacity-100 mt-2'
                  }`}
                >
                  {groupLabel}
                </span>
              </div>
            ) : (
              <div
                className={`px-2 text-[10px] font-bold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500 select-none overflow-hidden whitespace-nowrap transition-[max-height,opacity,padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isCollapsed && !isMobileDrawer ? 'max-h-0 opacity-0 py-0' : 'max-h-6 opacity-100 pt-0.5 pb-1'
                }`}
              >
                {groupLabel}
              </div>
            )
          ) : null;

          return (
            <React.Fragment key={item.id}>
              {groupDivider}
              {isMobileDrawer ? (
                linkContent
              ) : (
                <Tooltip
                  content={item.label}
                  position="right"
                  disabled={!isCollapsed}
                  containerClassName="w-full"
                >
                  {linkContent}
                </Tooltip>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* 3. Rodapé com Botão Flat de Expandir/Recolher */}
      {!isMobileDrawer && onToggleCollapse && (
        <div className="p-2 border-t border-[var(--card-border,#e4e4e7)] dark:border-[var(--card-border,#27272a)]/80 w-full flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="w-full h-9 px-3.5 flex items-center justify-start gap-2.5 rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer active:scale-95 overflow-hidden"
            title={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            aria-label={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
          >
            <ChevronRight
              className={`w-4 h-4 shrink-0 stroke-[1.8] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isCollapsed ? 'rotate-0' : 'rotate-180'
              }`}
            />
            <span
              className={`truncate text-xs font-semibold transition-[opacity,max-width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isCollapsed ? 'opacity-0 max-w-0 pointer-events-none' : 'opacity-100 max-w-[140px]'
              }`}
            >
              Recolher barra
            </span>
          </button>
        </div>
      )}
      </aside>
    </>
  );
};
