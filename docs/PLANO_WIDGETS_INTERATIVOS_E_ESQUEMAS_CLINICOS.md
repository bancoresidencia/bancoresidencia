# Plano Separado: Arquitetura de Widgets Interativos, Calculadoras e Esquemas Clínicos

> **Versão:** 2.0 — Blindado por Auditoria EGM (5 Revisores: `egm-design`, `egm-codebase-details`, `egm-zoom-out`, `egm-inventive-catalyst`, `egm-implementation-readiness`)  
> **Escopo Estrito:** Todos os widgets interativos e visuais dos materiais de estudo (`/materiais/[slug]`) **exceto** Raio-X de Recorrência (`exam-stats`) e Questões Inline (`inline_blocks`).  
> **Alvos Cobertos:** Calculadoras & Escores (`clinical-score`), Diagnóstico Diferencial (`diff-diagnosis`), Esquemas Visuais (`clinical-scheme`), Carrossel de Pontos-Chave (`MaterialKeyPointsCarousel`), Renderização Inline (`MaterialInlineText`/KaTeX) e Governança/Quality Gate.

---

## 1. Diagnóstico Forense do Código Atual (Problemas e Fragilidades Reais)

Auditoria cruzada entre o plano anterior (`PLANO_MESTRE_RESUMOS_CLINICOS_CANONICOS.md`), as skills (`interactive-study-widgets`, `clinical-visual-schematics`), o código real (`src/components/materials/`, `src/components/study-material/`, `src/utils/`) e os dados reais (`src/data/studyMaterialsData.ts` e `data/produced_materials/`):

| # | Problema / Fragilidade Real | Evidência Exata no Repositório | Severidade |
| :-: | :--- | :--- | :-: |
| **F1** | **5 de 11 esquemas não existem e o pipeline atual JÁ gera blocos quebrados** | `UniversalClinicalVisualScheme.tsx` (600 linhas) só implementa 6 tipos (`bipolar`, `pipeline`, `step-up`, `scenarios`, `matrix-4q`, `timeline`); qualquer outro cai em `<pre>{JSON.stringify(rawData, null, 2)}</pre>` (L588–595). Pior: `scripts/produce_material_and_flashcards.ts:126` pede `"matrix"` e o artefato real `data/produced_materials/obstetricia--puerperio-e-lactacao--infeccao-puerperal.json` (L118, L144, L170) contém `"type": "matrix"` (vaza JSON cru), `"timeline"` com `steps: [{phase, description}]` (sem título), `"timeline"` com `rows: [{title, description}]` (card vazio), `"time": "Primeiras 24 horas"` (estoura `w-10 h-10`) e **5 esquemas no mesmo arquivo**. | **Crítica** |
| **F2** | **9 blocos legados em `studyMaterialsData.ts` JÁ vazam `<pre><code>` bruto em `/materiais/[slug]`** | `getMaterialDetailBySlug` (`materialsCatalogService.ts:313–357`) serve `mat-gin-mioma-01` (L397) e `mat-hpp-01` (L420) no leitor novo, onde `risk-factors`, `figo`, `topography-symptoms`, `diagnostic-pipeline`, `lasmar-score`, `treatment-algorithm`, `degenerations`, `hpp-four-ts` e `hpp-golden-hour` não têm interceptador e caem em `<pre><code>` (`MaterialMarkdownBlocks.tsx:396–403`). | **Crítica** |
| **F3** | **Calculadora `clinical-score` é estática e deixar matemática para LLM cria risco médico** | `MaterialClinicalScoreWidget` (`MaterialClinicalWidgets.tsx:120–208`) é uma tabela estática (ignora `subtitle` e `points`). A única calculadora clicável (`LasmarStepwCard.tsx`, 353 linhas) é hardcoded para 1 doença e só vive no legado `StudyMaterialReader.tsx`. Deixar o LLM gerar pesos/limiares inline quebra escores reais (CHA₂DS₂-VASc por sexo, Child-Pugh obrigatório, Wells `-2`, Duke Major/Minor, Light por razões) e permite alucinação silenciosa de conduta. | **Crítica** |
| **F4** | **Conflito estrutural entre widgets interativos, `StudyInkLayer` e `useMaterialHighlights`** | 1) `useMaterialHighlights.ts:44–87` varre `[data-ink-block]` e muta text nodes direto no DOM (`range.surroundContents`), causando **crash `NotFoundError: removeChild`** se aplicado sobre widgets com estado React. 2) Nenhum widget em `MaterialMarkdownBlocks.tsx:312–388` tem `data-no-ink` nem `data-no-highlight`. 3) `findInteractiveUnderPointer` (`StudyInkLayer.tsx:125`) só reconhece `button, a, input, textarea, select, [role="button"], [data-no-ink]` — ignora `[role="radio"]`, `[role="checkbox"]`, `[role="tab"]` e `<label>`; e seu `onClick` sintético quebra digitação em `<input type="number">` com caneta ativa. 4) `projectInk()` (`studyInk.ts:346–368`) distorce traços em blocos que mudam de altura. | **Crítica** |
| **F5** | **`JSON.parse` a cada render + re-render em cascata em todo scroll e clique do carrossel** | `MaterialMarkdownBlocks.tsx` (L360, L377, L384) chama `JSON.parse()` dentro do `.map()` em cada render (cria novas referências, invalidando `React.memo`). `MaterialReaderShell.tsx` (721 linhas) guarda `activeKeyPointIdx` (L543–579), `tocTopOffset` (L120), `useMaterialTocSpy` (L198) e `inkState` (L131) no shell pai, re-renderizando todas as seções, todos os `<StudyInkLayer />` e todo `<MaterialInlineText />` (`katex.renderToString`) a cada clique/scroll. | **Alta** |
| **F6** | **Quality Gate real (`materialQualityGate.ts`) ignora widgets; script Python tem bug `[C6]`** | O gate real que bloqueia publicação é `src/utils/materialQualityGate.ts` (chamado por `scripts/validate_produced_material.ts:66`), que **não valida** `clinical-scheme`, `clinical-score`, `diff-diagnosis`, `mermaid` nem SVG. Já `scripts/validate_study_material_design.py` não é chamado no pipeline e seu check `[C6]` (L54, L126–133) reprova `< 5000` / `> 38°C` mandando trocar para `&lt;`/`&gt;`, que renderizam literalmente no React JSX. | **Alta** |
| **F7** | **Campos obstétricos hardcoded em `diff-diagnosis` + formatação/KaTeX quebrada nos widgets** | `MaterialDiffDiagnosisWidget` (`MaterialClinicalWidgets.tsx:45–51`) só lê 5 chaves de obstetrícia (`period`, `feverDuration`, `uterineSigns`, `lochia`, `hallmark`). `UniversalClinicalVisualScheme.tsx`, `MaterialReaderShell.tsx:576` (`keyPoints` com `**negrito**` cru nos dados reais) e vários campos de `MaterialClinicalWidgets.tsx` não usam `<MaterialInlineText />`. Além disso, `MaterialInlineText.tsx` não tem `React.memo`, não define `maxSize`/`maxExpand` no KaTeX (risco de DoS de CPU) e sua regex `\\\([^)]+\\\)` (L46) quebra em `\(f(x)\)`. | **Alta** |
| **F8** | **Dívida técnica e violações visuais em `UniversalClinicalVisualScheme.tsx`** | 600 linhas (teto do repo: ~350), acoplado a `useTheme()` em JS, ignora `leftColumn.color`/`rightColumn.color`, contém hex hardcoded (`#3B82F6` L320), emojis/símbolos literais (`📋`, `⚡`, `🚫`, `★`, `➔`), 6 imports não usados e variáveis mortas (`isFirst`/`isLast`). *(Nota factual do EGM: `scripts/check_design_system.mjs` valida `slate-*`/`gray-*`/`blue-*`/`rounded-3xl`/ícones IA/`window.confirm`/imports `>50KB`, não emojis — a regra anti-emoji deve entrar no gate se desejada.)* | **Média** |
| **F9** | **Leitor legado (`StudyMaterialReader.tsx`) ainda ativo em 2 telas** | `CadernoDeErros.tsx:437` e `FlashcardsView.tsx:975` ainda montam `StudyMaterialReader.tsx` (2.450 linhas, mojibake UTF-8, listener global `window` de `keydown`, 16 componentes em `src/components/study-material/` + 1 morto `ExamTrapBadge.tsx`). Qualquer refatoração de `UniversalClinicalVisualScheme.tsx` precisa preservar compatibilidade até o desligamento dedicado do legado. | **Média** |

---

## 2. Qual Modelo Entrega Melhor Interatividade na Hora com Menor Carga de Rede e GPU?

Comparativo objetivo validado pelos 5 revisores EGM para escalar até **786 focos** (mobile 4G + desktop):

| Modelo Arquitetural | Interatividade na Hora (Latência) | Carga de Rede / Bundle | Carga de GPU / CPU / RAM | Escalabilidade (786 focos) | Veredito |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A. Micro-Motores Pure-DOM/CSS Orientados a Dados Validados + Importação Estática (SSR)** *(Vencedor)* | **< 1 ms** (estado local síncrono em memória, 0 waterfall pós-hidratação, 0 CLS) | **Mínima** (~0,5–2 KB JSON no payload único do material + **~5–8 KB gzip** fixos cacheados para todos os 786 focos; **0 requests por interação**) | **Mínima** (DOM + CSS Tailwind puros, 0 Canvas/WebGL, 0 animações contínuas, AST pré-parseado + `React.memo`) | **Máxima** (3 micro-motores + catálogo canônico cobrem ~95%+ dos focos) | **Escolhido** |
| **B. Igual ao A, porém com `next/dynamic` por widget leve** | **Pior que A** (50–300 ms waterfall 4G + flash/CLS + salto no `StudyInkLayer`) | Marginalmente menor apenas em 1ª visita sem widget (~4 KB), mais roundtrips HTTP | Risco de reflow tardio disparando `ResizeObserver` da caneta | Boa | **Descartado** para widgets leves *(usar `next/dynamic` só em libs >50 KB)* |
| **C. Componentes React Hardcoded por Doença** *(ex.: `LasmarStepwCard`, `FigoAnatomicalDiagram`)* | < 1 ms | **Alta** (cresce linearmente com nº de doenças) | Baixa–Média (SVGs grandes pesam DOM) | **Inviável** para 786 focos | **Descartado** (substituído por dados + catálogo canônico) |
| **D. Generative UI / Cálculo via API/LLM em Runtime** | **Péssima** (800 ms – 4 s por clique) | **Alta** (requests contínuos, custo de tokens, quebra offline) | Baixa | Inviável em custo/UX | **Descartado** |
| **E. Canvas / WebGL / Three.js / Mermaid / GSAP Contínuo** | Média–Ruim (boot de parser/WebGL) | **Muito Alta** (`mermaid`/`three` > 500 KB–1 MB) | **Muito Alta** (layers GPU, bateria mobile, briga com `StudyInkLayer`) | Média | **Descartado** no leitor |
| **F. HTML/JS em `iframe srcDoc` gerado por IA** | Ruim (boot + resize assíncrono) | Média–Alta | **Alta** (browsing context/compositor por iframe) | Arriscada (XSS, quebra tema/caneta) | **Descartado** |

### Por que o Modelo A (Pure-DOM Data-Driven + Importação Estática) vence nos 3 eixos
1. **Melhor interatividade na hora (< 1 ms, zero atraso):**
   - Ao contrário do rascunho v1.0, o EGM demonstrou que **remover `next/dynamic` dos micro-motores leves (~5–8 KB gzip somados)** elimina waterfalls HTTP pós-hidratação, elimina CLS e impede saltos na `StudyInkLayer` (que hidrata sincronicamente no primeiro paint).
   - O chunk da rota `/materiais/[slug]` é cacheado entre todos os 786 focos: o custo de rede é pago 1 única vez (~5–8 KB).
   - Todo cálculo, troca de slide e interação roda em TypeScript síncrono local (< 0,2 ms).
2. **Menor sobrecarga de rede:**
   - **Zero chamadas de rede** durante o uso de calculadoras, esquemas ou carrossel.
   - Os payloads JSON viajam compactados (Brotli/Gzip) no mesmo response do material, e escores canônicos viajam apenas como referência curta (`{ "scoreRef": "lasmar-stepw@1" }` ≈ 80 bytes!).
3. **Menor sobrecarga de GPU/CPU:**
   - **100% DOM semântico + Tailwind `dark:` puro** (sem `useTheme()` em JS, sem `backdrop-blur`, sem `transition-[height]`, sem `will-change` permanente, sem `<canvas>`/WebGL/`mermaid`/`gsap`).
   - **AST pré-parseado e memoizado:** `JSON.parse` + validação saem do `.map()` de render e vão para `parseMaterialMarkdown()` (executado 1 vez por material no `useMemo`).
   - **Isolamento de re-render:** `React.memo` em `MaterialSectionRenderer`, `MaterialMarkdownBlocks` e `MaterialInlineText` (com `katex` protegido por `maxSize`/`maxExpand`) + estado isolado em `MaterialKeyPointsCarousel`.

---

## 3. Arquitetura Enxuta Alvo (Pós-Corte YAGNI + Soluções TRIZ)

Aplicando rigorosamente **YAGNI** e **TRIZ**, reduzimos o escopo de 4 motores inflados + 9 esquemas + 3 modos de calculadora + Active Recall duplicado para **3 micro-motores enxutos + Carrossel isolado + 1 Validador SSOT em TypeScript**, reutilizando exclusivamente primitivos de `src/components/ui/` (`Card`, `Badge`, `Button`, `Callout`, `Toggle`).

### 3.1 Blindagem Estrutural contra Drift da Caneta e Crash de Grifos (Obrigatória em Todos os Widgets)
Para eliminar definitivamente F4 sem sacrificar interatividade nem a caneta:
1. **Regra `NO-INK / NO-HIGHLIGHT` em widgets interativos:**
   - **Proibido** colocar `data-ink-block` em widgets com estado React (`clinical-score`, `diff-diagnosis`, `MaterialKeyPointsCarousel`).
   - Todo widget interativo recebe `data-no-ink="true"` (já suportado em `StudyInkLayer.tsx:125`) e `data-no-highlight="true"`.
   - Atualizar `src/hooks/useMaterialHighlights.ts` (`applySingleHighlightToDom` e `handleSelectionEnd`) para ignorar qualquer nó dentro de `[data-no-highlight="true"]`.
   - Usar exclusivamente elementos interativos nativos (`<button type="button">`, `<input>`) dentro dos widgets — nunca `div onClick` nem `[role="radio"]` sem `<button>`/`<input>`.
2. **Altura Invariante via CSS Grid Ghost-Stacking (TRIZ — 0 px de drift):**
   - Na caixa de resultado/conduta do `clinical-score` (que alterna entre *Incompleto* / *Baixo* / *Moderado* / *Alto* / *Crítico*), renderizar todos os estados possíveis na mesma célula CSS (`grid` + `col-start-1 row-start-1`), alternando apenas `visible` vs. `invisible pointer-events-none aria-hidden`.
   - O navegador reserva exatamente a altura do maior estado possível **sem altura fixa artificial, sem JS e com delta vertical = 0 px** em qualquer clique.
3. **Sem mutação de altura em v1:** cortes de Active Recall expansível e filtro de pills em `diff-diagnosis` (já existe `InlineMaterialFlashcardBlock` com FSRS real para revisão ativa).

### 3.2 Motor 1 — Calculadoras & Escores Clínicos (`clinical-score` v2)
**Inversão Arquitetural (TRIZ — Zero Alucinação Matemática do LLM):**
- **Catálogo Canônico Versionado (`src/utils/canonicalClinicalScoresRegistry.ts`, TS puro sem `@/`):**
  - Concentra a matemática auditada + `guidelineRef` + `guidelineYear` + testes "golden" dos escores clássicos de prova (lote inicial: `lasmar-stepw@1`, `meows-sepsis@1`, `bishop@1`, `curb-65@1`, `wells-tep@1`, `wells-tvp@1`, `cha2ds2-vasc@1`, `child-pugh@1`, `qsofa@1`, `duke-endocarditis@1`, `apgar@1`).
  - Suporta nativamente: critérios categóricos (pills/radio), critérios binários (checkbox/toggle), pesos negativos (ex.: Wells `-2`), preenchimento obrigatório (ex.: Child-Pugh inicia em estado `"incompleto"` até os 5 critérios serem marcados — nunca soma `0` falso), limiares condicionais (`when: { field, equals }` para sexo no CHA₂DS₂-VASc) e regras compostas (`minMajor`/`minMinor` para Duke).
  - **No Markdown do material**, o LLM referencia o escore canônico e injeta apenas a camada pedagógica:
    ```json
    {
      "scoreRef": "lasmar-stepw@1",
      "title": "Escore STEPW de Lasmar (Miomectomia Histeroscópica)",
      "presetCase": { "size": 1, "topography": 1, "extension": 1, "penetration": 2, "wall": 0 },
      "examTraps": ["Parede lateral soma +1 ponto extra independente dos demais parâmetros."]
    }
    ```
- **Modo Inline para Cauda Longa & Retrocompatibilidade Legada:**
  - Payloads legados (`parameters` + `actionThreshold`, como o MEOWS de `mat-inf-puerp-01`) normalizam automaticamente para 1 motor de toggles binários (1 ponto cada, com gatilho imediato).
  - Escores aditivos/checklist inline raros (fora do catálogo) passam por **3 invariantes obrigatórios no validador**: (a) **bloqueador de colisão canônica** (se o título/id corresponder a um escore do catálogo, exige `scoreRef`); (b) **cobertura matemática exaustiva e contígua** de `[minSum..maxSum]` sem lacunas nem sobreposições nos `thresholds`; (c) estado inicial explícito (`requireAllSelected?: boolean`).
- **Corte YAGNI:** **sem `mode: "formula"` com inputs numéricos contínuos em v1**. Fórmulas contínuas diretas (Índice de Choque, Anion Gap, Sódio Corrigido) permanecem em `math-block` KaTeX (o aluno precisa fazê-las à mão na prova, e evita conflito de `<input type="number">` com `StudyInkLayer`). Critérios com faixas numéricas (Child-Pugh, CURB-65, Light) funcionam por seleção discreta em pills (1 toque no mobile, zero erro de unidade `mg/dL` vs `mmol/L` e zero divisão por zero).

### 3.3 Motor 2 — Diagnóstico Diferencial Genérico (`diff-diagnosis` v2)
- Substitui as 5 chaves obstétricas hardcoded (`period`, `feverDuration`, `uterineSigns`, `lochia`, `hallmark`) por array explícito tipado:
  `entities: Array<{ name: string; badge?: string; fields: Array<{ label: string; value: string }>; keyConduct?: string }>`
- **Adapter retrocompatível** no normalizador converte automaticamente payloads obstétricos existentes (`mat-inf-puerp-01`) para `fields[]`.
- Renderiza **todos** os textos (incluindo `title`, `subtitle`, `name`, `fields[].value`, `keyConduct`) via `<MaterialInlineText />`.
- **Altura 100% estável** (sem filtros colapsáveis nem Active Recall duplicado em v1).

### 3.4 Motor 3 — Esquemas Visuais em 2 Geometrias Puras (`clinical-scheme` v2)
Refatoração de `UniversalClinicalVisualScheme.tsx` (600 linhas → ~220 linhas + fachada retrocompatível para `StudyMaterialReader.tsx`):
- **Corte de 11 → 2 geometrias estruturais puras** (elimina drift de LLM, sobreposição de tipos e 100% do fallback `<pre>`):
  1. **`comparison` (Grade responsiva de 2 a 4 cards):** absorve `bipolar` (2 col), `scenarios` (3 col + bloco opcional `pharmacotherapy` e `footerAlert`), `matrix-4q` (grade 2×2) e o alias real `"matrix"` (`rows: [{label, value}]`) gerado por `produce_material_and_flashcards.ts`.
  2. **`sequence` (Fluxo sequencial/escalonado/cronológico):** absorve `pipeline`, `step-up` e `timeline` (incluindo aliases reais `steps: [{phase, description}]` e `rows: [{title, description}]`, substituindo a caixa fixa `w-10 h-10` por badge pill flexível `px-2.5 py-1`).
- **Tipos antigos dispensados (YAGNI):** `#7 Matriz Diferencial` → `diff-diagnosis`; `#9 Grid de Escore` → `clinical-score`; `#11 Toxicidade` → `sequence` + callout `> [!CAUTION]`; `#8 Árvore` e `#10 Camadas` → `comparison` (Estável vs. Instável) ou `sequence` (Superficial → Profundo). Anatomia 2D (ex.: FIGO) permanece como imagem WebP real (via `scripts/fetch_medical_image.py`), com eventual motor genérico de hotspots sobre WebP reservado para etapa futura fora da v1.
- **Limpeza obrigatória:** remover `useTheme()`, hex `#3B82F6`, emojis/símbolos literais (`📋`, `⚡`, `🚫`, `★`, `➔`), imports mortos e variáveis mortas; aplicar `<MaterialInlineText />` em todos os campos textuais e primitivos de `src/components/ui/`.

### 3.5 Carrossel de Pontos-Chave Isolado (`MaterialKeyPointsCarousel.tsx`)
- Extrair de `MaterialReaderShell.tsx` (L543–579) para componente memoizado (~55 linhas), posicionado **fora de `<article ref={articleRef}>`** (ou com `data-no-highlight="true"` + `data-no-ink="true"`).
- Recebe `key={`${effectiveMaterialId}-${mode}`}` para zerar o índice ao trocar de foco ou alternar `Resumo` ↔ `Livro`.
- Renderiza cada item com `<MaterialInlineText />` (corrige os `**negrito**` crus visíveis hoje em `studyMaterialsData.ts:388–418`).
- Navegação acessível: botões `<` / `>`, `role="region"`, `aria-roledescription="carousel"`, `aria-live="polite"`, e `onKeyDown` (`ArrowLeft`/`ArrowRight`) escopado ao foco do container (sem listener global em `window` e sem swipe touch customizado que brigue com o gesto voltar do iOS Safari).

---

## 4. Contratos TypeScript Exatos & Validação SSOT (Zero Raw JSON)

### 4.1 Fonte Única da Verdade (`src/utils/materialWidgetSchemas.ts`)
Arquivo **TypeScript puro, sem imports `@/` e sem dependências novas**, compatível com `node --experimental-strip-types`, consumido em 3 pontos:
1. **`parseMaterialMarkdown()`** (`src/utils/materialMarkdownParser.ts`) — parseia, normaliza e valida cada bloco **uma única vez no `useMemo`**, gravando o resultado tipado no `MaterialBlock` (`status: 'valid'` ou `status: 'invalid'` com `issues[]`).
2. **`src/utils/materialQualityGate.ts`** (chamado por `scripts/validate_produced_material.ts`) — bloqueia na publicação qualquer JSON inválido, colisão canônica, esquema desconhecido, ` ```mermaid `, SVG sintético ou `> 2` blocos `clinical-scheme`.
3. **`tests/materialWidgets.test.ts`** — registrado no script `"test"` de `package.json`.

### 4.2 Interfaces Canônicas (Discriminated Unions)
```typescript
export type WidgetValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; lang: string; issues: string[] };

export interface ClinicalScoreOption {
  id: string;
  label: string;
  points: number; // suporta inteiros negativos (ex.: Wells -2)
  hint?: string;
}

export interface ClinicalScoreCriterion {
  id: string;
  label: string;
  kind: 'select' | 'toggle';
  hint?: string;
  isMajor?: boolean; // para regras Major/Minor (ex.: Duke)
  points?: number; // usado quando kind === 'toggle' (default 1)
  options?: ClinicalScoreOption[]; // obrigatório quando kind === 'select'
}

export interface ClinicalScoreThreshold {
  min?: number;
  max?: number | null; // null = +Infinito
  minMajor?: number;
  minMinor?: number;
  when?: { criterionId: string; optionId: string }; // ex.: sexo no CHA2DS2-VASc
  tier: 'low' | 'moderate' | 'high' | 'critical';
  label: string;
  conduct: string;
  steps?: string[];
  examTrap?: string;
}

export type NormalizedClinicalScore =
  | {
      kind: 'canonical';
      scoreRef: string;
      title?: string;
      subtitle?: string;
      presetCase?: Record<string, string | boolean>;
      examTraps?: string[];
    }
  | {
      kind: 'inline';
      scoreId?: string;
      title: string;
      subtitle?: string;
      requireAllSelected: boolean;
      criteria: ClinicalScoreCriterion[];
      thresholds: ClinicalScoreThreshold[];
      badge?: string;
    };

export interface NormalizedDiffDiagnosis {
  title?: string;
  subtitle?: string;
  entities: Array<{
    name: string;
    badge?: string;
    fields: Array<{ label: string; value: string }>;
    keyConduct?: string;
  }>;
}

export type NormalizedClinicalScheme =
  | {
      geometry: 'comparison';
      variant: 'bipolar' | 'scenarios' | 'matrix-4q';
      title?: string;
      subtitle?: string;
      badge?: string;
      cards: Array<{
        title: string;
        label?: string;
        badge?: string;
        tone: 'rose' | 'emerald' | 'amber' | 'accent' | 'purple' | 'neutral';
        items: string[];
        conduct?: string;
        alert?: string;
      }>;
      pharmacotherapy?: { title: string; columns: Array<{ title: string; items: string[] }> };
      footerAlert?: { title: string; text: string };
    }
  | {
      geometry: 'sequence';
      variant: 'pipeline' | 'step-up' | 'timeline';
      title?: string;
      subtitle?: string;
      badge?: string;
      steps: Array<{
        marker: string;
        title: string;
        badge?: string;
        description?: string;
        items?: string[];
        criteria?: string;
        therapy?: string;
        conduct?: string;
        alert?: string;
      }>;
    };
```

### 4.3 Política de Erro & Fallback (Zero Raw JSON + Observabilidade)
- **Blocos reservados:** `clinical-score`, `diff-diagnosis`, `clinical-scheme`, `visual-scheme` (e cercas legadas migradas) **nunca** caem em `<pre><code>`.
- **Para o aluno (`!isAdmin`):** se um bloco falhar validação em runtime, retorna `null` (zero JSON cru, zero card vazio) e envia 1 evento deduplicado por `materialId:sectionId:blockId` para `@sentry/nextjs` com `{ materialId, mode, sectionId, blockLang, errorCodes }` (**zero PII**).
- **Para admin/curador (`isAdmin` vindo de `useAuth()` em `MaterialReaderShell.tsx`, passado como prop booleana estável e sempre `false` no primeiro render SSR para evitar hydration mismatch):** renderiza card diagnóstico compacto com `blockLang`, `blockId` e `issues[]` (sem despejar JSON cru aberto).
- **Runtime Error Boundary:** envolver a renderização de widgets em `<MaterialWidgetErrorBoundary>` leve (< 40 linhas) para que qualquer erro inesperado nunca derrube o leitor.

---

## 5. Mapa Exato de Arquivos & Roteiro de Execução Seguro

Cada arquivo novo ou modificado respeitará estritamente o limite de **< 350 linhas** (`AGENTS.md`).

### Mapa de Operações
- **Create:**
  - `src/utils/materialWidgetSchemas.ts` — validadores + normalizadores SSOT (TS puro, sem `@/`).
  - `src/utils/canonicalClinicalScoresRegistry.ts` — catálogo canônico versionado de escores + avaliador puro (TS puro, sem `@/`).
  - `src/components/materials/widgets/MaterialClinicalScoreWidget.tsx` — motor interativo unificado com Grid Ghost-Stacking (0 px drift).
  - `src/components/materials/widgets/MaterialDiffDiagnosisWidget.tsx` — cards genéricos com `fields[]` + `<MaterialInlineText />`.
  - `src/components/materials/widgets/MaterialClinicalSchemeWidget.tsx` — 2 geometrias puras (`comparison` e `sequence`) usando `src/components/ui/`.
  - `src/components/materials/widgets/MaterialKeyPointsCarousel.tsx` — carrossel isolado memoizado.
  - `src/components/materials/widgets/MaterialWidgetErrorBoundary.tsx` — boundary leve para widgets.
  - `tests/materialWidgets.test.ts` — testes unitários dos validadores, aliases, retrocompatibilidade e casos "golden" dos escores canônicos.
- **Modify:**
  - `src/utils/materialMarkdownParser.ts` — pré-parsear/validar blocos de widgets no AST (estabilidade referencial para `React.memo`).
  - `src/components/materials/MaterialInlineText.tsx` — `React.memo`, limites KaTeX (`maxSize: 100`, `maxExpand: 100`, cap 1.000 chars) e fix da regex `\(...\)` com parênteses internos.
  - `src/components/materials/MaterialMarkdownBlocks.tsx` — consumir payloads já validados do AST, remover `<pre>` de blocos reservados, prop estável `canInspectWidgetErrors`, `React.memo`.
  - `src/components/materials/MaterialSectionRenderer.tsx` — `React.memo` + repasse estável de `canInspectWidgetErrors`.
  - `src/components/materials/MaterialReaderShell.tsx` — extrair carrossel para fora de `articleRef`, memoizar `sectionInlineBlocksBySection`, guard no `setTocTopOffset`, `key={`${effectiveMaterialId}-${mode}`}` nos widgets.
  - `src/hooks/useMaterialHighlights.ts` — ignorar `[data-no-highlight="true"]`.
  - `src/components/study-material/UniversalClinicalVisualScheme.tsx` — reduzir para fachada fina retrocompatível delegando para `MaterialClinicalSchemeWidget.tsx` (preserva `StudyMaterialReader.tsx` legado sem quebrar `CadernoDeErros`/`FlashcardsView`).
  - `src/utils/materialQualityGate.ts` — plugar `materialWidgetSchemas.ts` (bloqueio real na publicação, inclusive teto `≤ 2` `clinical-scheme`, zero `mermaid`, zero SVG sintético).
  - `scripts/produce_material_and_flashcards.ts` e `src/app/api/ai/study-generator/route.ts` — alinhar prompts aos contratos reais de `clinical-scheme`, `clinical-score` (`scoreRef`) e `diff-diagnosis`.
  - `scripts/validate_study_material_design.py` — corrigir bug `[C6]` (`<`/`>` não devem virar `&lt;`/`&gt;` em Markdown/JSON React) e delegar validação de widgets para o SSOT TS.
  - `src/data/studyMaterialsData.ts` — migrar os 9 blocos legados de `mat-gin-mioma-01` e `mat-hpp-01` para `clinical-score` / `clinical-scheme` / imagem WebP (fim do `<pre><code>` em `/materiais/[slug]`).
  - `package.json` — adicionar `tests/materialWidgets.test.ts` ao script `"test"`.
  - `.agents/skills/interactive-study-widgets/SKILL.md` e `.agents/skills/clinical-visual-schematics/SKILL.md` — sincronizar com a arquitetura final v2.0.

### Fases de Execução (Atômicas e Sem Quebrar Produção)
1. **Fase 0 — Inventário Read-Only & Fixtures (Pré-requisito):**
   - Rodar script read-only varrendo `study_materials` (Supabase), `src/data/studyMaterialsData.ts` e `data/produced_materials/` para catalogar 100% dos blocos fenced reais (`lang`, `type`, chaves). Gerar fixtures de regressão antes de ativar qualquer validação estrita.
2. **Fase 1 — Perf, Blindagem Ink/Highlights & Validador SSOT:**
   - Criar `materialWidgetSchemas.ts` + `MaterialWidgetErrorBoundary.tsx` + `MaterialKeyPointsCarousel.tsx`.
   - Pré-parsear widgets em `materialMarkdownParser.ts`, aplicar `React.memo` (`MaterialInlineText`, `MaterialSectionRenderer`, `MaterialMarkdownBlocks`), blindar KaTeX (`maxSize`/`maxExpand` + regex `\(...\)`), adicionar `data-no-ink` + `data-no-highlight` e remover fallback `<pre>` de blocos reservados.
   - *Gate:* `npm run check:design && npm run lint && npm run build && npm test`.
3. **Fase 2 — Motor Interativo `clinical-score` v2 + `diff-diagnosis` v2:**
   - Criar `canonicalClinicalScoresRegistry.ts` (lote inicial de escores clássicos com testes "golden") + `MaterialClinicalScoreWidget.tsx` (Grid Ghost-Stacking, 0 px drift, retrocompatível com MEOWS legado) + `MaterialDiffDiagnosisWidget.tsx` (`fields[]` genéricos + adapter obstétrico).
   - Conectar `tests/materialWidgets.test.ts` em `package.json` e plugar validação em `src/utils/materialQualityGate.ts`.
   - *Gate:* DoD completo + validação manual mobile/desktop.
4. **Fase 3 — Motor `clinical-scheme` v2 (2 Geometrias) + Migração dos 9 Blocos Legados:**
   - Criar `MaterialClinicalSchemeWidget.tsx` (`comparison` e `sequence`), converter `UniversalClinicalVisualScheme.tsx` em fachada fina compatível, migrar os 9 blocos legados de `mat-gin-mioma-01` e `mat-hpp-01` em `studyMaterialsData.ts` e alinhar prompts em `produce_material_and_flashcards.ts` / `study-generator/route.ts`.
   - *Gate:* DoD completo + verificação de 0 `<pre><code>` em todos os materiais do catálogo.
5. **Fase 4 — Sincronização de Skills & Gate Python:**
   - Corrigir `[C6]` em `validate_study_material_design.py` e atualizar `interactive-study-widgets/SKILL.md` e `clinical-visual-schematics/SKILL.md`. *(Descomissionamento definitivo do `StudyMaterialReader.tsx` legado em `CadernoDeErros` e `FlashcardsView` fica isolado em frente própria.)*

---

## 6. Critérios Objetivos de Aceite (Verificáveis no Build e Runtime)

| Dimensão | Meta Objetiva | Como Verificar |
| :--- | :--- | :--- |
| **Bundle / Rede** | Conjunto dos 4 componentes pure-DOM `≤ 12 KB` gzip total; **0 bytes** de `mermaid`/`three`/`gsap` no grafo de `/materiais/[slug]`; **0 requests HTTP** por clique em calculadora/esquema/carrossel. | `npm run build` + aba Network no DevTools em `/materiais/[slug]`. |
| **GPU / CPU / Re-render** | **0 re-renders** de `MaterialSectionRenderer` e `StudyInkLayer` ao navegar no carrossel ou clicar em opções de `clinical-score`; `0 px` de delta de altura no painel de resultado (Grid Ghost-Stacking); `CLS < 0.02`. | React DevTools Profiler + Performance/Layout Shift no Chrome DevTools. |
| **Segurança & Precisão Médica** | 100% dos escores canônicos cobertos por casos "golden" (limites exatos, sexo CHA₂DS₂-VASc, obrigatório Child-Pugh, negativo Wells `-2`, Major/Minor Duke); zero `eval`; KaTeX limitado (`maxSize`/`maxExpand`); zero crash `removeChild` ao grifar + clicar. | `npm test` (`tests/materialWidgets.test.ts`) + `npm run test:security`. |
| **Design System & A11y** | `npm run check:design` com 0 erros; controles nativos `<button>`/`<input>` com alvo `≥ 44×44px` no mobile, `aria-live="polite"` no resultado e foco visível; 0 raw JSON em todos os materiais. | `npm run check:design` + inspeção teclado/mobile. |

---

## 7. Registro da Auditoria EGM (Mudanças Aplicadas do v1.0 → v2.0)

| Origem EGM | Crítica / Descoberta | Resolução Incorporada no v2.0 |
| :--- | :--- | :--- |
| `egm-design` + `egm-codebase-details` | `data-ink-block` em widgets interativos causaria **crash React (`removeChild`)** com `useMaterialHighlights.ts` e distorção em `projectInk()`. | **Proibido `data-ink-block`** em widgets; obrigatório `data-no-ink="true"` + `data-no-highlight="true"` + guarda em `useMaterialHighlights.ts`. |
| `egm-inventive-catalyst` | Troca de faixa/conduta na calculadora altera altura e gera drift nos traços abaixo. | **CSS Grid Ghost-Stacking** (`col-start-1 row-start-1`, `visible`/`invisible`) garantindo **0 px** de delta vertical. |
| `egm-zoom-out` + `egm-design` + `egm-inventive-catalyst` | `next/dynamic` em widgets leves (~5 KB) **piora** latência (waterfalls 4G), gera CLS e faz a `StudyInkLayer` pular. | **Importação estática (SSR)** para os micro-motores pure-DOM; `next/dynamic` restrito a libs >50 KB. |
| `egm-design` + `egm-inventive-catalyst` | LLM gerando pesos/limiares inline causa risco médico real e quebra CHA₂DS₂-VASc, Child-Pugh, Wells, Duke e Light. | **Inversão para `canonicalClinicalScoresRegistry.ts`** (`scoreRef` versionado + testes golden) + overlay pedagógico do LLM; gate matemático para inline raro. |
| `egm-zoom-out` + `egm-codebase-details` | 9 esquemas + `mode: "formula"` + Active Recall duplicado = bloat e drift já visível (`"matrix"` em `produce_material_and_flashcards.ts`). | Cortado para **2 geometrias puras** (`comparison`, `sequence`), cortado `mode: "formula"` e Active Recall duplicado; absorvidos os aliases reais do pipeline. |
| `egm-design` | `JSON.parse()` dentro do `.map()` em `MaterialMarkdownBlocks.tsx` invalida `React.memo`; KaTeX sem `maxSize`/`maxExpand` arrisca DoS de CPU. | Pré-parse + validação movidos para `parseMaterialMarkdown()` (`useMemo`); `React.memo` + caps KaTeX em `MaterialInlineText.tsx`. |
| `egm-codebase-details` + `egm-implementation-readiness` | 9 blocos legados de `studyMaterialsData.ts` já vazam `<pre><code>`; gate real é `materialQualityGate.ts` (não Python); `[C6]` do Python quebra JSX; falta Fase 0. | Adicionada **Fase 0 (Inventário)**, SSOT único em `materialWidgetSchemas.ts` plugado em `materialQualityGate.ts`, migração dos 9 blocos e correção do `[C6]`. |
