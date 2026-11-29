'use client';

import React, { useState } from 'react';
import {
  Search,
  Plus,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Info,
  XCircle,
  BookOpen,
  Target,
  Clock,
  Flame,
  FolderOpen,
  SlidersHorizontal,
  Layers
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import {
  Button,
  BackArrowButton,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  Badge,
  Input,
  Select,
  Textarea,
  ProgressBar,
  Dialog,
  ConfirmDialog,
  Drawer,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Skeleton,
  DeferredSkeleton,
  Toggle,
  Tooltip,
  StreakTracker,
  PageContainer,
  PageHeader,
  EmptyState,
  Callout,
  KpiCard,
  type StreakDayItem
} from '@/components/ui';

const SAMPLE_STREAK: StreakDayItem[] = [
  { dayLabel: 'Seg', dateStr: '23/11', isCompleted: true, isToday: false, isFuture: false },
  { dayLabel: 'Ter', dateStr: '24/11', isCompleted: true, isToday: false, isFuture: false },
  { dayLabel: 'Qua', dateStr: '25/11', isCompleted: true, isToday: false, isFuture: false },
  { dayLabel: 'Qui', dateStr: '26/11', isCompleted: false, isToday: false, isFuture: false },
  { dayLabel: 'Sex', dateStr: '27/11', isCompleted: true, isToday: false, isFuture: false },
  { dayLabel: 'Sáb', dateStr: '28/11', isCompleted: true, isToday: true, isFuture: false },
  { dayLabel: 'Dom', dateStr: '29/11', isCompleted: false, isToday: false, isFuture: true }
];

export const DesignComponentsTab: React.FC = () => {
  const { accentConfig } = useTheme();
  const [filter, setFilter] = useState('');
  const [toggleSm, setToggleSm] = useState(true);
  const [toggleMd, setToggleMd] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'primary' | 'destructive' | null>(null);
  const [drawerSide, setDrawerSide] = useState<'right' | 'left' | null>(null);
  const [deferredKey, setDeferredKey] = useState(0);

  const match = (keywords: string) =>
    !filter.trim() || keywords.toLowerCase().includes(filter.trim().toLowerCase());

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="ds-h2">Catálogo Completo — src/components/ui/ (22 primitivos)</h2>
          <p className="text-xs text-[var(--fg-muted)] mt-0.5">
            Todos os componentes abaixo são instâncias reais e interativas. Editar qualquer arquivo em <code className="font-mono">src/components/ui/</code> atualiza esta página instantaneamente.
          </p>
        </div>
        <div className="w-full sm:w-72">
          <Input
            size="sm"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrar componente (ex: Button, Drawer)..."
            leftIcon={<Search className="w-3.5 h-3.5" />}
          />
        </div>
      </div>

      {/* 1. Button & BackArrowButton */}
      {match('button backarrowbutton botao acoes') && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">1. Button &amp; 2. BackArrowButton</CardTitle>
              <Badge variant="theme" size="sm">Button.tsx • BackArrowButton.tsx</Badge>
            </div>
            <CardDescription>7 variantes oficiais, 6 tamanhos (com 44px em telas touch) e estados interativos.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary">Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="subtle">Subtle</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Button variant="link">Link</Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-default)]">
              <Button size="xs">XS</Button>
              <Button size="sm">SM</Button>
              <Button size="md" leftIcon={<Plus className="w-4 h-4" />}>MD com ícone</Button>
              <Button size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>LG</Button>
              <Button size="icon" aria-label="Ícone"><SlidersHorizontal className="w-4 h-4" /></Button>
              <Button size="icon-sm" variant="outline" aria-label="Ícone pequeno"><Plus className="w-3.5 h-3.5" /></Button>
              <Button isLoading>Carregando</Button>
              <Button disabled>Desabilitado</Button>
              <BackArrowButton onClick={() => {}} title="Voltar" ariaLabel="Voltar" />
              <BackArrowButton onClick={() => {}} variant="ghost" title="Voltar Ghost" ariaLabel="Voltar Ghost" />
            </div>
          </CardContent>
        </Card>
      )}

      {/* 3. Card */}
      {match('card superficie container') && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">3. Card (default, interactive, bordered, flat)</CardTitle>
              <Badge variant="theme" size="sm">Card.tsx</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(['default', 'interactive', 'bordered', 'flat'] as const).map((v) => (
                <Card key={v} variant={v}>
                  <CardHeader>
                    <CardTitle className="text-sm capitalize">{v}</CardTitle>
                    <CardDescription>Superfície canônica rounded-2xl.</CardDescription>
                  </CardHeader>
                  <CardContent className="text-xs text-[var(--fg-muted)]">
                    Conteúdo interno com padding p-4 sm:p-5.
                  </CardContent>
                  <CardFooter className="pt-3 text-[11px] font-mono text-[var(--primary-color)]">
                    variant=&quot;{v}&quot;
                  </CardFooter>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4. Badge */}
      {match('badge tag pill status') && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">4. Badge (10 variantes + sm/md)</CardTitle>
              <Badge variant="theme" size="sm">Badge.tsx</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(['default', 'theme', 'secondary', 'outline', 'success', 'warning', 'destructive', 'time', 'accuracy', 'energy'] as const).map((v) => (
                <Badge key={v} variant={v}>{v}</Badge>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="theme" size="sm" icon={<Layers className="w-3 h-3" />}>sm + ícone</Badge>
              <Badge variant="success" size="sm">ENARE 2025</Badge>
              <Badge variant="warning" size="sm">Revisão R1</Badge>
              <Badge variant="destructive" size="sm">Anulada</Badge>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 5. Input, 6. Select, 7. Textarea, 8. Toggle */}
      {match('input select textarea toggle switch formulario') && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">5. Input • 6. Select • 7. Textarea • 8. Toggle</CardTitle>
              <Badge variant="theme" size="sm">Formulários</Badge>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <Input placeholder="Input padrão (md)" leftIcon={<Search className="w-4 h-4" />} />
              <Input size="sm" placeholder="Input compacto (sm)" />
              <Input error placeholder="Estado de erro" />
              <Input disabled placeholder="Estado desabilitado" />
            </div>
            <div className="space-y-3">
              <Select label="Especialidade Médica" hint="Usado em filtros e modais">
                <option>Clínica Médica</option>
                <option>Cirurgia Geral</option>
                <option>Pediatria</option>
                <option>Ginecologia e Obstetrícia</option>
                <option>Medicina Preventiva</option>
              </Select>
              <Textarea label="Anotação Clínica" rows={2} placeholder="Escreva sua observação..." />
              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--fg-primary)]">
                  <Toggle size="sm" checked={toggleSm} onCheckedChange={setToggleSm} aria-label="Toggle SM" />
                  Toggle SM ({toggleSm ? 'Ativo' : 'Off'})
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--fg-primary)]">
                  <Toggle size="md" checked={toggleMd} onCheckedChange={setToggleMd} aria-label="Toggle MD" />
                  Toggle MD (teste no Monocromático Escuro)
                </label>
                <Toggle checked={false} onCheckedChange={() => {}} disabled aria-label="Toggle desabilitado" />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 9. Tabs, 10. ProgressBar, 11. Tooltip */}
      {match('tabs progressbar tooltip barra progresso') && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">9. Tabs • 10. ProgressBar • 11. Tooltip</CardTitle>
              <Badge variant="theme" size="sm">Navegação &amp; Feedback</Badge>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <Tabs defaultValue="aba1">
                <TabsList>
                  <TabsTrigger value="aba1">Resumo Clínico</TabsTrigger>
                  <TabsTrigger value="aba2">Questões</TabsTrigger>
                  <TabsTrigger value="aba3">Flashcards</TabsTrigger>
                </TabsList>
                <TabsContent value="aba1" className="pt-3 text-xs text-[var(--fg-muted)]">
                  Conteúdo da aba 1 usando o primitivo <code className="font-mono">Tabs</code>.
                </TabsContent>
                <TabsContent value="aba2" className="pt-3 text-xs text-[var(--fg-muted)]">
                  Conteúdo da aba 2 — transição instantânea sem layout shift.
                </TabsContent>
                <TabsContent value="aba3" className="pt-3 text-xs text-[var(--fg-muted)]">
                  Conteúdo da aba 3 — pronto para FSRS.
                </TabsContent>
              </Tabs>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Tooltip content="Tooltip no topo" position="top">
                  <Button size="xs" variant="outline">Hover Top</Button>
                </Tooltip>
                <Tooltip content="Tooltip embaixo" position="bottom">
                  <Button size="xs" variant="outline">Hover Bottom</Button>
                </Tooltip>
                <Tooltip content="Tooltip à direita" position="right">
                  <Button size="xs" variant="outline">Hover Right</Button>
                </Tooltip>
              </div>
            </div>

            <div className="space-y-3">
              <ProgressBar value={78} variant="primary" size="md" showLabel />
              <ProgressBar value={86} variant="accuracy" size="sm" showLabel />
              <ProgressBar value={62} variant="time" size="sm" showLabel />
              <ProgressBar value={91} variant="success" size="xs" />
              <ProgressBar value={45} variant="energy" size="md" />
              <ProgressBar value={24} variant="destructive" size="lg" />
            </div>
          </CardContent>
        </Card>
      )}

      {/* 12. Dialog, 13. ConfirmDialog, 14. Drawer */}
      {match('dialog confirmdialog drawer modal overlay') && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">12. Dialog • 13. ConfirmDialog • 14. Drawer</CardTitle>
              <Badge variant="theme" size="sm">Overlays Seguros (Zero window.confirm)</Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2.5">
            <Button variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
              Abrir Dialog
            </Button>
            <Button variant="outline" size="sm" onClick={() => setConfirmMode('primary')}>
              Abrir ConfirmDialog (Primary)
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setConfirmMode('destructive')}>
              Abrir ConfirmDialog (Destructive)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setDrawerSide('right')}>
              Abrir Drawer (Direita)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setDrawerSide('left')}>
              Abrir Drawer (Esquerda)
            </Button>
          </CardContent>
        </Card>
      )}

      {/* 15. PageContainer, 16. PageHeader, 17. KpiCard */}
      {match('pagecontainer pageheader kpicard layout cabecalho metrica') && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">15. PageContainer • 16. PageHeader • 17. KpiCard</CardTitle>
              <Badge variant="theme" size="sm">Estrutura de Página</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
              <PageHeader
                icon={<BookOpen className="w-5 h-5" />}
                title="Exemplo de PageHeader"
                subtitle="1 único H1 por rota, ícone no acento ativo e slot de ações alinhado."
                actions={<Button size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />}>Nova Ação</Button>}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <KpiCard label="Taxa de Acerto" value="84,2%" delta="+3,4%" hint="Últimas 200 questões" icon={<Target className="w-4 h-4" />} accent />
              <KpiCard label="Tempo Hoje" value="02:15:40" hint="Meta diária: 3h" icon={<Clock className="w-4 h-4" />} />
              <KpiCard label="Sequência" value="14 dias" delta="Recorde" hint="Consistência semanal" icon={<Flame className="w-4 h-4" />} />
            </div>

            <PageContainer width="narrow" className="py-2 px-3 rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)] text-center text-xs text-[var(--fg-muted)]">
              <code className="font-mono">PageContainer</code> — larguras oficiais: <strong>narrow</strong> (max-w-4xl) • <strong>default</strong> (max-w-7xl) • <strong>wide</strong> (max-w-[1600px] para /cronograma)
            </PageContainer>
          </CardContent>
        </Card>
      )}

      {/* 18. Callout, 19. EmptyState, 22. StreakTracker */}
      {match('callout emptystate streaktracker aviso vazio consistencia') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">18. Callout (5 variantes)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <Callout variant="accent" icon={<Info className="w-4 h-4 text-[var(--primary-color)]" />} title="Destaque do Tema">
                Acompanha automaticamente o acento selecionado.
              </Callout>
              <Callout variant="success" icon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />} title="Conduta Padrão-Ouro">
                Usado para confirmações e acertos clínicos.
              </Callout>
              <Callout variant="warning" icon={<AlertTriangle className="w-4 h-4 text-amber-500" />} title="Armadilha de Prova">
                Atenção a pegadinhas clássicas de banca.
              </Callout>
              <Callout variant="destructive" icon={<XCircle className="w-4 h-4 text-red-500" />} title="Ação Crítica">
                Alertas destrutivos ou erros de validação.
              </Callout>
              <Callout variant="neutral" title="Nota Neutra">
                Observação auxiliar sem peso semântico.
              </Callout>
            </CardContent>
          </Card>

          <div className="space-y-5">
            <EmptyState
              icon={<FolderOpen className="w-5 h-5" />}
              title="19. EmptyState — Nenhum caderno criado"
              description="Padroniza estados vazios em listas, filtros sem resultado e revisões concluídas."
              action={<Button size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />}>Criar primeiro caderno</Button>}
            />

            <Card>
              <CardHeader>
                <CardTitle className="text-base">22. StreakTracker (xs / sm / md)</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-6">
                <StreakTracker days={SAMPLE_STREAK} accentHex={accentConfig.primaryHex} size="xs" />
                <StreakTracker days={SAMPLE_STREAK} accentHex={accentConfig.primaryHex} size="sm" />
                <StreakTracker days={SAMPLE_STREAK} accentHex={accentConfig.primaryHex} size="md" />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* 20. Skeleton & 21. DeferredSkeleton */}
      {match('skeleton deferredskeleton loading carregamento') && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="text-base">20. Skeleton &amp; 21. DeferredSkeleton</CardTitle>
              <Button size="xs" variant="outline" onClick={() => setDeferredKey((k) => k + 1)}>
                Testar Delay (150ms)
              </Button>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                <Skeleton variant="circular" className="w-10 h-10" />
                <div className="flex-1 space-y-2">
                  <Skeleton variant="text" className="w-2/3" />
                  <Skeleton variant="text" className="w-1/2 h-3" />
                </div>
              </div>
              <Skeleton variant="card" className="h-20" />
            </div>
            <DeferredSkeleton key={deferredKey} delayMs={150} className="min-h-0">
              <div className="space-y-2">
                <Skeleton variant="rectangular" className="h-8 w-full" />
                <Skeleton variant="rectangular" className="h-16 w-full" />
              </div>
            </DeferredSkeleton>
          </CardContent>
        </Card>
      )}

      {/* Overlays Reais */}
      <Dialog isOpen={dialogOpen} onClose={() => setDialogOpen(false)} size="sm">
        <div className="p-5 space-y-2">
          <h2 className="ds-h2">Dialog Canônico</h2>
          <p className="text-sm text-[var(--fg-muted)]">
            Fecha com tecla Esc, clique fora ou botão voltar. Usa <code className="font-mono">rounded-2xl</code> e <code className="font-mono">var(--bg-card)</code>.
          </p>
        </div>
        <div className="px-5 py-3.5 border-t border-[var(--border-default)] bg-[var(--bg-subtle)] flex justify-end">
          <Button size="sm" onClick={() => setDialogOpen(false)}>Entendi</Button>
        </div>
      </Dialog>

      <ConfirmDialog
        isOpen={confirmMode !== null}
        onClose={() => setConfirmMode(null)}
        onConfirm={() => setConfirmMode(null)}
        title={confirmMode === 'destructive' ? 'Excluir item?' : 'Confirmar ação'}
        description="Este primitivo substituiu 100% dos diálogos nativos de confirmação do navegador em todo o site."
        confirmLabel={confirmMode === 'destructive' ? 'Excluir' : 'Confirmar'}
        variant={confirmMode === 'destructive' ? 'destructive' : 'primary'}
      />

      <Drawer
        isOpen={drawerSide !== null}
        onClose={() => setDrawerSide(null)}
        side={drawerSide || 'right'}
        title="Drawer Canônico"
        subtitle={`Lado: ${drawerSide || 'right'} — fecha com Esc ou clique no backdrop`}
      >
        <p className="text-sm text-[var(--fg-muted)] leading-relaxed">
          Gaveta lateral padronizada do Hippocampus Design System v2.0 para filtros avançados, detalhes de estudo e configurações rápidas.
        </p>
      </Drawer>
    </div>
  );
};
