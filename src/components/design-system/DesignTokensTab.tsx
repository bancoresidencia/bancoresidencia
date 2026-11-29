'use client';

import React, { useState } from 'react';
import { Copy, Check, RotateCcw, Palette, Type, Square, Layers } from 'lucide-react';
import { useTheme, ACCENT_CONFIGS, type AccentColor } from '@/context/ThemeContext';
import { Button, Card, CardHeader, CardTitle, CardContent, Badge, Callout } from '@/components/ui';

interface EditableToken {
  cssVar: string;
  label: string;
  group: 'semantic' | 'typography' | 'radius';
  defaultLight: string;
  defaultDark: string;
  kind: 'color' | 'size';
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}

const EDITABLE_TOKENS: EditableToken[] = [
  { cssVar: '--success', label: 'Sucesso Clínico', group: 'semantic', defaultLight: '#059669', defaultDark: '#10b981', kind: 'color' },
  { cssVar: '--warning', label: 'Alerta / Atenção', group: 'semantic', defaultLight: '#d97706', defaultDark: '#f59e0b', kind: 'color' },
  { cssVar: '--destructive', label: 'Erro / Destrutivo', group: 'semantic', defaultLight: '#dc2626', defaultDark: '#ef4444', kind: 'color' },
  { cssVar: '--ds-h1-size', label: 'Tamanho H1', group: 'typography', defaultLight: '24', defaultDark: '24', kind: 'size', min: 20, max: 32, step: 1, unit: 'px' },
  { cssVar: '--ds-h2-size', label: 'Tamanho H2', group: 'typography', defaultLight: '18', defaultDark: '18', kind: 'size', min: 15, max: 24, step: 1, unit: 'px' },
  { cssVar: '--ds-h3-size', label: 'Tamanho H3', group: 'typography', defaultLight: '15', defaultDark: '15', kind: 'size', min: 13, max: 20, step: 1, unit: 'px' },
  { cssVar: '--radius-control', label: 'Raio Controles', group: 'radius', defaultLight: '8', defaultDark: '8', kind: 'size', min: 4, max: 14, step: 1, unit: 'px' },
  { cssVar: '--radius-input', label: 'Raio Inputs / Botões', group: 'radius', defaultLight: '12', defaultDark: '12', kind: 'size', min: 6, max: 18, step: 1, unit: 'px' },
  { cssVar: '--radius-card', label: 'Raio Cards / Modais', group: 'radius', defaultLight: '16', defaultDark: '16', kind: 'size', min: 8, max: 24, step: 2, unit: 'px' }
];

const SURFACE_TOKENS = [
  { cssVar: '--bg-page', name: 'Página', desc: 'Fundo levemente matizado (Claro) / #09090b (Escuro)' },
  { cssVar: '--bg-card', name: 'Card / Modal', desc: '#ffffff (Claro) / #121215 (Escuro)' },
  { cssVar: '--bg-subtle', name: 'Subsuperfície', desc: 'Inputs, tabs, rodapés de modal' },
  { cssVar: '--border-default', name: 'Borda Padrão', desc: '1px sutil sem tom azulado' },
  { cssVar: '--primary-color', name: 'Acento Primário', desc: 'Botões principais e seleções ativas' },
  { cssVar: '--accent-subtle', name: 'Acento Sutil', desc: 'Fundos de badges ativos e hover' }
];

export const DesignTokensTab: React.FC = () => {
  const { mode, accent, setAccent } = useTheme();
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);

  const applyToken = (token: EditableToken, rawValue: string) => {
    const formatted = token.kind === 'size' ? `${rawValue}${token.unit || 'px'}` : rawValue;
    setOverrides((prev) => ({ ...prev, [token.cssVar]: formatted }));
    document.documentElement.style.setProperty(token.cssVar, formatted);
  };

  const resetOverrides = () => {
    for (const cssVar of Object.keys(overrides)) {
      document.documentElement.style.removeProperty(cssVar);
    }
    setOverrides({});
  };

  const copyCssSnippet = async () => {
    const entries = Object.entries(overrides);
    const body =
      entries.length > 0
        ? entries.map(([k, v]) => `  ${k}: ${v};`).join('\n')
        : '  /* Nenhum override temporário ativo — edite os controles acima */';
    const snippet = `:root {\n${body}\n}`;
    await navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const getTokenDisplayValue = (token: EditableToken): string => {
    const current = overrides[token.cssVar];
    if (current) {
      return token.kind === 'size' ? current.replace(/px|rem/g, '') : current;
    }
    return mode === 'dark' ? token.defaultDark : token.defaultLight;
  };

  return (
    <div className="space-y-6">
      <Callout
        variant="accent"
        icon={<Palette className="w-4 h-4 text-[var(--primary-color)]" />}
        title="Fonte Única de Verdade: src/design-system/tokens.css"
      >
        Qualquer edição feita em <code className="font-mono text-xs">src/design-system/tokens.css</code> (direto no código ou pedindo no chat) atualiza automaticamente esta tela e todas as 293 páginas do site via Hot Reload. Você também pode testar ajustes temporários ao vivo abaixo.
      </Callout>

      {/* 1. 7 Acentos Dinâmicos */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="w-4 h-4 text-[var(--primary-color)]" />
              7 Acentos Dinâmicos Oficiais (ThemeContext)
            </CardTitle>
            <Badge variant="theme" size="sm">Ativo: {ACCENT_CONFIGS[accent].label}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {(Object.keys(ACCENT_CONFIGS) as AccentColor[]).map((key) => {
              const cfg = ACCENT_CONFIGS[key];
              const isSelected = accent === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAccent(key)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[var(--primary-color)] bg-[var(--accent-subtle)] ring-1 ring-[var(--primary-color)]'
                      : 'border-[var(--border-default)] bg-[var(--bg-subtle)] hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: cfg.primaryHex }}
                    />
                    <span className="text-xs font-bold text-[var(--fg-primary)] truncate">
                      {cfg.id}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--fg-muted)] truncate">{cfg.label}</p>
                  <p className="text-[10px] font-mono text-[var(--fg-muted)] mt-1">{cfg.primaryHex}</p>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 2. Superfícies & Camadas */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Superfícies Ativas ({mode === 'dark' ? 'True Neutral Dark' : 'Claro Matizado'})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SURFACE_TOKENS.map((t) => (
              <div
                key={t.cssVar}
                className="flex items-center gap-3 p-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]"
              >
                <div
                  className="w-11 h-11 rounded-lg border border-[var(--border-default)] shrink-0"
                  style={{ backgroundColor: `var(${t.cssVar})` }}
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--fg-primary)]">{t.name}</p>
                  <p className="text-[11px] font-mono text-[var(--primary-color)]">{t.cssVar}</p>
                  <p className="text-[11px] text-[var(--fg-muted)] truncate">{t.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 3. Playground Interativo de Tokens */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <CardTitle className="flex items-center gap-2 text-base">
              <Square className="w-4 h-4 text-[var(--primary-color)]" />
              Editor Ao Vivo de Variáveis CSS (Preview Imediato)
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                onClick={resetOverrides}
                disabled={Object.keys(overrides).length === 0}
              >
                Resetar
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                onClick={copyCssSnippet}
              >
                {copied ? 'Copiado!' : 'Copiar CSS'}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {EDITABLE_TOKENS.map((token) => {
              const val = getTokenDisplayValue(token);
              return (
                <div
                  key={token.cssVar}
                  className="p-3.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--fg-primary)]">{token.label}</span>
                    <code className="text-[10px] font-mono text-[var(--primary-color)]">{token.cssVar}</code>
                  </div>
                  {token.kind === 'color' ? (
                    <div className="flex items-center gap-2.5">
                      <input
                        type="color"
                        value={val}
                        onChange={(e) => applyToken(token, e.target.value)}
                        aria-label={token.label}
                        className="w-9 h-8 rounded-lg border border-[var(--border-default)] bg-transparent cursor-pointer"
                      />
                      <span className="text-xs font-mono text-[var(--fg-muted)]">{val}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={token.min}
                        max={token.max}
                        step={token.step}
                        value={val}
                        onChange={(e) => applyToken(token, e.target.value)}
                        aria-label={token.label}
                        className="flex-1 accent-[var(--primary-color)] cursor-pointer"
                      />
                      <span className="text-xs font-mono font-bold tabular-nums text-[var(--fg-primary)] w-12 text-right">
                        {val}{token.unit}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 4. Escala Tipográfica & Geometria */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Type className="w-4 h-4 text-[var(--primary-color)]" />
              Hierarquia Tipográfica (Inter + Tabular)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5">
            <div className="border-b border-[var(--border-default)] pb-2.5">
              <span className="ds-overline">Classe .ds-h1</span>
              <p className="ds-h1 mt-1">Título Principal da Página</p>
            </div>
            <div className="border-b border-[var(--border-default)] pb-2.5">
              <span className="ds-overline">Classe .ds-h2</span>
              <p className="ds-h2 mt-1">Título de Seção ou Modal</p>
            </div>
            <div className="border-b border-[var(--border-default)] pb-2.5">
              <span className="ds-overline">Classe .ds-h3</span>
              <p className="ds-h3 mt-1">Título de Card ou Subgrupo</p>
            </div>
            <div className="border-b border-[var(--border-default)] pb-2.5">
              <span className="ds-overline">Classe .ds-overline</span>
              <p className="text-sm text-[var(--fg-muted)] mt-1">
                Body UI (14px) — Enunciados e resumos usam 15px com line-height 1.68 para leitura clínica sem fadiga.
              </p>
            </div>
            <div>
              <span className="ds-overline">Classe .ds-kpi (tabular-nums)</span>
              <p className="ds-kpi text-3xl font-extrabold text-[var(--fg-primary)] mt-1">
                84,7% • 1.248 questões • 01:42:09
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Geometria Canônica (4 Raios — Máximo 16px em Cards)</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            {[
              { name: 'Controles / Tabs', cls: 'rounded-lg', cssVar: '--radius-control', px: '8px' },
              { name: 'Botões / Inputs', cls: 'rounded-xl', cssVar: '--radius-input', px: '12px' },
              { name: 'Cards / Modais', cls: 'rounded-2xl', cssVar: '--radius-card', px: '16px' },
              { name: 'Badges / Toggles', cls: 'rounded-full', cssVar: '--radius-pill', px: '9999px' }
            ].map((r) => (
              <div
                key={r.name}
                className="p-4 border border-[var(--accent-border)] bg-[var(--accent-subtle)] flex flex-col justify-between gap-2"
                style={{ borderRadius: `var(${r.cssVar})` }}
              >
                <span className="text-xs font-bold text-[var(--fg-primary)]">{r.name}</span>
                <div className="flex items-center justify-between text-[11px] font-mono text-[var(--primary-color)]">
                  <span>{r.cls}</span>
                  <span>{r.px}</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
