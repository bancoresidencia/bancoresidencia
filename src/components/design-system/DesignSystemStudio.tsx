'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Palette, Component, Sun, Moon, ExternalLink } from 'lucide-react';
import { useTheme, ACCENT_CONFIGS, type AccentColor } from '@/context/ThemeContext';
import { PageContainer, PageHeader, Button, Badge } from '@/components/ui';
import { DesignTokensTab } from './DesignTokensTab';
import { DesignComponentsTab } from './DesignComponentsTab';

type StudioTab = 'tokens' | 'components';

export const DesignSystemStudio: React.FC = () => {
  const [activeTab, setActiveTab] = useState<StudioTab>('tokens');
  const { mode, toggleMode, accent, setAccent } = useTheme();

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--fg-primary)]">
      {/* Barra Superior Fixa de Controle Ao Vivo */}
      <div className="sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--bg-card)]/95 backdrop-blur-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--primary-color)] shrink-0" />
            <span className="text-sm font-extrabold tracking-tight truncate">
              Design System Studio
            </span>
            <Badge variant="theme" size="sm" className="hidden sm:inline-flex">
              v2.0 Live
            </Badge>
          </div>

          {/* Seletor das 2 Abas Principais */}
          <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-default)]">
            <button
              type="button"
              onClick={() => setActiveTab('tokens')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'tokens'
                  ? 'bg-[var(--primary-color)] text-[var(--primary-contrast)] shadow-xs'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Tokens (tokens.css)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('components')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'components'
                  ? 'bg-[var(--primary-color)] text-[var(--primary-contrast)] shadow-xs'
                  : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
              }`}
            >
              <Component className="w-3.5 h-3.5" />
              <span>Componentes UI (22)</span>
            </button>
          </div>

          {/* Controles de Tema (7 Acentos + Claro/Escuro) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1 px-2 py-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]">
              {(Object.keys(ACCENT_CONFIGS) as AccentColor[]).map((key) => {
                const cfg = ACCENT_CONFIGS[key];
                const isSelected = accent === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAccent(key)}
                    title={cfg.label}
                    aria-label={`Acento ${cfg.label}`}
                    className={`w-4 h-4 rounded-full transition-transform cursor-pointer ${
                      isSelected ? 'scale-125 ring-2 ring-offset-1 ring-[var(--primary-color)]' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: cfg.primaryHex }}
                  />
                );
              })}
            </div>

            <Button
              variant="outline"
              size="icon-sm"
              onClick={toggleMode}
              title={mode === 'dark' ? 'Alternar para Modo Claro' : 'Alternar para Modo Escuro'}
              aria-label="Alternar tema claro/escuro"
            >
              {mode === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </Button>

            <Link
              href="/dashboard"
              className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--primary-color)] transition-colors"
            >
              <span>Site</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>

      {/* Conteúdo Principal */}
      <PageContainer width="default">
        <PageHeader
          icon={activeTab === 'tokens' ? <Palette className="w-5 h-5" /> : <Component className="w-5 h-5" />}
          title={
            activeTab === 'tokens'
              ? 'Tokens Globais — src/design-system/tokens.css'
              : 'Componentes Canônicos — src/components/ui/'
          }
          subtitle={
            activeTab === 'tokens'
              ? 'Inspecione e teste em tempo real superfícies, 7 acentos dinâmicos, tipografia Inter e geometria.'
              : 'Todos os 22 primitivos oficiais renderizados ao vivo com todas as variantes, tamanhos e overlays.'
          }
          actions={
            <div className="flex items-center gap-2">
              <Link href="/questoes">
                <Button variant="outline" size="xs">Ver /questoes</Button>
              </Link>
              <Link href="/cronograma">
                <Button variant="outline" size="xs">Ver /cronograma</Button>
              </Link>
            </div>
          }
        />

        {activeTab === 'tokens' ? <DesignTokensTab /> : <DesignComponentsTab />}
      </PageContainer>
    </div>
  );
};
