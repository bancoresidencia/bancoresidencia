# Hippocampus Design System v2.0 — Como Editar e Atualizar o Site Automaticamente

Este diretório é a **Fonte Única de Verdade (SSOT)** do visual da plataforma. Toda alteração feita aqui ou nos primitivos de `src/components/ui/` é propagada automaticamente para todas as páginas do site.

## 1. Alterar Cores, Superfícies, Tipografia e Raios de Borda
- Edite `src/design-system/tokens.css` (importado automaticamente em `src/app/globals.css`).
- Qualquer mudança em `--radius-card`, `--ds-h1-size`, `--success`, `--warning`, `--destructive` ou nas classes `.ds-h1`, `.ds-h2`, `.ds-overline` atualiza o site inteiro imediatamente.

## 2. Alterar os 7 Acentos Dinâmicos (Azul, Verde, Laranja, Roxo, Vermelho, Rosa, Neutro)
- Edite `ACCENT_CONFIGS` em `src/context/ThemeContext.tsx` (e espelhe o hex inicial no script `banco-theme-init` em `src/app/layout.tsx` para evitar flash antes da hidratação).
- Todas as páginas que usam `var(--primary-color)`, `var(--primary-hover)`, `var(--primary-contrast)`, `var(--accent-subtle)` e `var(--accent-border)` herdam a nova cor automaticamente.

## 3. Alterar Botões, Cards, Inputs, Modais, Drawers e Cabeçalhos
- Edite o primitivo correspondente em `src/components/ui/`:
  - `Button.tsx`, `Card.tsx`, `Badge.tsx`, `Input.tsx`, `Select.tsx`, `Textarea.tsx`
  - `Dialog.tsx`, `ConfirmDialog.tsx`, `Drawer.tsx`, `Tabs.tsx`, `Toggle.tsx`, `Tooltip.tsx`
  - `PageContainer.tsx`, `PageHeader.tsx`, `EmptyState.tsx`, `Callout.tsx`, `KpiCard.tsx`
- Exemplo: mudar o raio ou a altura do `Button` em `src/components/ui/Button.tsx` atualiza todos os botões que usam `<Button>` em todo o site.

## 4. Validar com o Portão Automático de Design
Sempre após editar o Design System ou migrar uma página, rode:

```bash
npm run check:design && npm run lint && npm run build
```

Quando terminar de padronizar uma página antiga, remova os arquivos dela de `scripts/design_gate_legacy_allowlist.json` para blindá-la contra regressões.
