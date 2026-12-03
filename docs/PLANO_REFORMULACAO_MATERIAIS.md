# Plano Estruturado de Reformulação Completa: `/resumos` → `/materiais`

> **Documento:** Arquitetura, Design System, Auditoria de Riscos e Roteiro de Implementação em Etapas  
> **Plataforma:** Banco Residência (Hippocampus)  
> **Escopo:** Reformulação completa de design, navegação, experiência de leitura, ferramentas de anotação, checklist integrado ao Cronograma e blocos interativos compactos de Questões e Flashcards na nova rota `/materiais` (**sem produção de conteúdo teórico nesta fase**).  
> **Base de Diagnóstico:** Inspeção ao vivo via Chrome DevTools em `http://localhost:3000/resumos` (desktop `1440×900` e mobile `390×844`, DOM, rede e console) + auditoria completa da codebase, migrações Supabase e Hippocampus Design System v2.0.

---

## 1. Diagnóstico do Estado Atual (Chrome DevTools + Codebase)

### 1.1 Achados da Inspeção ao Vivo (`http://localhost:3000/resumos`)

| Dimensão | Evidência Observada no Chrome DevTools | Impacto no Produto |
| :--- | :--- | :--- |
| **Identidade e Ruído Visual no Topo** | Título `Resumos Clínicos`, badge `DIRETRIZES & CONDUTAS` e 4 KPI cards (`RESUMOS CLÍNICOS 786`, `TEMAS OFICIAIS 95`, `EVIDÊNCIAS OFICIAIS 100%`, `TEMPO MÉDIO 5 min`) empurram os cards de especialidades para baixo da dobra. | Excesso cognitivo; métricas decorativas/fixas (`100%`, `5 min`) sem valor real para o aluno. |
| **Repetição Massiva de Textos Placeholder** | Dentro de qualquer tema expandido (ex.: `Cardiologia`), todos os 20 cards de foco repetem os mesmos textos genéricos (`"Cardiologia"`, `"Diretriz Oficial"`, `"Síntese clínica e condutas padrão-ouro para [Foco]..."`, `"Critérios diagnósticos..."`, `"Protocolos de conduta imediata..."`, `"5 min de leitura"`). | Sensação de conteúdo artificial/inflado; dificulta distinguir quais focos têm material publicado vs. em produção. |
| **Erro Gramatical de Concordância** | Botões `"Praticar 1 Flashcards"` e tooltip `"Praticar 1 flashcards deste foco"`. | Quebra de polish editorial em `pt-BR`. |
| **Mojibake UTF-8 no Leitor** | Textos corrompidos renderizados em tela: `â€¢` (separador), `Ponto CrÃ­tico`, `PÃ©rolas de Alto Rendimento`, `setas â†  / â†’`, `PrÃ³ximo ponto-chave`, `Fixar este conteÃºdo na memÃ³ria`, `SumÃ¡rio (6)` no botão flutuante mobile. | Bugs visuais graves + quebra silenciosa de substituições regex em `formatMedicalMath` e interceptadores de blocos no leitor. |
| **Ausência de URL por Material** | Ao abrir um resumo (`Endoscopia Digestiva Alta & HDA`), a URL permanece `http://localhost:3000/resumos`. | Recarregar a página (F5), usar o botão Voltar do navegador ou compartilhar o link de um material não funciona. |
| **Conflito de Posicionamento e Colisão Mobile** | 8 elementos `position: fixed` simultâneos. Em `390×844`, a barra vertical da Caneta Médica (`right`) sobrepõe o botão `"Praticar 1 Flas..."` (cortando o texto), sobrepõe o corpo do texto e colide diretamente com o FAB `"SumÃ¡rio (6)"` e o FAB verde da caneta acima da bottom bar. | Experiência mobile severamente comprometida; impossível usar caneta e sumário juntos com fluidez. |
| **Duplicidade Confusa de Marca-Texto** | Existe um `Marca-texto` DOM na barra superior do leitor (`StudyHighlighterBar`) e outro `Marca-texto` canvas/SVG na barra lateral da Caneta (`StudyInkToolbar`), além do copy `"Limpar todos os desenhos desta questão"` vazando dentro do resumo. | Ambiguidade funcional para o aluno e vazamento de contexto da tela de Questões. |
| **Barra de Tópicos Horizontal com Scrollbar** | A barra de pílulas no topo exibe scrollbar nativa horizontal, não mostra subtópicos (`H3`) e consome altura útil da leitura. | Navegação intra-documento pobre em materiais longos (especialmente na futura versão `Livro`). |
| **Tempestade de Rede & Overfetching (`select=*`)** | Ao abrir `/resumos`, o cliente dispara `study_materials?select=*&status=eq.published` **6+ vezes** (baixando o `markdown_content` completo de todos os materiais já na listagem!) e dispara em cascata `user_flashcard_progress`, `user_flashcard_decks`, `user_created_flashcards`, `user_flashcard_daily_logs`, `profiles` e `user_study_progress` repetidas vezes. | Risco crítico de degradação de memória/rede quando houver dezenas ou centenas de materiais com versões `Resumo` e `Livro`. |
| **Erro 403 no Console (Admin 2FA)** | `POST /api/tab-availability` retorna `403` quando admin sem 2FA interage com toggle de aba. | Comportamento esperado de segurança 2FA, mas deve ser tratado com feedback de UI limpo e sem disparos automáticos indevidos. |

### 1.2 Achados da Auditoria da Codebase

- **Acoplamento Monolítico:** `src/app/(platform)/resumos/page.tsx` delega para `src/components/FlashcardsView.tsx` (**2.064 linhas**), que mistura `/flashcards` e `/resumos` no mesmo arquivo, e abre `src/components/StudyMaterialReader.tsx` (**2.450 linhas**). Ambos violam fortemente o limite modular de ~350 linhas.
- **Violação de Taxonomia & Dados Estáticos:**
  - `FlashcardsView.tsx` lê `clinicalHierarchy` de `src/data/mockQuestions.ts`, enquanto `/cronograma` lê `src/data/hierarquiaCompletaFiltros.json` (884 KB — **95 temas, 786 focos, 6 especialidades canônicas**).
  - `src/data/studyMaterialsData.ts` (**436 KB**, 11 materiais) usa `'Ginecologia e Obstetrícia'` unificado (enquanto a Taxonomia v3 separa `Ginecologia` e `Obstetrícia`) e `focusId` arbitrários em vez de `buildFocusKey(esp, tema, foco)`.
  - `src/services/taxonomySearchService.ts` usa `'Cirurgia'` em vez de `'Cirurgia Geral'`.
  - O Portão de Design (`npm run check:design`) **proíbe** `import` estático de arquivos em `@/data/*` > 50 KB dentro de arquivos `'use client'`.
- **Rota Quebrada de Questões:** `StudyMaterialReader.tsx` define `quizBasePath = '/banco'` como padrão (dependendo de redirect 308 para `/questoes`).
- **Duas Fontes de Verdade para Checklist:** `/resumos` grava `user_study_progress.is_completed = true` automaticamente só por *abrir* o resumo (`saveLastReadSummary`), enquanto `/cronograma` usa `public.user_focus_progress` (`focus_key`, `is_studied`). Os dois estados nunca conversam.
- **Limitações da Caneta (`StudyInkLayer`) em Documentos Longos:**
  - `POST /api/student/ink` rejeita > **800 traços** (`HTTP 413`).
  - Um único `<svg>` sobre um capítulo longo re-renderiza todos os traços a cada amostra do ponteiro (lag em capítulos densos).
  - Apenas `<h2>` possui `data-ink-block`; parágrafos, listas e tabelas não têm âncora, causando **drift vertical** ao redimensionar tela, mudar fonte ou expandir questões inline.
  - Traços de marca-texto no `zIndex: 1` ficam **ocultos** atrás de cards, tabelas e callouts com fundo opaco.
  - `StickyPostIt` da caneta é salvo apenas em `localStorage` (não sincroniza na conta do aluno) e usa coordenadas absolutas `(x, y)` frágeis.
  - `StudyInkLayer.tsx` contém emoji literal `🎨` (violação de `check:design`) e copy `"desta questão"`.
- **Markdown & Fórmulas:** Nem `katex` nem `react-markdown` estão instalados em `package.json`; o leitor atual usa parser regex manual e `formatMedicalMath` (corrompido por mojibake).

---

## 2. Matriz Preventiva de Bugs, Contradições, Repetições e Disfunções

Esta matriz garante que cada problema identificado tenha uma contramedida estrutural **antes** de escrever código:

| # | Risco / Contradição / Bug | Causa Raiz | Solução Estrutural Obrigatória |
| :-: | :--- | :--- | :--- |
| **R1** | **Quebra de links externos, favoritos e Feature Flags ao migrar `/resumos` → `/materiais`** | 15+ arquivos referenciam `/resumos`; `platform_settings.tab_availability_settings` no Supabase persiste a chave `'resumos'`. | 1) Adicionar redirects 308 em `next.config.ts`: `/resumos` → `/materiais` e `/resumos/:path*` → `/materiais/:path*` (preservando query params).<br>2) Incluir `'/materiais'` em `PROTECTED_PLATFORM_ROUTES` (`src/proxy.ts`).<br>3) Em `TabAvailabilityContext`, manter retrocompatibilidade lendo `settings.materiais ?? settings.resumos`, atualizar label para `"Materiais"` e path para `"/materiais"`.<br>4) Atualizar todos os links internos (`Sidebar`, `AppShell`, `GlobalSearchBar`, `Cronograma`, `CadernoDeErros`, `StudentHomeDashboard`, `dashboard/page.tsx`, `app/page.tsx`). |
| **R2** | **Contradição entre Checklist de Materiais e Checklist do Cronograma** | `user_study_progress.is_completed` é gravado ao *abrir* o resumo e desconectado de `user_focus_progress.is_studied`. | **Separação semântica + sincronização explícita:**<br>• `user_study_progress`: rastreia **leitura do material** (`material_completed` explícito pelo usuário — nunca automático ao abrir! — + `last_read_at`, `last_mode`, `last_section_id`, `read_progress_pct`).<br>• `user_focus_progress` (`focus_key = buildFocusKey(esp, tema, foco)`): fonte única de verdade do **checklist do Cronograma**.<br>• Ao marcar o material como visto em `/materiais`, o aluno tem controle explícito (toggle/botão "Confirmar também no Cronograma" + preferência opcional de auto-sincronização) que chama `upsertFocusProgress(..., isStudied)` e, se houver tarefa `theory` pendente no dia em `user_schedule_items`, oferece/marca sua conclusão.<br>• Sincronização instantânea entre abas via `BroadcastChannel('bancoresidencia_focus_progress')`. |
| **R3** | **Alunos com Checklist Personalizado (`custom`) no Cronograma** | `user_checklist_preferences.checklist_mode` pode ser `'custom'` em vez de `'official'`. | Ao clicar em "Confirmar no Cronograma", se o aluno estiver no modo `official`, atualiza `user_focus_progress` diretamente; se estiver no modo `custom`, atualiza `user_focus_progress` (preservando o progresso oficial) e informa de forma clara se o foco também existe no checklist personalizado ou permite confirmar sem erro silencioso. |
| **R4** | **Desalinhamento de Caneta e Marcações entre `Resumo` e `Livro`** | `Resumo` e `Livro` têm textos e alturas completamente diferentes no mesmo foco. | Escopar **estritamente por versão**:<br>• Caneta: `document_id = "material:{materialId}:{mode}:sec:{sectionId}"` (`mode ∈ {'summary', 'book'}`).<br>• Highlights: nova coluna `material_mode` (`'summary' | 'book'`) em `user_study_highlights`.<br>• Painel "Anotações" no Sumário exibe os destaques da versão ativa + filtro rápido para ver anotações da outra versão sem perdê-las. |
| **R5** | **Limite de 800 traços e lag de SVG da Caneta em capítulos longos** | `POST /api/student/ink` limita 800 traços por `document_id`; 1 `<svg>` gigante re-renderiza tudo. | **Particionamento por Seção (`H2`):** montar um `<StudyInkLayer>` leve por seção de conteúdo (`material:{id}:{mode}:sec:{sectionSlug}`), com `data-ink-block` em cada parágrafo, lista, tabela e callout. Cada seção fica isolada com até 800 traços, zero drift entre seções e renderização O(traços da seção). |
| **R6** | **Colisão de 2 Marca-Textos + Caneta interceptando seleção de texto** | `StudyHighlighterBar` (texto DOM) e `StudyInkLayer` (desenho livre) competem pelo mesmo ponteiro e rótulo. | **Papéis inequívocos na UI:**<br>• **Barra Esquerda (Caneta / Escrita Livre):** `Navegar` (padrão), `Caneta`, `Realce Livre` (desenho com `mix-blend-multiply` / `mix-blend-screen` para não sumir atrás de cards), `Borracha`, `Reta`, `Laço`, `Desfazer/Refazer`, `Limpar`.<br>• **Seleção de Texto (sempre ativa no modo `Navegar`):** selecionar qualquer trecho abre automaticamente o menu contextual flutuante (`Grifar em 6 cores`, `Sublinhar`, `Tachar`, `Adicionar Comentário`, `Criar Flashcard`). Remove-se a barra superior redundante `StudyHighlighterBar` que poluía o topo! |
| **R7** | **Conflito de Posição da Caneta entre `/questoes` e `/materiais`** | `studyInkStore` usa uma única chave global de `dockPosition` em `localStorage`. | Parametrizar `StudyInkLayer` com `defaultDockPosition?: 'left' | 'right' | 'top'` e `dockStorageScope?: 'questions' | 'materials'`, garantindo dock à **esquerda** em `/materiais` sem alterar a preferência do aluno em `/questoes`. Contextualizar labels (`"deste material"` em vez de `"desta questão"`) e remover emoji `🎨`. |
| **R8** | **Conflito de Múltiplos `<StudyInkLayer>` com Questões/Flashcards Inline** | `QuestionCard` e `FlashcardStudySession` montam seu próprio `<StudyInkLayer>`. | Os blocos compactos inline (`InlineMaterialQuestionBlock` e `InlineMaterialFlashcardBlock`) ficam **fora** dos containers de seção com `StudyInkLayer` (intercalados entre seções) e **não** montam sua própria camada de tinta redundante por padrão — evitando sobreposição de portais, interceptação de cliques e perda de `portalHostId`. |
| **R9** | **Colisão de Elementos Fixos no Mobile (`360px`–`768px`)** | 8 overlays `fixed` competindo no canto inferior direito acima da bottom nav. | Em `< 1024px`, eliminar múltiplos FABs soltos: unificar em uma **barra superior compacta do leitor** com botões explícitos para `Resumo / Livro`, `Caneta` (toggle de barra retrátil à esquerda/topo) e `Sumário` (abre `<Drawer>` lateral direito). Zero sobreposição com texto ou bottom bar! |
| **R10** | **Exposição de Gabarito/Comentário em Questões Inline** | Carregar questões sem respeitar `SAFE_QUESTION_COLUMNS` viola a regra de segurança do banco. | Questões inline usam exclusivamente `POST /api/questions` (sem gabarito/comentário) e submetem via `POST /api/questions/solve` + `StudentDataContext.recordAnswer()` (atualizando estatísticas globais, cota Free/Pro e Caderno de Erros automaticamente). |
| **R11** | **Tempestade de Rede e Payload Gigante (`select=*`)** | `FlashcardsView` dispara múltiplas sincronizações em paralelo e baixa `markdown_content` de todos os materiais no catálogo. | Desacoplar 100% `/materiais` de `FlashcardsView`. Criar endpoint/service dedicado `GET /api/materials/catalog` (retorna apenas árvore leve: especialidade → tema → foco → metadados: `slug`, `focus_key`, `has_summary`, `has_book`, `question_count`, `flashcard_count`, `updated_at`) e `GET /api/materials/[slug]` (retorna o conteúdo completo sob demanda, com cache controlado). |
| **R12** | **Violação do Design Gate (`npm run check:design`)** | `hierarquiaCompletaFiltros.json` (884 KB) e `studyMaterialsData.ts` (436 KB) > 50 KB; classes `slate-*`/`gray-*`/`blue-*`/`rounded-3xl`/emojis quebram o gate. | Toda carga de taxonomia/catálogo vem de Server Component ou API (`/api/materials/catalog`), nunca importada estaticamente em `'use client'`. Usar exclusivamente tokens v2.0 (`zinc-*`, `var(--primary-color)`), raios até `rounded-2xl`, `lucide-react` sóbrio e primitivos de `src/components/ui/`. |
| **R13** | **Focos sem Material Produzido na Navegação "Próximo Foco"** | Nem todos os 786 focos terão `Resumo` e `Livro` no Dia 1. | Nunca exibir 404 nem textos placeholder falsos. Ao abrir um foco ainda sem texto publicado, exibir tela limpa `Material em preparação` com: checklist do foco + Cronograma, botão `Resolver Questões deste Foco`, botão `Praticar Flashcards` (se houver) e navegação `Foco Anterior` / `Próximo Foco`. No catálogo, badge sutil distingue `Disponível` vs `Em breve` (ou filtro rápido "Mostrar apenas disponíveis"). |
| **R14** | **Divergência de Taxonomia entre Módulos** | `mockQuestions.ts` vs `hierarquiaCompletaFiltros.json` vs `'Ginecologia e Obstetrícia'` unificado. | Eleger `hierarquiaCompletaFiltros.json` (Taxonomia Canônica v3: 6 especialidades, 95 temas, 786 focos) como **SSOT único** de `/materiais`, normalizando os 11 materiais legados (separando `Ginecologia` e `Obstetrícia` e gravando `focus_key` canônico). |

---

## 3. Arquitetura Alvo

### 3.1 Mapa de Rotas e Fluxo de Navegação

```mermaid
flowchart LR
    OldRoot["/resumos e /resumos/*"] -- "Redirect 308 (next.config.ts)" --> NewRoot["/materiais"]
    NewRoot --> Catalog["Catálogo Hierárquico\n6 Especialidades → 95 Temas → 786 Focos\n(Busca + Filtro + Checklist + Sync Cronograma)"]
    Catalog --> Reader["/materiais/[slug]\nLeitor Completo do Foco"]
    Reader --> ModeSwitch["Alternador: Resumo | Livro"]
    Reader --> LeftDock["Esquerda: Dock da Caneta\n(Salvo na conta por seção/versão)"]
    Reader --> CenterFlow["Centro: Conteúdo + Destaques/Notas\n+ Questões Inline + Flashcards Inline\n+ Rodapé (Questões, Flashcards, Próximo Foco)"]
    Reader --> RightTOC["Direita: Sumário Retrátil\n(H2/H3 + Scroll Spy + Minhas Notas)"]
    Reader <--> PrevNext["Ordem Sequencial\nFoco Anterior ↔ Próximo Foco"]
```

### 3.2 Layout Visual & Responsividade

#### A. Página Inicial `/materiais` (Catálogo Limpo)
1. **Cabeçalho enxuto (`PageHeader`):**
   - `<h1>`: **Materiais** (sem badge redundante `DIRETRIZES & CONDUTAS`, sem os 4 KPI cards removidos).
   - Ação sutil à direita (apenas quando existir histórico real): pílula compacta `Continuar: [Nome do último foco]` + toggle de visualização/filtro (`Todos` | `Concluídos` | `Pendentes` | `Com material`).
2. **Barra de busca limpa (`Input` com `text-base sm:text-sm`):**
   - Busca instantânea por especialidade, tema ou foco (filtrando a árvore e destacando resultados sem recarregar a página).
3. **Cards das 6 Especialidades Canônicas (empilháveis ou grade limpa `grid-cols-1` com expansão fluida):**
   - `Clínica Médica`, `Cirurgia Geral`, `Pediatria`, `Ginecologia`, `Obstetrícia`, `Medicina Preventiva e Social`.
   - Cada card exibe: ícone clínico canônico, nome da especialidade, barra discreta de progresso do checklist do aluno (`X/Y vistos` com `tabular-nums`) e chevron de expansão.
4. **Expansão Nível 2 — Cards de Temas:**
   - Ao clicar na especialidade, expande uma grade responsiva de cards de **Temas** (`grid-cols-1 md:grid-cols-2 gap-3`), cada um mostrando nome do tema, progresso de focos vistos (`X/Y`) e expansão suave.
5. **Expansão Nível 3 — Lista/Cards de Focos (1 Foco = 1 Material):**
   - Ao clicar no Tema, expande todos os **Focos** ordenados na sequência canônica, com:
     - **Checkbox do Material** (marcar como visto/não visto) + ícone/botão de **Sincronização com Cronograma** (mostrando claramente se já está confirmado no Cronograma, com 1 clique para confirmar ou gerenciar).
     - **Título do Foco** (zero parágrafos boilerplate repetidos!).
     - **Indicadores minimalistas**: disponibilidade (`Resumo` / `Livro` ou `Em breve`), contagem real de flashcards (concordância correta `1 flashcard` / `12 flashcards`) e ação direta `Abrir` → navega para `/materiais/[slug]`.

#### B. Página do Leitor `/materiais/[slug]` (Workspace de 3 Colunas Adaptativo)
- **Desktop (`>= 1280px`):**
  1. **Barra Superior Compacta (Sticky):**
     - Esquerda: `Voltar` (`/materiais`) + Breadcrumb limpo (`Especialidade / Tema`).
     - Centro: **Seletor Segmentado `Resumo` | `Livro`** (primitivo `Tabs`/segmented control).
     - Direita: **Botão `+ Flashcard`** (abre `AddFlashcardDrawer` pré-vinculado ao foco), **Checklist do Material + Confirmar no Cronograma** (popover/chip de estado), e **Botão `Sumário`** (oculta/exibe painel direito).
  2. **Dock Esquerdo — Caneta Médica (`StudyInkToolbar`):**
     - Ancorado à esquerda da área de leitura (retrátil para aba fina na borda esquerda, sem jamais sobrepor o texto em desktop).
     - Ferramentas: `Navegar`, `Caneta`, `Realce Livre`, `Borracha`, `Reta`, `Laço`, `Desfazer`, `Refazer`, `Limpar`.
     - Indicador sutil de salvamento na nuvem (`Salvo na sua conta`).
  3. **Coluna Central — Área de Leitura Confortável:**
     - Largura ótima de leitura (`max-w-[740px] mx-auto`), tipografia confortável (`15px–16px`, `line-height: 1.78`, `space-y-4` entre parágrafos, margens generosas em títulos `H2`/`H3`, listas, callouts e tabelas com `overflow-x-auto`).
     - Cabeçalho do material: `<h1>` do Foco, metadados reais (diretriz/ano quando existirem), controles discretos `← Foco Anterior` / `Próximo Foco →`.
     - Corpo modularizado por **Seções (`H2`)**, cada uma encapsulada em seu próprio container com `<StudyInkLayer>` isolado e `data-ink-block` em cada bloco de texto.
     - **Blocos Compactos Intercalados (fora do `<StudyInkLayer>`):**
       - `<InlineMaterialQuestionBlock />`: questões vinculadas ao tópico/subfoco recém-discutido.
       - `<InlineMaterialFlashcardBlock />`: flashcards FSRS específicos daquele tópico.
     - **Rodapé de Conclusão & Próximos Passos:**
       - Card compacto de Checklist: `[x] Material teórico visto` + botão/switch `"Confirmar também no checklist do Cronograma"` (com status sincronizado em tempo real).
       - Barra de 3 CTAs principais solicitados: **`Resolver Questões`** (`/questoes?especialidade=...&tema=...&foco=...`), **`Flashcards`** (abre prática dos flashcards do foco) e **`Próximo Foco`** (com link secundário `Foco Anterior`).
  4. **Painel Direito Retrátil — Sumário & Anotações (`280px`–`300px`):**
     - Retrátil com animação suave (ao ocultar, a coluna central ganha espaço e centraliza perfeitamente).
     - 2 abas limpas no topo do painel: **`Sumário`** (árvore `H2` + `H3` indentados com Scroll Spy ativo na cor `--primary-color` e barra de progresso de leitura) e **`Notas`** (lista de marcações e comentários do aluno naquele material, clicáveis para rolar até o trecho grifado e editar/criar flashcard).
- **Tablet (`768px`–`1279px`) e Mobile (`360px`–`767px`):**
  - Sumário direito vira um `<Drawer>` lateral direito acionado pelo botão `Sumário` na barra superior do leitor (zero FAB flutuante colidindo com a bottom bar!).
  - Caneta vira um toggle na barra superior do leitor que expande uma barra compacta recolhível no topo ou borda esquerda sem cortar botões nem colidir com a navegação inferior (`safe-area-inset-bottom`).
  - Seletor `Resumo | Livro` ocupa largura fluida limpa sem overflow (`scrollWidth <= clientWidth` garantido em `360px`, `390px`, `768px`, `1440px`).

---

## 4. Arquitetura de Dados e Banco (Supabase + Migrações)

Todas as mudanças de schema serão entregues via novas migrações em `supabase/migrations/` (sem editar migrações antigas e mantendo RLS estrito em 100% das tabelas).

### 4.1 Evolução de `public.study_materials`
Nova migração `YYYYMMDDHHMMSS_evolve_study_materials_for_materiais.sql`:
- Novas colunas em `public.study_materials`:
  - `slug TEXT UNIQUE` (ex.: `cirurgia-geral-procedimentos-endoscopicos-eda-hda` — determinístico a partir de `focus_key`).
  - `focus_key TEXT` (idêntico a `buildFocusKey(specialty, theme, focus)` — índice `idx_study_materials_focus_key`).
  - `order_index INT` (ordem canônica sequencial na taxonomia para "Foco Anterior" / "Próximo Foco").
  - `summary_markdown TEXT` (versão **Resumo**; retrocompatível com `markdown_content` existente via fallback/migração de dados).
  - `book_markdown TEXT` (versão **Livro** completo; `NULL` enquanto ainda não produzido).
  - `inline_blocks JSONB DEFAULT '[]'::jsonb` (metadados opcionais de blocos inline declarados por seção: `section_id`, `type: 'questions' | 'flashcards'`, `question_ids`, `subfocus`, `flashcard_ids`).
  - `recurrence_stats JSONB` (corrige o campo que o código já tentava ler e não existia na tabela!).
  - `linked_question_ids TEXT[] DEFAULT '{}'` (curadoria explícita de questões prioritárias do foco).
- RLS inalterado: leitura pública apenas para `status = 'published'`; escrita restrita a `service_role` e perfis `admin`/`curador`.

### 4.2 Evolução de `public.user_study_progress` (Checklist de Materiais)
- Adicionar colunas:
  - `material_completed BOOLEAN NOT NULL DEFAULT false` (marcado **explicitamente** pelo aluno; substitui o uso indevido de `is_completed` ao abrir).
  - `material_completed_at TIMESTAMPTZ`
  - `last_mode TEXT NOT NULL DEFAULT 'summary' CHECK (last_mode IN ('summary', 'book'))`
  - `last_section_id TEXT`
  - `read_progress_pct INT DEFAULT 0 CHECK (read_progress_pct >= 0 AND read_progress_pct <= 100)`
  - `focus_key TEXT` (permite marcar checklist de um foco mesmo antes do material ter texto publicado, mantendo `material_id` compatível como `focus_key` quando não houver registro em `study_materials`!).
- **Regra de Integridade:** `user_study_progress` representa *leitura do material*; `user_focus_progress` representa *checklist do Cronograma*. A sincronização entre ambos é controlada pelo aluno via ação explícita ou preferência salva em `profiles.preferences.materialsSyncWithSchedule` (boolean).

### 4.3 Evolução de `public.user_study_highlights` (Marcações + Comentários por Versão)
- Adicionar colunas:
  - `material_mode TEXT NOT NULL DEFAULT 'summary' CHECK (material_mode IN ('summary', 'book'))`
  - `section_id TEXT` (âncora de seção para rolagem precisa a partir da aba `Notas` no sumário).
  - `updated_at TIMESTAMPTZ DEFAULT now()`
- Índice composto `(user_id, material_id, material_mode)` + RLS estrito `auth.uid() = user_id`.

### 4.4 Persistência da Caneta (`public.student_question_ink`)
- Já existe com `PK (user_id, document_id, attempt_number)` e RLS `auth.uid() = user_id`.
- **Nenhuma tabela nova obrigatória para traços!** Apenas adotar convenção de `document_id` particionado:
  - `material:{materialId}:{mode}:sec:{sectionId}` (ex.: `material:mat-eda-01:summary:sec:forrest-sakita`).
- Em `src/app/api/student/ink/route.ts`:
  - Validar `document_id` com regex segura (aceitando `question:*`, `material:*`).
  - Adicionar suporte opcional a **busca em lote por prefixo** (`GET /api/student/ink?prefix=material:{materialId}:{mode}:`) para hidratar todas as seções de um material em **1 única requisição HTTP** em vez de N requisições (evitando N+1!).

---

## 5. Arquitetura Modular de Componentes (Regra ~350 linhas/arquivo)

Desacoplamento total de `FlashcardsView.tsx` e quebra do monolito `StudyMaterialReader.tsx` em módulos limpos:

```text
src/
├── app/
│   ├── (platform)/materiais/
│   │   ├── page.tsx                         # Server Component: carrega árvore canônica + status inicial
│   │   ├── loading.tsx                      # Skeleton dedicado de Materiais (sem KPI cards)
│   │   └── [slug]/
│   │       ├── page.tsx                     # Server Component: resolve foco/material + vizinhos prev/next
│   │       └── loading.tsx                  # Skeleton do leitor de 3 colunas
│   └── api/materials/
│       ├── catalog/route.ts                 # GET catálogo leve (metadados + contagens, sem markdown)
│       └── [slug]/route.ts                  # GET conteúdo completo (Resumo + Livro) + blocos inline
├── components/materials/
│   ├── MaterialsCatalogView.tsx             # Busca, filtros e lista das 6 especialidades
│   ├── SpecialtyAccordionCard.tsx           # Card da especialidade com barra de progresso
│   ├── ThemeAccordionCard.tsx               # Grade de cards de temas + expansão de focos
│   ├── FocusMaterialRow.tsx                 # Linha/card do foco: checklist + sync cronograma + abrir
│   ├── MaterialChecklistControl.tsx         # Controle reutilizável (Material visto + Confirmar no Cronograma)
│   ├── MaterialReaderShell.tsx              # Orquestrador 3 colunas (topbar + caneta esq + centro + sumário dir)
│   ├── MaterialTopBar.tsx                   # Voltar, breadcrumb, switch Resumo/Livro, +Flashcard, Checklist, Sumário
│   ├── MaterialModeSwitch.tsx               # Alternador acessível Resumo | Livro
│   ├── MaterialSectionRenderer.tsx          # Renderiza 1 seção H2 com <StudyInkLayer> isolado + data-ink-block
│   ├── MaterialMarkdownBlocks.tsx           # Parser Markdown/Math UTF-8 puro (sem mojibake, XSS-safe)
│   ├── MaterialTocSidebar.tsx               # Painel direito retrátil (abas Sumário H2/H3 + Minhas Notas)
│   ├── MaterialFooterActions.tsx            # Card Checklist+Cronograma + CTAs (Questões, Flashcards, Próximo Foco)
│   ├── MaterialEmptyState.tsx               # Estado elegante para foco ainda sem texto produzido
│   ├── InlineMaterialQuestionBlock.tsx      # Modelo compacto de resolução de questões inline (reusa APIs oficiais)
│   └── InlineMaterialFlashcardBlock.tsx     # Modelo compacto de revisão FSRS inline + link para sessão completa
├── hooks/
│   ├── useMaterialChecklistSync.ts          # Estado unificado Material ↔ Cronograma + BroadcastChannel
│   ├── useMaterialHighlights.ts             # Seleção DOM, grifos, comentários por versão (summary/book)
│   └── useMaterialTocSpy.ts                 # Extração H2/H3 + IntersectionObserver Scroll Spy
└── services/
    ├── materialsCatalogService.ts           # Construção canônica da árvore v3 + ordenação prev/next (server-only data)
    └── materialsProgressService.ts          # CRUD user_study_progress + integração studyScheduleService
```

---

## 6. Especificação dos Modelos Compactos Inline (Questões & Flashcards)

### 6.1 Bloco Compacto de Questões Inline (`InlineMaterialQuestionBlock`)
- **Acionamento no Markdown/JSON do material:** bloco declarativo ````inline-questions` (com `{ title, subfocus, questionIds?, limit?: 2 }` — permitindo ao motor de produção inserir 1 a 3 questões logo após qualquer tópico/subfoco) **ou** via `inline_blocks` no banco.
- **Comportamento & Segurança:**
  - Busca questões via `POST /api/questions` (`SAFE_QUESTION_COLUMNS` — nunca expõe gabarito antes da resposta).
  - Layout compacto integrado ao ritmo da leitura: cabeçalho discreto (`Pratique este tópico • 1 de 2` + banca/ano), enunciado legível, alternativas clicáveis com opção de eliminação (riscar distrator), botão `Responder`.
  - Ao responder: chama `POST /api/questions/solve` e dispara `useStudentData().recordAnswer(...)` → atualiza estatísticas reais do aluno, cota diária (Free/Pro) e Caderno de Erros automaticamente.
  - Exibe gabarito, justificativa concisa/expansível (`Ver comentário completo`) e atalho `Próxima questão do tópico` ou `Criar flashcard desta questão`.
  - **Isolamento:** montado fora do `<StudyInkLayer>` da seção para evitar conflito de ponteiro/portal.

### 6.2 Bloco Compacto de Flashcards Inline (`InlineMaterialFlashcardBlock`)
- **Acionamento no Markdown/JSON do material:** bloco declarativo ````inline-flashcards` (com `{ title, subfocus, flashcardIds?, limit?: 5 }`) ou filtrado dinamicamente pelos flashcards oficiais/pessoais daquele foco/subfoco.
- **Comportamento & Integração FSRS:**
  - Cartão compacto integrado à leitura (Frente → clique/Espaço para revelar Verso → 4 botões FSRS reais `Errei / Difícil / Bom / Fácil` com intervalos calculados via `previewRatingOptions`).
  - Ao avaliar, persiste via `flashcardsService.reviewCard()` em `user_flashcard_progress` e `user_flashcard_reviews` — mantendo a agenda FSRS global 100% consistente com `/flashcards`.
  - Controles no cabeçalho do bloco: progresso (`1/4`), botão `Criar novo card deste tópico` (abre `AddFlashcardDrawer` já preenchido com especialidade/tema/foco/subfoco) e botão `Abrir em tela cheia` (`FlashcardStudySession`).

---

## 7. Roteiro de Implementação em Etapas Detalhadas

### Etapa 0 — Higienização Prévia, Contratos e Migrações de Banco
**Objetivo:** Blindar a fundação de dados, corrigir divergências de taxonomia e preparar as migrações antes de alterar UI.
1. Criar migração SQL evoluindo `study_materials` (`slug`, `focus_key`, `order_index`, `summary_markdown`, `book_markdown`, `inline_blocks`, `recurrence_stats`, `linked_question_ids`), `user_study_progress` (`material_completed`, `material_completed_at`, `last_mode`, `last_section_id`, `read_progress_pct`, `focus_key`) e `user_study_highlights` (`material_mode`, `section_id`, `updated_at`), preservando RLS.
2. Padronizar os 11 materiais existentes (migrar `Ginecologia e Obstetrícia` → `Ginecologia` ou `Obstetrícia` conforme Taxonomia v3; popular `slug`, `focus_key` e `summary_markdown`).
3. Corrigir `'Cirurgia'` → `'Cirurgia Geral'` em `src/services/taxonomySearchService.ts`.
4. Atualizar `src/app/api/student/ink/route.ts` para suportar consulta por prefixo (`GET ?prefix=material:{id}:{mode}:`) em 1 chamada HTTP com autenticação obrigatória (`supabase.auth.getUser()`).
5. Atualizar tipos gerados (`npm run db:types`) e criar `src/services/materialsCatalogService.ts` (server-side) gerando a árvore oficial de 6 especialidades → 95 temas → 786 focos + índices sequenciais `prevSlug`/`nextSlug`.
- **Critério de Aceite:** Migração válida, `npm run db:types` limpo, APIs `/api/materials/catalog` e `/api/materials/[slug]` retornando JSON enxuto e validado.

### Etapa 1 — Migração de Rota `/resumos` → `/materiais` e Redirecionamentos
**Objetivo:** Estabelecer `/materiais` como rota canônica sem quebrar nenhum link, guarda de acesso ou feature flag.
1. Adicionar redirects 308 em `next.config.ts`: `/resumos` → `/materiais` e `/resumos/:path*` → `/materiais/:path*`.
2. Atualizar `src/proxy.ts` (`PROTECTED_PLATFORM_ROUTES` incluindo `'/materiais'`).
3. Atualizar `src/types/tabAvailability.ts` e `src/context/TabAvailabilityContext.tsx`: label `"Materiais"`, path `"/materiais"`, retrocompatibilidade para a chave legada `'resumos'` em `platform_settings` e `localStorage`.
4. Atualizar links e rótulos em: `Sidebar.tsx`, `AppShell.tsx`, `GlobalSearchBar.tsx`, `cronograma/page.tsx`, `CadernoDeErros.tsx`, `StudentHomeDashboard.tsx`, `dashboard/page.tsx`, `app/page.tsx` e `StudyMaterialReader.tsx` (`quizBasePath = '/questoes'`).
5. Criar esqueleto de `src/app/(platform)/materiais/page.tsx`, `loading.tsx` e `[slug]/page.tsx`.
- **Critério de Aceite:** Acessar `/resumos` redireciona 308 para `/materiais`; todos os menus e links cruzados (Cronograma, Caderno de Erros, Dashboard, Busca Global) apontam para `/materiais`; `TabFeatureGuard` continua funcionando sem perder o estado salvo no banco.

### Etapa 2 — Novo Catálogo `/materiais` (Design Limpo + Hierarquia Fluida + Checklist)
**Objetivo:** Entregar a nova página inicial `/materiais` sem poluição visual e 100% aderente ao Design System v2.0.
1. Implementar `MaterialsCatalogView`, `SpecialtyAccordionCard`, `ThemeAccordionCard`, `FocusMaterialRow` e `MaterialChecklistControl`.
2. Remover completamente os 4 KPI cards (`Resumos Clínicos`, `Temas Oficiais`, `Evidências Oficiais 100%`, `Tempo Médio`), o badge `DIRETRIZES & CONDUTAS` e os textos boilerplate repetidos nos focos.
3. Implementar expansão fluida: **6 Especialidades → Cards de Temas → Cards/Linhas de Focos** (com busca instantânea, filtros `Todos / Concluídos / Pendentes / Disponíveis` e pílula compacta `Continuar leitura` apenas se houver histórico).
4. Integrar `useMaterialChecklistSync`:
   - Marcar/desmarcar o checklist teórico do material (`user_study_progress.material_completed`).
   - Controle explícito **"Confirmar também no Cronograma"** (`user_focus_progress.is_studied` via `upsertFocusProgress` + conclusão opcional da tarefa `theory` agendada + `BroadcastChannel`), tratando tanto modo `official` quanto `custom`.
5. Garantir eliminação total da tempestade de requisições (apenas 1 fetch de catálogo + 1 fetch de progresso) e zero imports > 50 KB em `'use client'`.
- **Critério de Aceite:** Zero textos boilerplate, zero erros de concordância, sincronização bidirecional testada entre `/materiais` e `/cronograma`, `npm run check:design` passa com 0 violações.

### Etapa 3 — Leitor `/materiais/[slug]`: Versões `Resumo`/`Livro`, Tipografia, Sumário Direito e Navegação Sequencial
**Objetivo:** Construir o novo leitor modular, confortável de ler e totalmente responsivo.
1. Implementar `MaterialReaderShell`, `MaterialTopBar`, `MaterialModeSwitch` (`Resumo` | `Livro`), `MaterialMarkdownBlocks` (UTF-8 limpo — zero mojibake — preservando compatibilidade com todos os blocos do motor de produção: `exam-stats`, `clinical-scheme`, `diff-diagnosis`, `clinical-score`, callouts, tabelas, imagens com legenda estruturada e carrossel de pontos-chave).
2. Implementar `MaterialTocSidebar` (painel direito retrátil no desktop com estado persistido + `<Drawer>` no mobile/tablet):
   - Lista hierárquica de tópicos `H2` e subtópicos `H3` com Scroll Spy (`useMaterialTocSpy`) e scroll suave com offset do header sticky.
   - Aba `Notas` preparada para listar marcações e comentários.
3. Implementar `MaterialFooterActions` (Checklist + Confirmar no Cronograma + botões `Resolver Questões`, `Flashcards`, `Próximo Foco` e `Foco Anterior`) e `MaterialEmptyState` para focos ainda em produção.
4. Garantir tipografia de leitura (`15px–16px`, `line-height: 1.78`, `max-w-[740px]`, 1 `<h1>` por rota).
- **Critério de Aceite:** URL reflete o foco (`/materiais/[slug]`), alternância `Resumo`/`Livro` fluida, sumário abre/fecha sem quebra de layout, zero mojibake, navegação `Foco Anterior` / `Próximo Foco` funcional em sequência canônica.

### Etapa 4 — Caneta Médica à Esquerda + Persistência em Nuvem por Seção e Versão
**Objetivo:** Reaproveitar o motor `StudyInk` das questões com estabilidade de produção para textos longos.
1. Evoluir `StudyInkStore`, `StudyInkToolbar` e `StudyInkLayer`:
   - Suporte a `defaultDockPosition="left"` e `dockStorageScope="materials"` (não altera posição em `/questoes`).
   - Remover copy hardcoded `"desta questão"` (parametrizar para `"deste material"`) e remover emoji `🎨` (substituir por ícone `lucide-react`).
   - Corrigir visibilidade do `Realce Livre` sobre cards/callouts opacos (`mix-blend-multiply` no claro / `mix-blend-screen` no escuro).
2. Integrar em `MaterialSectionRenderer` com **1 `<StudyInkLayer>` por seção `H2`** (`material:{materialId}:{mode}:sec:{sectionId}`) e `data-ink-block` em todos os blocos semânticos (parágrafos, listas, tabelas, callouts).
3. Hidratar todas as seções em 1 única chamada (`GET /api/student/ink?prefix=...`) vinculada à conta autenticada do aluno (com fallback offline IndexedDB + sync em nuvem).
4. Adaptar comportamento mobile: controle da caneta acionado pela barra superior do leitor, sem FAB duplicado colidindo com a bottom bar.
- **Critério de Aceite:** Escrever em seções diferentes do Resumo e do Livro persiste após recarregar a página e em outro dispositivo logado na mesma conta; zero drift vertical ao redimensionar; sem erro 413 mesmo em capítulos extensos.

### Etapa 5 — Marcações de Texto, Comentários Destacados e Criação de Flashcards na Leitura
**Objetivo:** Tornar o estudo ativo (grifar, comentar e transformar em flashcard) instantâneo e sem conflito com a caneta.
1. Remover a antiga barra superior redundante `StudyHighlighterBar` e consolidar o fluxo no `StudySelectionFloatingMenu` + `HighlightDetailPopover` (ativo automaticamente no modo `Navegar` da caneta).
2. Refinar `studyAnnotationsService.ts` e `useMaterialHighlights.ts` para escopar grifos por `(material_id, material_mode, section_id)` em `public.user_study_highlights`.
3. Destacar visualmente grifos que possuem comentário (indicador sutil inline + visualização completa no `HighlightDetailPopover` e na aba `Notas` do painel direito do Sumário, com clique para saltar ao trecho e editar/excluir).
4. Conectar **Criação de Flashcards durante a leitura** em 3 pontos integrados ao `AddFlashcardDrawer`:
   - Seleção de texto → `Criar Flashcard` (pré-preenche frente/verso/contexto + especialidade/tema/foco/subfoco).
   - A partir de um grifo/comentário existente (`HighlightDetailPopover` / aba `Notas`).
   - Botão `+ Flashcard` sempre acessível na barra superior do leitor.
- **Critério de Aceite:** Selecionar texto permite grifar, comentar e criar flashcard em 1–2 cliques; anotações de `Resumo` e `Livro` não se misturam nem quebram; flashcards criados aparecem imediatamente em `/flashcards` e na contagem do foco.

### Etapa 6 — Blocos Compactos Inline de Questões e Flashcards
**Objetivo:** Preparar a infraestrutura visual e funcional pronta para o motor de produção injetar questões e flashcards ao longo dos tópicos/subfocos.
1. Implementar `InlineMaterialQuestionBlock.tsx`:
   - Interceptação do bloco declarativo ````inline-questions` (e leitura de `inline_blocks`).
   - Consumo seguro via `POST /api/questions` + `POST /api/questions/solve` + `StudentDataContext.recordAnswer`.
   - Layout compacto, responsivo, com eliminação de alternativas, gabarito imediato, comentário expansível e atalho para criar flashcard.
2. Implementar `InlineMaterialFlashcardBlock.tsx`:
   - Interceptação do bloco declarativo ````inline-flashcards` (e busca por foco/subfoco).
   - Revisão inline FSRS real (`previewRatingOptions` + `reviewCard`) sincronizada com `user_flashcard_progress` e botão `Abrir sessão completa`.
3. Garantir montagem **fora** dos containers de `<StudyInkLayer>` para evitar conflito de eventos/portais.
4. Criar fixture/exemplo de validação em 1 material piloto (apenas para testar visualmente a renderização dos blocos compactos em dev, sem produzir conteúdo editorial em massa).
- **Critério de Aceite:** Responder questão inline registra resposta no banco, respeita cota, atualiza métricas globais e Caderno de Erros; revisar flashcard inline agenda corretamente no FSRS; zero conflito com caneta ou scroll.

### Etapa 7 — Limpeza de Legado, Auditoria Chrome DevTools e Portão Final (Definition of Done)
**Objetivo:** Remover dívida técnica, auditar visualmente todos os breakpoints e validar os gates obrigatórios.
1. Remover o branch `mode === 'resumos'` obsoleto de `src/components/FlashcardsView.tsx` (reduzindo complexidade e eliminando as requisições duplicadas remanescentes) e aposentar `StudyMaterialReader.tsx` monolítico após migrar `CadernoDeErros.tsx` para abrir `/materiais/[slug]` ou `MaterialReaderShell`.
2. **Auditoria obrigatória via Chrome DevTools** nos 4 viewports (`360×800`, `390×844`, `768×1024`, `1440×900`), modo Claro + Escuro + acentos dinâmicos:
   - Verificar `scrollWidth <= clientWidth` em catálogo e leitor.
   - Verificar zero erros de console, zero requisições duplicadas, zero `select=*` na listagem.
   - Verificar todos os fluxos: expandir 6 especialidades → temas → focos, checklist + sync Cronograma, switch `Resumo`/`Livro`, sumário abrir/fechar, caneta à esquerda + reload, destaque + comentário, criar flashcard, questão inline, flashcard inline, botões finais (`Resolver Questões`, `Flashcards`, `Próximo Foco`).
3. Executar o **Definition of Done** completo:
   ```powershell
   npm run check:design
   npm run lint
   npm run build
   npm test
   npm run test:security
   ```
4. Atualizar `docs/brain/10 - Estado Atual.md` com o registro da entrega concluída.

---

## 8. Decisões Confirmadas

1. **Renderização Matemática (KaTeX):** ✅ Aprovado — `katex` e `@types/katex` instalados na Etapa 0 para renderização oficial de fórmulas clínicas e `\begin{cases}` na Etapa 3.
2. **Comportamento do Checklist ↔ Cronograma:** ✅ Aprovado — controle explícito `"Confirmar no Cronograma"` em `/materiais`, mantendo `user_study_progress.material_completed` e `user_focus_progress.is_studied` sincronizáveis sob demanda (com opção de preferência automática).
3. **Produção de Conteúdo:** ✅ Confirmado — não será produzida nesta fase; todos os 786 focos da Taxonomia v3 ficam listados e navegáveis com checklist e acesso a questões/flashcards funcionais.

---

## 9. Status de Execução

- ✅ **Etapa 0** — Migração SQL (`20261203013000_evolve_study_materials_for_materiais.sql`), KaTeX, prefixo na API de tinta, Taxonomia v3 e APIs `/api/materials/*`.
- ✅ **Etapa 1** — Redirects 308 `/resumos` → `/materiais`, `src/proxy.ts`, `TabAvailabilityContext` e atualização de todos os links internos.
- ✅ **Etapa 2** — Novo catálogo `/materiais` limpo (6 Especialidades → 95 Temas → 786 Focos), busca, filtros e checklist com confirmação no Cronograma.
- ✅ **Etapa 3** — Leitor `/materiais/[slug]` (`Resumo` | `Livro`), parser UTF-8 com KaTeX recursivo, widgets clínicos (`exam-stats`, `clinical-scheme`, `diff-diagnosis`, `clinical-score`), Sumário fixo à direita retrátil (`H2`/`H3` + `Notas`), `Foco Anterior` / `Próximo Foco` e rodapé (`Resolver Questões`, `Flashcards`, `Próximo Foco`).
- ✅ **Etapa 4** — Caneta Médica à esquerda com escopo independente por rota, particionada por seção e versão (`Resumo`/`Livro`), com pré-carregamento em lote (`GET /api/student/ink?prefix=...`).
- ✅ **Etapa 5** — Marcações de texto, comentários destacados escopados por versão, aba `Notas` no Sumário e criação de flashcards durante a leitura (`AddFlashcardDrawer`).
- ✅ **Etapa 6** — Modelos compactos inline de Questões (`InlineMaterialQuestionBlock`) e Flashcards FSRS (`InlineMaterialFlashcardBlock`), largura expandida (`1040px`–`1160px`) e scroll livre com Sumário fixo aberto.
- ✅ **Etapa 7** — Auditoria Chrome DevTools nos 4 viewports (`360px`, `390px`, `768px`, `1440px`) + Definition of Done.

---

## 10. Regra Universal de Questões Inline Proporcionais & Prioridade Temporal

Aplicada obrigatoriamente a **todos os materiais** produzidos na plataforma (`src/utils/materialQuestionCurator.ts` + `scripts/curate_material_inline_questions.ts`):

1. **Proporcionalidade à Incidência do Tópico (`H2`):**
   - Seções estruturais (*"O Que Mais Cai"*, *"Diretrizes Oficiais / Referências"*, *"Pontos-Chave"*): **0 questões**.
   - **Baixa Recorrência (`< 8%`):** **1 a 2 questões** (alvo 2).
   - **Média Recorrência (`8%–19,9%`):** **3 questões** (ex.: *Morbidade Febril Puerperal*).
   - **Alta / Crítica Recorrência (`≥ 20%`):** **5 questões** (ex.: *Endometrite Puerperal*, *Esquema Antibiótico Padrão-Ouro*).
   - **Atualização de Diretriz (*"O Que Mudou na Diretriz Recente"*):** **2 questões**.
   - **Zero enchimento:** se não houver questões suficientes acima do limiar mínimo de congruência, inserem-se apenas as congruentes disponíveis.
2. **Prioridade Temporal Estrita:**
   - **Tier 1:** questões com **`year >= 2020`**, ordenadas das **mais recentes para as mais antigas** (`2026 → 2020`).
   - **Tier 2 (Fallback):** questões com **`year < 2020`** (também da mais recente para a mais antiga) somente quando não houver questões suficientes em `>= 2020`.
3. **Congruência & Anti-Duplicação:**
   - Curadoria em 3 camadas (`especialidade`/`tema`/`foco`, exclusão de anuladas/sem gabarito, score de congruência por subfoco/enunciado/comentário e deduplicação global por material).
   - Persistência apenas de metadados e `questionIds` em `study_materials.inline_blocks` (preservando `SAFE_QUESTION_COLUMNS` e `/api/questions/solve`).

---

## 10. Regra Universal de Questões Inline Proporcionais & Prioridade Temporal (`>= 2020`)

Todos os materiais produzidos e publicados em `/materiais` seguem obrigatoriamente a distribuição sequencial de questões após cada tópico (`H2`) implementada em `src/utils/materialQuestionCurator.ts` e `scripts/curate_material_inline_questions.ts`:

1. **Quantidade proporcional à incidência do tópico (`focus_exam_analytics` / `donutSlices`):**
   - **Seções estruturais / meta** (*"O Que Mais Cai"*, *"Diretrizes Oficiais / Referências"*, *"Pontos-Chave"*): **0 questões**.
   - **Baixa recorrência (`< 8%`):** **2 questões**.
   - **Média recorrência (`8%` a `19,9%`):** **3 questões** (ex.: *Morbidade Febril Puerperal*).
   - **Alta / Crítica recorrência (`≥ 20%`):** **5 questões** (ex.: *Endometrite Puerperal*, *Esquema Antibiótico Padrão-Ouro*).
   - **Atualização de diretriz (*"O Que Mudou na Diretriz Recente"*):** **2 questões**.
   - **Zero enchimento:** se não houver questões suficientes acima do corte de congruência, publica-se apenas as congruentes existentes.
2. **Prioridade Temporal Estrita:**
   - **Tier 1:** questões de **`2020` em diante** (`year >= 2020`), ordenadas das mais recentes para as menos recentes (`2026 → 2020`).
   - **Tier 2 (Fallback):** questões anteriores a `2020` (também ordenadas da mais recente para a mais antiga), utilizadas **somente** quando Tier 1 não atingir a quantidade alvo do tópico.
3. **Congruência & Segurança:**
   - Classificação por afinidade entre o tópico `H2` (título, `H3`, termos em negrito e tabelas) e `subfoco`/`statement`/`commentary`, com **zero repetição de questões** dentro do mesmo material.
   - `study_materials.inline_blocks` armazena apenas referências (`questionIds`, `incidenceTier`, `incidencePct`, `targetCount`), preservando `SAFE_QUESTION_COLUMNS` e `/api/questions/solve`.
