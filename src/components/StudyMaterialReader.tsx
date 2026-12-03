'use client';

import { StudyInkLayer } from '@/components/StudyInkLayer';
import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  Clock,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Play,
  ChevronLeft,
  ChevronRight,
  Stethoscope,
  HeartPulse,
  Check,
  BookOpen,
  X
} from 'lucide-react';
import { StudyMaterialItem, FlashcardItem } from '@/types/flashcards';
import { useTheme } from '@/context/ThemeContext';
import { useStudyTimer } from '@/context/StudyTimerContext';
import { Button, Badge } from '@/components/ui';
import {
  HighlighterColor,
  HighlightStyle,
  HIGHLIGHTER_COLORS,
  StudyHighlight
} from '@/types/studyMaterialAnnotations';
import { studyAnnotationsService } from '@/services/studyAnnotationsService';
import { MEDICAL_GLOSSARY } from '@/data/medicalGlossary';
import { flashcardsService } from '@/services/flashcardsService';
import { StudyHighlighterBar } from './study-material/StudyHighlighterBar';
import { HighlightDetailPopover } from './study-material/HighlightDetailPopover';
import { StudySelectionFloatingMenu } from './study-material/StudySelectionFloatingMenu';
import { AddFlashcardDrawer } from './flashcards/AddFlashcardDrawer';
import { MedicalGlossaryTooltip } from './study-material/MedicalGlossaryTooltip';
import { ClozeStudyToggle } from './study-material/ClozeStudyToggle';
import { useAuth } from '@/context/AuthContext';
import { useOverlayDismiss } from '@/hooks/useOverlayDismiss';
import { BackArrowButton } from '@/components/ui/BackArrowButton';
import dynamic from 'next/dynamic';

const MermaidDiagram = dynamic(
  () => import('./study-material/MermaidDiagram').then((mod) => mod.MermaidDiagram),
  {
    ssr: false,
    loading: () => (
      <div className="p-6 my-4 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 flex items-center justify-center text-xs text-zinc-400 animate-pulse">
        Carregando esquema decisório...
      </div>
    )
  }
);
import { FigoAnatomicalDiagram } from './study-material/FigoAnatomicalDiagram';
import { UniversalRecurrenceStatsCard } from './study-material/UniversalRecurrenceStatsCard';
import { ExamRecurrenceStatsCard } from './study-material/ExamRecurrenceStatsCard';
import { RiskFactorsComparisonCard } from './study-material/RiskFactorsComparisonCard';
import { TopographicSymptomsCard } from './study-material/TopographicSymptomsCard';
import { DiagnosticPipelineCard } from './study-material/DiagnosticPipelineCard';
import { DegenerationsCard } from './study-material/DegenerationsCard';
import { TreatmentAlgorithmCard } from './study-material/TreatmentAlgorithmCard';
import { LasmarStepwCard } from './study-material/LasmarStepwCard';
import { HppRecurrenceStatsCard } from './study-material/HppRecurrenceStatsCard';
import { HppFourTsCard } from './study-material/HppFourTsCard';
import { HppGoldenHourAlgorithmCard } from './study-material/HppGoldenHourAlgorithmCard';
import { GemelaridadeRecurrenceStatsCard } from './study-material/GemelaridadeRecurrenceStatsCard';
import { UniversalClinicalVisualScheme } from './study-material/UniversalClinicalVisualScheme';

interface StudyMaterialReaderProps {
  material: StudyMaterialItem;
  onBack: () => void;
  onPracticeFlashcards?: (material: StudyMaterialItem) => void;
  /** Rota base do banco de questÃµes para o CTA do UniversalRecurrenceStatsCard (default: '/banco') */
  quizBasePath?: string;
}

export const StudyMaterialReader: React.FC<StudyMaterialReaderProps> = ({
  material,
  onBack,
  onPracticeFlashcards,
  quizBasePath = '/questoes'
}) => {
  const { accentConfig } = useTheme();
  const { user } = useAuth();
  const { status: timerStatus, recordActivitySession } = useStudyTimer();

  /** Navega para o banco de questÃµes com filtros de subfoco e banca prÃ©-aplicados */
  const handleNavigateToQuiz = (subfocoName: string, banca: string) => {
    const params = new URLSearchParams();
    if (material.specialty) params.set('especialidade', material.specialty);
    if (material.theme) params.set('tema', material.theme);
    if (material.focus) params.set('foco', material.focus);
    if (subfocoName) params.set('subfoco', subfocoName);
    if (banca && banca !== 'Todas') params.set('banca', banca);
    const url = `${quizBasePath}?${params.toString()}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };
  const articleRef = useRef<HTMLElement | null>(null);
  const timerStatusRef = useRef(timerStatus);
  const recordActivityRef = useRef(recordActivitySession);
  useEffect(() => {
    timerStatusRef.current = timerStatus;
    recordActivityRef.current = recordActivitySession;
  }, [timerStatus, recordActivitySession]);

  useEffect(() => {
    if (!material?.id) return;
    const startMs = Date.now();
    const matSnapshot = material;
    return () => {
      const elapsedSecs = Math.floor((Date.now() - startMs) / 1000);
      if (timerStatusRef.current === 'idle' && elapsedSecs >= 30) {
        recordActivityRef.current({
          startTime: new Date(startMs).toISOString(),
          endTime: new Date().toISOString(),
          taxonomy: {
            especialidade: matSnapshot.specialty,
            tema: matSnapshot.theme,
            foco: matSnapshot.focus,
            rawLabel: matSnapshot.title
          },
          studyType: 'resumo',
          sessionSource: 'manual'
        }).catch(() => {});
      }
    };
  }, [material]);

  // Estados de Grifos & Destaques de Texto (Modo InstantÃ¢neo Fluido)
  const [highlights, setHighlights] = useState<StudyHighlight[]>([]);
  const [isHighlighterActive, setIsHighlighterActive] = useState<boolean>(true);
  const [activeHighlighterColor, setActiveHighlighterColor] = useState<HighlighterColor>('yellow');
  const [activeMarkStyle, setActiveMarkStyle] = useState<HighlightStyle>('highlight');
  const [activeEditingHighlight, setActiveEditingHighlight] = useState<{
    highlight: StudyHighlight;
    anchorRect: DOMRect;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeSelection, setActiveSelection] = useState<{
    text: string;
    sentenceContext: string;
    prefix?: string;
    suffix?: string;
    anchorRect: DOMRect;
  } | null>(null);
  const [isAddCardDrawerOpen, setIsAddCardDrawerOpen] = useState<boolean>(false);
  const [drawerPrefill, setDrawerPrefill] = useState<{
    cardId?: string;
    front?: string;
    back?: string;
    specialty?: string;
    tema?: string;
    foco?: string;
    comment?: string;
  }>({});
  const [toastAction, setToastAction] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  // Estados do Modo OclusÃ£o Ativa (Cloze / Blur Mode)
  const [isClozeMode, setIsClozeMode] = useState<boolean>(false);
  const [revealAllCloze, setRevealAllCloze] = useState<boolean>(false);
  const [revealedClozeIds, setRevealedClozeIds] = useState<Set<string>>(new Set());

  // Carregamento inicial e reconciliaÃ§Ã£o em nuvem de grifos do material (multi-dispositivo)
  useEffect(() => {
    let active = true;
    if (material?.id) {
      const loaded = studyAnnotationsService.loadMaterialHighlights(
        material.id,
        user?.id,
        (syncedHighlights) => {
          if (active) {
            setHighlights(syncedHighlights);
          }
        }
      );
      setHighlights(loaded);
    }
    return () => {
      active = false;
    };
  }, [material?.id, user?.id]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Helper para verificar se o caractere faz parte de uma palavra (com suporte a acentuacao)
  const isWordCharacter = (char: string) => /[\p{L}\p{N}_]/u.test(char);

  // Ajusta a selecao sem jamais invadir palavras adjacentes atraves de espacos em branco
  const cleanAndSnapRange = (range: Range): string => {
    try {
      if (range.startContainer.nodeType === Node.TEXT_NODE) {
        const text = range.startContainer.textContent || '';
        let start = range.startOffset;

        while (start < text.length && /\s/.test(text[start]) && start < range.endOffset) {
          start++;
        }

        if (start > 0 && start < text.length && isWordCharacter(text[start - 1]) && isWordCharacter(text[start])) {
          while (start > 0 && isWordCharacter(text[start - 1])) {
            start--;
          }
        }
        range.setStart(range.startContainer, start);
      }

      if (range.endContainer.nodeType === Node.TEXT_NODE) {
        const text = range.endContainer.textContent || '';
        let end = range.endOffset;

        while (end > 0 && /\s/.test(text[end - 1]) && end > range.startOffset) {
          end--;
        }

        if (end < text.length && end > 0 && isWordCharacter(text[end - 1]) && isWordCharacter(text[end])) {
          while (end < text.length && isWordCharacter(text[end])) {
            end++;
          }
        }
        range.setEnd(range.endContainer, end);
      }
    } catch {
      // fallback silencioso
    }

    return range.toString().trim();
  };

  const extractContextAroundRange = (range: Range) => {
    let prefix = '';
    let suffix = '';
    try {
      const container = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentElement
        : (range.commonAncestorContainer as HTMLElement);

      if (container) {
        const preRange = document.createRange();
        preRange.selectNodeContents(container);
        preRange.setEnd(range.startContainer, range.startOffset);
        prefix = preRange.toString().slice(-30);

        const postRange = document.createRange();
        postRange.selectNodeContents(container);
        postRange.setStart(range.endContainer, range.endOffset);
        suffix = postRange.toString().slice(0, 30);
      }
    } catch {
      // fallback
    }
    return { prefix, suffix };
  };

  // Captura selecao de texto e abre o painel flutuante de grifos, estilos, anotacao e flashcard
  const handleArticleMouseUp = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      return;
    }

    const rawText = selection.toString().trim();
    if (rawText.length < 2) {
      return;
    }

    if (articleRef.current && !articleRef.current.contains(selection.anchorNode)) {
      return;
    }

    try {
      const range = selection.getRangeAt(0);
      const snapped = cleanAndSnapRange(range);
      const text = snapped && snapped.length >= 2 ? snapped : rawText;
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const ctx = extractContextAroundRange(range);

      let sentenceContext = text;
      const containerText = range.startContainer.textContent || '';
      if (containerText && containerText.includes(text)) {
        const beforeSelection = containerText.substring(0, range.startOffset);
        const lastPunct = Math.max(
          beforeSelection.lastIndexOf('.'),
          beforeSelection.lastIndexOf('!'),
          beforeSelection.lastIndexOf('?'),
          beforeSelection.lastIndexOf('\n')
        );
        const sentenceStart = lastPunct === -1 ? 0 : lastPunct + 1;

        const afterSelection = containerText.substring(range.endOffset);
        const nextPunctRel = afterSelection.search(/[.!?\n]/);
        const sentenceEnd = nextPunctRel === -1
          ? containerText.length
          : range.endOffset + nextPunctRel + 1;

        const candidate = containerText.substring(sentenceStart, sentenceEnd).trim();
        if (candidate.length > text.length) {
          sentenceContext = candidate;
        }
      }

      setActiveEditingHighlight(null);

      setActiveSelection({
        text,
        sentenceContext,
        prefix: ctx.prefix,
        suffix: ctx.suffix,
        anchorRect: rect
      });
    } catch (err) {
      console.warn('Erro ao processar selecao:', err);
    }
  };

  // Aplica destaque (cor, estilo ou nota) a partir da selecao do usuario
  const handleApplyHighlightFromSelection = (
    color: HighlighterColor,
    style: HighlightStyle = 'highlight',
    note?: string
  ) => {
    if (!activeSelection) return;

    const newHighlight: StudyHighlight = {
      id: `hl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      materialId: material.id,
      userId: user?.id,
      textQuote: activeSelection.text,
      prefix: activeSelection.prefix,
      suffix: activeSelection.suffix,
      color,
      style,
      note: note?.trim() || undefined,
      createdAt: new Date().toISOString()
    };

    const updated = studyAnnotationsService.addHighlight(
      material.id,
      newHighlight,
      user?.id
    );
    setHighlights(updated);
    setActiveSelection(null);
    window.getSelection()?.removeAllRanges();

    showToast(
      style === 'underline'
        ? 'Texto sublinhado'
        : style === 'strikethrough'
          ? 'Texto tachado'
          : note
            ? 'Destaque e anotacao salvos'
            : 'Texto grifado com sucesso'
    );
  };

  // Criacao automatica imediata de flashcard com o texto selecionado (suporte a Cloze)
  const handleCreateFlashcardAuto = (selectedText: string, sentenceContext?: string) => {
    const trimmed = selectedText.trim();
    if (!trimmed) return;

    let front = '';
    const back = trimmed;
    const ctx = sentenceContext?.trim() || '';

    if (ctx && ctx.includes(trimmed) && ctx.length > trimmed.length + 5) {
      front = ctx.replace(trimmed, `{{c1::${trimmed}}}`);
    } else {
      front = `Quanto a **${material.theme}** (${material.focus}): {{c1::${trimmed}}}`;
    }

    const newCard: FlashcardItem = {
      id: '',
      front,
      back,
      comment: `Fonte: Resumo Oficial - ${material.title} (${material.specialty} â€¢ ${material.theme})`,
      specialty: material.specialty || 'ClÃ­nica MÃ©dica',
      theme: material.theme || 'Geral',
      focus: material.focus || material.theme || 'Geral',
      deckId: 'deck-padrao',
      priority: 'essential',
      tags: [
        material.specialty?.toLowerCase().replace(/\s+/g, '-'),
        material.theme?.toLowerCase().replace(/\s+/g, '-'),
        'auto-resumo'
      ].filter(Boolean) as string[],
      createdAt: new Date().toISOString()
    };

    const savedCard = flashcardsService.saveNewFlashcard(newCard, user?.id);

    const newHighlight: StudyHighlight = {
      id: `hl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      materialId: material.id,
      userId: user?.id,
      textQuote: trimmed,
      color: 'purple',
      style: 'highlight',
      note: `âš¡ Flashcard criado: "${trimmed}"`,
      createdAt: new Date().toISOString()
    };
    const updated = studyAnnotationsService.addHighlight(
      material.id,
      newHighlight,
      user?.id
    );
    setHighlights(updated);

    setActiveSelection(null);
    window.getSelection()?.removeAllRanges();

    setToastAction({
      message: 'Salvo em CartÃµes Originais â†’ Baralho PadrÃ£o!',
      actionLabel: 'Personalizar',
      onAction: () => {
        setDrawerPrefill({
          cardId: savedCard.id,
          front: savedCard.front,
          back: savedCard.back,
          specialty: savedCard.specialty,
          tema: savedCard.theme,
          foco: savedCard.focus,
          comment: savedCard.comment
        });
        setIsAddCardDrawerOpen(true);
      }
    });
  };

  // Abre o drawer completo com os campos do flashcard pre-preenchidos
  const handleOpenFlashcardDrawerForSelection = (selectedText: string, sentenceContext?: string) => {
    const trimmed = selectedText.trim();
    if (!trimmed) return;

    let front = '';
    const ctx = sentenceContext?.trim() || '';
    if (ctx && ctx.includes(trimmed) && ctx.length > trimmed.length + 5) {
      front = ctx.replace(trimmed, `{{c1::${trimmed}}}`);
    } else {
      front = `Quanto a **${material.theme}** (${material.focus}): {{c1::${trimmed}}}`;
    }

    setDrawerPrefill({
      cardId: undefined,
      front,
      back: trimmed,
      specialty: material.specialty || 'ClÃ­nica MÃ©dica',
      tema: material.theme || 'Geral',
      foco: material.focus || material.theme || 'Geral',
      comment: `Fonte: Resumo Oficial - ${material.title}`
    });
    setIsAddCardDrawerOpen(true);
    setActiveSelection(null);
    window.getSelection()?.removeAllRanges();
  };

  const handleCreateFlashcardFromHighlight = (hl: StudyHighlight) => {
    handleCreateFlashcardAuto(hl.textQuote, hl.note ? `${hl.textQuote}. ${hl.note}` : undefined);
  };

  const handleOpenHighlightDetail = (hl: StudyHighlight, e: React.MouseEvent) => {
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setActiveEditingHighlight({ highlight: hl, anchorRect: rect });
  };

  const handleUpdateHighlight = (id: string, updates: Partial<StudyHighlight>) => {
    const updated = studyAnnotationsService.updateHighlight(
      material.id,
      id,
      updates,
      user?.id
    );
    setHighlights(updated);
    if (activeEditingHighlight && activeEditingHighlight.highlight.id === id) {
      setActiveEditingHighlight((prev) =>
        prev ? { ...prev, highlight: { ...prev.highlight, ...updates } } : null
      );
    }
  };

  const handleRemoveHighlight = (id: string) => {
    const updated = studyAnnotationsService.removeHighlight(material.id, id, user?.id);
    setHighlights(updated);
    setActiveEditingHighlight(null);
  };

  const handleClearAllHighlights = () => {
    highlights.forEach((h) => studyAnnotationsService.removeHighlight(material.id, h.id, user?.id));
    setHighlights([]);
    setActiveEditingHighlight(null);
    showToast('Todos os destaques foram limpos');
  };

  const toggleRevealCloze = (clozeId: string) => {
    setRevealedClozeIds((prev) => {
      const next = new Set(prev);
      if (next.has(clozeId)) {
        next.delete(clozeId);
      } else {
        next.add(clozeId);
      }
      return next;
    });
  };

  // Formatador de expressÃµes matemÃ¡ticas e clÃ­nicas (LaTeX -> SÃ­mbolos UTF-8 limpos)
  const formatMedicalMath = (raw: string): string => {
    if (!raw) return '';
    let text = raw;

    // Remove marcadores de bloco $$ ou inline $ se presentes
    text = text.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '');

    // Desempacota recursivamente todas as tags \mathbf{...}, \textbf{...}, \mathrm{...}, \mathit{...}, \text{...}
    while (/\\(?:mathbf|textbf|mathrm|mathit|text)\{([^{}]*)\}/.test(text)) {
      text = text.replace(/\\(?:mathbf|textbf|mathrm|mathit|text)\{([^{}]*)\}/g, '$1');
    }

    // Desempacota recursivamente fraÃ§Ãµes \frac{num}{den} com suporte a chaves aninhadas
    while (/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/.test(text)) {
      text = text.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '($1 / $2)');
    }

    // Limpeza de operadores e sÃ­mbolos matemÃ¡ticos (suporta barras simples ou duplas)
    text = text
      .replace(/\\{1,2}(?:le|leq)\b/g, 'â‰¤')
      .replace(/\\{1,2}(?:ge|geq)\b/g, 'â‰¥')
      .replace(/\\{1,2}approx\b/g, 'â‰ˆ')
      .replace(/\\{1,2}(?:to|rightarrow)\b/g, 'â†’')
      .replace(/\\{1,2}(?:implies|Longrightarrow|Rightarrow)\b/g, ' âŸ¹ ')
      .replace(/\\{1,2}(?:iff|Longleftrightarrow|Leftrightarrow)\b/g, ' âŸº ')
      .replace(/\\{1,2}(?:quad|qquad)\b/g, '   ')
      .replace(/\\{1,2}lor\b/g, ' ou ')
      .replace(/\\{1,2}land\b/g, ' e ')
      .replace(/\{,\}/g, ',')
      .replace(/\\{1,2}cdot\b/g, 'Â·')
      .replace(/\\{1,2}neq\b/g, 'â‰ ')
      .replace(/\\{1,2}infty\b/g, 'âˆž')
      .replace(/\\{1,2}Delta\b/g, 'Î”')
      .replace(/\\{1,2}left[([{|.]/g, '')
      .replace(/\\{1,2}right[)\]}|.]/g, '')
      .replace(/\\{1,2}downarrow\b/g, 'â†“')
      .replace(/\\{1,2}uparrow\b/g, 'â†‘')
      .replace(/\\{1,2}pm\b/g, 'Â±')
      .replace(/\\{1,2}times\b/g, 'Ã—')
      .replace(/\\{1,2}mu\b/g, 'Âµ')
      .replace(/\\{1,2}%/g, '%')
      .replace(/\^?\\{1,2}circ\s*C?\b/g, 'Â°C')
      .replace(/\\{1,2}circ\b/g, 'Â°')
      .replace(/\\{1,2}begin\{cases\}/g, '')
      .replace(/\\{1,2}end\{cases\}/g, '')
      .replace(/\\\\/g, '   â€¢   ')
      .replace(/\\{1,2},/g, ' ')
      .replace(/_\{?(\d+)\}?/g, (_, d) => {
        const subs: Record<string, string> = {
          '0': 'â‚€', '1': 'â‚', '2': 'â‚‚', '3': 'â‚ƒ', '4': 'â‚„',
          '5': 'â‚…', '6': 'â‚†', '7': 'â‚‡', '8': 'â‚ˆ', '9': 'â‚‰'
        };
        return d.split('').map((c: string) => subs[c] || c).join('');
      })
      .replace(/\^\{?(\d+)\}?/g, (_, d) => {
        const sups: Record<string, string> = {
          '0': 'â°', '1': 'Â¹', '2': 'Â²', '3': 'Â³', '4': 'â´',
          '5': 'âµ', '6': 'â¶', '7': 'â·', '8': 'â¸', '9': 'â¹'
        };
        return d.split('').map((c: string) => sups[c] || c).join('');
      })
      .replace(/\$([^$]+)\$/g, '$1')
      .replace(/\$/g, '')
      .replace(/<br\s*\/?>/gi, ' ');

    return text.trim();
  };

  // Localiza a melhor ocorrencia de um termo baseando-se no contexto imediato (prefixo e sufixo)
  const findBestOccurrenceIndex = (
    haystack: string,
    needle: string,
    prefix?: string,
    suffix?: string
  ): number => {
    if (!haystack || !needle) return -1;
    const lowerHaystack = haystack.toLowerCase();
    const lowerNeedle = needle.toLowerCase();
    let bestIdx = -1;
    let bestScore = -1;

    let pos = lowerHaystack.indexOf(lowerNeedle);
    while (pos !== -1) {
      let score = 1;

      if (prefix) {
        const pLen = Math.min(prefix.length, 30);
        const expectedPrefix = prefix.slice(-pLen).toLowerCase();
        const actualPrefix = haystack.substring(Math.max(0, pos - pLen), pos).toLowerCase();
        if (actualPrefix === expectedPrefix) {
          score += 20;
        } else if (actualPrefix.endsWith(expectedPrefix) || expectedPrefix.endsWith(actualPrefix)) {
          score += 10;
        } else if (actualPrefix.slice(-5) === expectedPrefix.slice(-5)) {
          score += 5;
        }
      }

      if (suffix) {
        const sLen = Math.min(suffix.length, 30);
        const expectedSuffix = suffix.slice(0, sLen).toLowerCase();
        const actualSuffix = haystack.substring(pos + needle.length, pos + needle.length + sLen).toLowerCase();
        if (actualSuffix === expectedSuffix) {
          score += 20;
        } else if (actualSuffix.startsWith(expectedSuffix) || expectedSuffix.startsWith(actualSuffix)) {
          score += 10;
        } else if (actualSuffix.slice(0, 5) === expectedSuffix.slice(0, 5)) {
          score += 5;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestIdx = pos;
      }

      pos = lowerHaystack.indexOf(lowerNeedle, pos + 1);
    }

    if ((prefix || suffix) && bestScore < 5) {
      return -1;
    }

    return bestIdx;
  };

  // Aplica marcacoes de grifos do estudante (EXATAMENTE UMA VEZ POR DESTAQUE) e tooltips do glossario medico
  const applyHighlightsAndGlossary = (
    textSegment: string,
    contextKey: string,
    consumedIds: Set<string>
  ): React.ReactNode => {
    if (!textSegment) return null;

    const sortedHighlights = [...highlights].sort(
      (a, b) => b.textQuote.length - a.textQuote.length
    );

    for (const hl of sortedHighlights) {
      if (!hl.textQuote || consumedIds.has(hl.id)) continue;
      const quote = hl.textQuote;
      const idx = findBestOccurrenceIndex(textSegment, quote, hl.prefix, hl.suffix);

      if (idx !== -1) {
        consumedIds.add(hl.id);

        const before = textSegment.slice(0, idx);
        const matched = textSegment.slice(idx, idx + quote.length);
        const after = textSegment.slice(idx + quote.length);
        const config = HIGHLIGHTER_COLORS[hl.color] || HIGHLIGHTER_COLORS.yellow;

        if (hl.style === 'strikethrough' || (hl.style as string) === 'strike') {
          return (
            <React.Fragment key={`${contextKey}-hl-${hl.id}`}>
              {applyHighlightsAndGlossary(before, `${contextKey}-b`, consumedIds)}
              <span
                data-highlight-id={hl.id}
                onClick={(e) => handleOpenHighlightDetail(hl, e)}
                title={hl.note ? `Nota: ${hl.note}` : 'Tachado (Clique para remover/editar)'}
                className="cursor-pointer line-through decoration-rose-500/80 dark:decoration-rose-400 decoration-[2.5px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 font-medium px-0.5 rounded transition-all hover:bg-rose-500/10"
              >
                {matched}
                {hl.note && (
                  <span className="ml-1 inline-flex items-center text-[10px] text-amber-500 font-bold select-none" title={`Nota: ${hl.note}`}>
                    ðŸ“
                  </span>
                )}
              </span>
              {applyHighlightsAndGlossary(after, `${contextKey}-a`, consumedIds)}
            </React.Fragment>
          );
        }

        if (hl.style === 'underline') {
          return (
            <React.Fragment key={`${contextKey}-hl-${hl.id}`}>
              {applyHighlightsAndGlossary(before, `${contextKey}-b`, consumedIds)}
              <span
                data-highlight-id={hl.id}
                onClick={(e) => handleOpenHighlightDetail(hl, e)}
                style={{ textDecorationColor: config.borderHex || config.hex }}
                title={hl.note ? `Nota: ${hl.note}` : `${config.name} - Sublinhado (Clique para remover/editar)`}
                className="cursor-pointer underline decoration-[2.5px] font-medium px-0.5 rounded transition-all hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
              >
                {matched}
                {hl.note && (
                  <span className="ml-1 inline-flex items-center text-[10px] text-amber-500 font-bold select-none" title={`Nota: ${hl.note}`}>
                    ðŸ“
                  </span>
                )}
              </span>
              {applyHighlightsAndGlossary(after, `${contextKey}-a`, consumedIds)}
            </React.Fragment>
          );
        }

        return (
          <React.Fragment key={`${contextKey}-hl-${hl.id}`}>
            {applyHighlightsAndGlossary(before, `${contextKey}-b`, consumedIds)}
            <mark
              data-highlight-id={hl.id}
              onClick={(e) => handleOpenHighlightDetail(hl, e)}
              style={{
                backgroundColor: config.hex,
                borderBottomColor: config.borderHex
              }}
              className="cursor-pointer px-1 py-0.5 rounded-md transition-all hover:opacity-85 text-black font-semibold border-b-2"
              title={hl.note ? `Nota: ${hl.note}` : `${config.name} (Clique para remover/editar)`}
            >
              {matched}
              {hl.note && (
                <span
                  className="ml-1 inline-flex items-center text-[10px] text-black font-bold select-none"
                  title={`Nota: ${hl.note}`}
                >
                  ðŸ“
                </span>
              )}
            </mark>
            {applyHighlightsAndGlossary(after, `${contextKey}-a`, consumedIds)}
          </React.Fragment>
        );
      }
    }

    const glossaryKeys = Object.keys(MEDICAL_GLOSSARY);
    for (const gKey of glossaryKeys) {
      const regex = new RegExp(`\\b(${gKey.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')})\\b`, 'i');
      const match = textSegment.match(regex);
      if (match && match.index !== undefined) {
        const start = match.index;
        const matched = match[0];
        const before = textSegment.slice(0, start);
        const after = textSegment.slice(start + matched.length);
        const entry = MEDICAL_GLOSSARY[gKey];

        return (
          <React.Fragment key={`${contextKey}-g-${gKey}-${start}`}>
            {applyHighlightsAndGlossary(before, `${contextKey}-gb`, consumedIds)}
            <MedicalGlossaryTooltip term={matched} entry={entry}>
              {matched}
            </MedicalGlossaryTooltip>
            {applyHighlightsAndGlossary(after, `${contextKey}-ga`, consumedIds)}
          </React.Fragment>
        );
      }
    }

    return textSegment;
  };

  let clozeCounter = 0;
  const renderInlineFormatting = (rawText: string, consumedIds: Set<string> = new Set()) => {
    const text = formatMedicalMath(rawText);

    // DivisÃ£o por negrito (**), itÃ¡lico (*), ou cÃ³digo inline (`)
    const regex = /(\*\*.*?\*\*|\*.*?\*|`.*?`)/g;
    const parts = text.split(regex);

    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        const innerText = part.slice(2, -2);
        clozeCounter++;
        const clozeId = `cloze_${clozeCounter}_${innerText.slice(0, 15)}`;

        if (isClozeMode) {
          const isRevealed = revealAllCloze || revealedClozeIds.has(clozeId);
          if (!isRevealed) {
            return (
              <button
                key={i}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleRevealCloze(clozeId);
                }}
                className="inline-block px-2 py-0.5 mx-0.5 rounded-md bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 blur-[3px] hover:blur-none active:blur-none transition-all duration-200 cursor-pointer text-zinc-800 dark:text-zinc-200 font-bold select-none text-xs"
                title="Modo Treino: Clique para revelar o termo"
              >
                {innerText}
              </button>
            );
          }

          return (
            <strong
              key={i}
              onClick={(e) => {
                e.stopPropagation();
                toggleRevealCloze(clozeId);
              }}
              className="font-bold text-amber-600 dark:text-amber-400 underline decoration-dotted underline-offset-2 cursor-pointer transition-colors"
              title="Clique para ocultar novamente"
            >
              {applyHighlightsAndGlossary(innerText, `cloze-${i}`, consumedIds)}
            </strong>
          );
        }

        return (
          <strong key={i} className="font-bold text-zinc-900 dark:text-zinc-100">
            {applyHighlightsAndGlossary(innerText, `strong-${i}`, consumedIds)}
          </strong>
        );
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
        return (
          <em key={i} className="italic text-zinc-800 dark:text-zinc-200">
            {applyHighlightsAndGlossary(part.slice(1, -1), `em-${i}`, consumedIds)}
          </em>
        );
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return (
          <code
            key={i}
            className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 font-mono text-[11px] text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return applyHighlightsAndGlossary(part, `part-${i}`, consumedIds);
    });
  };

  // Estado do carrossel interativo de Pontos-Chave das Provas
  const [activeKeyPointIndex, setActiveKeyPointIndex] = useState<number>(0);
  const [slideDirection, setSlideDirection] = useState<'left' | 'right'>('right');
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);

  const totalKeyPoints = material.keyPoints ? material.keyPoints.length : 0;

  const handlePrevKeyPoint = () => {
    if (totalKeyPoints <= 1) return;
    setSlideDirection('left');
    setActiveKeyPointIndex((prev) => (prev - 1 + totalKeyPoints) % totalKeyPoints);
  };

  const handleNextKeyPoint = () => {
    if (totalKeyPoints <= 1) return;
    setSlideDirection('right');
    setActiveKeyPointIndex((prev) => (prev + 1) % totalKeyPoints);
  };

  // NavegaÃ§Ã£o por teclado (Seta Esquerda / Seta Direita) em loop infinito
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (totalKeyPoints <= 1) return;
      if (e.key === 'ArrowLeft') {
        handlePrevKeyPoint();
      } else if (e.key === 'ArrowRight') {
        handleNextKeyPoint();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [totalKeyPoints]);

  // Renderizador do Carrossel de Pontos-Chave das Provas (Card central em foco com animaÃ§Ã£o suave, loop infinito)
  const renderKeyPointsCarousel = () => {
    if (!material.keyPoints || material.keyPoints.length === 0) return null;

    const prevIdx = (activeKeyPointIndex - 1 + totalKeyPoints) % totalKeyPoints;
    const currIdx = activeKeyPointIndex;
    const nextIdx = (activeKeyPointIndex + 1) % totalKeyPoints;

    return (
      <div className="my-10 p-5 sm:p-6 rounded-2xl bg-zinc-50/70 dark:bg-zinc-900/40 border border-zinc-200/90 dark:border-zinc-800 space-y-4">
        {/* Cabeçalho do Carrossel de Pontos-Chave */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-heading font-black text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
              PÃ©rolas de Alto Rendimento em Prova
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Regras de ouro e armadilhas cruciais das bancas examinadoras (use as setas â† / â†’ do teclado)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-zinc-500 dark:text-zinc-400 mr-1">
              {activeKeyPointIndex + 1} de {totalKeyPoints}
            </span>
            <button
              type="button"
              onClick={handlePrevKeyPoint}
              className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-all cursor-pointer shadow-xs active:scale-95"
              aria-label="Ponto-chave anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextKeyPoint}
              className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-all cursor-pointer shadow-xs active:scale-95"
              aria-label="PrÃ³ximo ponto-chave"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Carrossel em Loop Infinito: Card central em foco com transiÃ§Ã£o suave, anterior e prÃ³ximo nas laterais */}
        <div
          onTouchStart={(e) => {
            setTouchStartX(e.touches[0].clientX);
            setTouchStartY(e.touches[0].clientY);
          }}
          onTouchEnd={(e) => {
            if (touchStartX === null) return;
            const deltaX = e.changedTouches[0].clientX - touchStartX;
            const deltaY = touchStartY !== null ? e.changedTouches[0].clientY - touchStartY : 0;
            if (Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
              if (deltaX > 40) handlePrevKeyPoint();
              else if (deltaX < -40) handleNextKeyPoint();
            }
            setTouchStartX(null);
            setTouchStartY(null);
          }}
          className="flex items-stretch justify-center gap-3 sm:gap-4 md:gap-5 py-4 overflow-hidden relative select-none snap-x snap-mandatory"
        >
          {/* Card Anterior (ex.: Ãšltimo Card antes do Card 1 em loop) */}
          <div
            key={`prev-${prevIdx}`}
            onClick={handlePrevKeyPoint}
            className="hidden sm:flex flex-col justify-start shrink-0 w-[240px] md:w-[280px] lg:w-[320px] p-4 sm:p-5 rounded-2xl bg-white/50 dark:bg-[#121215]/50 border border-zinc-200/60 dark:border-zinc-800/60 scale-95 opacity-35 blur-[0.5px] hover:opacity-70 cursor-pointer transition-all duration-500 ease-out space-y-3 min-h-[170px]"
            title="Clique para ir ao card anterior"
          >
            <div
              className="w-6 h-6 rounded-full text-white font-black text-xs flex items-center justify-center shadow-xs opacity-80 shrink-0"
              style={{ backgroundColor: accentConfig.primaryHex }}
            >
              {prevIdx + 1}
            </div>
            <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed font-normal line-clamp-4">
              {renderInlineFormatting(material.keyPoints[prevIdx])}
            </p>
          </div>

          {/* Card Central em Foco com TransiÃ§Ã£o Suave e Cor do Tema */}
          <div
            key={`curr-${currIdx}`}
            className={`flex flex-col justify-start shrink-0 w-full max-w-[340px] sm:max-w-[420px] md:max-w-[480px] p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#121215] border-2 shadow-md scale-100 opacity-100 space-y-3 min-h-[180px] transition-all duration-500 ease-out animate-in fade-in ${slideDirection === 'right' ? 'slide-in-from-right-4' : 'slide-in-from-left-4'
              }`}
            style={{
              borderColor: accentConfig.primaryHex,
              boxShadow: `0 4px 14px -2px ${accentConfig.bgRgba}, 0 0 0 3px ${accentConfig.bgRgba}`
            }}
          >
            <div
              className="w-7 h-7 rounded-full text-white font-black text-xs flex items-center justify-center shadow-xs shrink-0"
              style={{ backgroundColor: accentConfig.primaryHex }}
            >
              {currIdx + 1}
            </div>

            <p className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed font-normal">
              {renderInlineFormatting(material.keyPoints[currIdx])}
            </p>
          </div>

          {/* PrÃ³ximo Card (ex.: Card 2 depois do Card 1 em loop) */}
          <div
            key={`next-${nextIdx}`}
            onClick={handleNextKeyPoint}
            className="hidden sm:flex flex-col justify-start shrink-0 w-[240px] md:w-[280px] lg:w-[320px] p-4 sm:p-5 rounded-2xl bg-white/50 dark:bg-[#121215]/50 border border-zinc-200/60 dark:border-zinc-800/60 scale-95 opacity-35 blur-[0.5px] hover:opacity-70 cursor-pointer transition-all duration-500 ease-out space-y-3 min-h-[170px]"
            title="Clique para ir ao prÃ³ximo card"
          >
            <div
              className="w-6 h-6 rounded-full text-white font-black text-xs flex items-center justify-center shadow-xs opacity-80 shrink-0"
              style={{ backgroundColor: accentConfig.primaryHex }}
            >
              {nextIdx + 1}
            </div>
            <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed font-normal line-clamp-4">
              {renderInlineFormatting(material.keyPoints[nextIdx])}
            </p>
          </div>
        </div>
      </div>
    );
  };

  // Renderizador principal de Markdown com substituiÃ§Ã£o por componentes nativos
  const renderMarkdownContent = (content: string) => {
    const consumedIds = new Set<string>();
    const lines = content.split(/\r?\n/);
    const elements: React.ReactNode[] = [];

    let inCodeBlock = false;
    let codeBlockLang = '';
    let codeBlockLines: string[] = [];

    let inTable = false;
    let tableRows: string[][] = [];
    let tableHeaders: string[] = [];
    let hasRenderedKeyPoints = false;

    let inMathBlock = false;
    let mathBlockLines: string[] = [];

    const flushTable = (key: string) => {
      if (inTable && tableHeaders.length > 0) {
        elements.push(
          <div
            key={`table-${key}`}
            className="my-6 overflow-x-auto rounded-2xl border border-zinc-200/90 dark:border-zinc-800 shadow-xs"
          >
            <table className="w-full text-left text-xs sm:text-sm border-collapse table-auto">
              <thead>
                <tr className="bg-zinc-100/90 dark:bg-zinc-900/90 border-b border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 font-bold">
                  {tableHeaders.map((th, idx) => (
                    <th key={idx} className="p-3.5 font-bold tracking-tight">
                      {renderInlineFormatting(th.trim())}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 bg-white dark:bg-[#121215]">
                {tableRows.map((tr, rIdx) => (
                  <tr
                    key={rIdx}
                    className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 transition-colors"
                  >
                    {tr.map((td, cIdx) => (
                      <td key={cIdx} className="p-3.5 text-zinc-700 dark:text-zinc-300 align-top leading-relaxed">
                        {renderInlineFormatting(td.trim())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        inTable = false;
        tableRows = [];
        tableHeaders = [];
      }
    };

    const flushCodeBlock = (key: string) => {
      const fullCode = codeBlockLines.join('\n').trim();
      const lang = codeBlockLang.toLowerCase();

      // InterceptaÃ§Ã£o por componentes nativos ricos integrados ao tema do site
      if (
        lang === 'clinical-scheme' ||
        lang === 'visual-scheme'
      ) {
        try {
          const schemeData = JSON.parse(fullCode);
          elements.push(
            <UniversalClinicalVisualScheme
              key={`clinical-scheme-${key}`}
              type={schemeData.type || 'bipolar'}
              title={schemeData.title || ''}
              subtitle={schemeData.subtitle}
              badge={schemeData.badge}
              data={schemeData}
            />
          );
        } catch (err) {
          console.error('[StudyMaterialReader] Erro ao decodificar clinical-scheme:', err);
        }
      } else if (
        lang === 'hpp-exam-stats' ||
        fullCode.includes('RecorrÃªncia TemÃ¡tica de Hemorragia PÃ³s-Parto') ||
        fullCode.includes('RecorrÃªncia TemÃ¡tica de HPP')
      ) {
        elements.push(<HppRecurrenceStatsCard key={`hpp-stats-${key}`} />);
      } else if (
        lang === 'hpp-four-ts' ||
        fullCode.includes('REGRA_DOS_4_TS') ||
        fullCode.includes('DIAGNOSTICO_4_TS')
      ) {
        elements.push(<HppFourTsCard key={`hpp-four-ts-${key}`} />);
      } else if (
        lang === 'hpp-golden-hour' ||
        fullCode.includes('FLUXO_GOLDEN_HOUR') ||
        fullCode.includes('ALGORITMO_GOLDEN_HOUR')
      ) {
        elements.push(<HppGoldenHourAlgorithmCard key={`hpp-golden-${key}`} />);
      } else if (
        lang === 'gem-stats-corionicidade' ||
        fullCode.includes('RecorrÃªncia TemÃ¡tica de ClassificaÃ§Ã£o e DiagnÃ³stico de Gemelares')
      ) {
        let parsedData: (NonNullable<React.ComponentProps<typeof UniversalRecurrenceStatsCard>['analytics']> & {
          donutSlices?: React.ComponentProps<typeof UniversalRecurrenceStatsCard>['slices'];
          items?: React.ComponentProps<typeof UniversalRecurrenceStatsCard>['slices'];
          totalQuestions?: number;
          focus?: string;
          title?: string;
        }) | null = null;
        try {
          const trimmed = fullCode.trim();
          if (trimmed.startsWith('{')) parsedData = JSON.parse(trimmed);
        } catch (e) {
          console.warn('[StudyMaterialReader] Erro ao decodificar JSON de gem-stats-corionicidade:', e);
        }

        if (material?.recurrenceStats) {
          elements.push(
            <UniversalRecurrenceStatsCard
              key={`universal-stats-${key}`}
              analytics={material.recurrenceStats}
              focusTitle={material.focus}
              onSelectSubfocus={handleNavigateToQuiz}
            />
          );
        } else if (parsedData && Array.isArray(parsedData.donutSlices || parsedData.items)) {
          elements.push(
            <UniversalRecurrenceStatsCard
              key={`universal-stats-${key}`}
              analytics={parsedData}
              slices={parsedData.donutSlices || parsedData.items}
              totalQuestions={parsedData.totalQuestions}
              focusTitle={material?.focus || parsedData.focus || parsedData.title}
              onSelectSubfocus={handleNavigateToQuiz}
            />
          );
        } else {
          elements.push(<GemelaridadeRecurrenceStatsCard key={`gem-cor-${key}`} topic="corionicidade" />);
        }
      } else if (
        lang === 'gem-stats-complicacoes' ||
        fullCode.includes('RecorrÃªncia TemÃ¡tica de ComplicaÃ§Ãµes da Gemelaridade')
      ) {
        let parsedData: (NonNullable<React.ComponentProps<typeof UniversalRecurrenceStatsCard>['analytics']> & {
          donutSlices?: React.ComponentProps<typeof UniversalRecurrenceStatsCard>['slices'];
          items?: React.ComponentProps<typeof UniversalRecurrenceStatsCard>['slices'];
          totalQuestions?: number;
          focus?: string;
          title?: string;
        }) | null = null;
        try {
          const trimmed = fullCode.trim();
          if (trimmed.startsWith('{')) parsedData = JSON.parse(trimmed);
        } catch (e) {
          console.warn('[StudyMaterialReader] Erro ao decodificar JSON de gem-stats-complicacoes:', e);
        }

        if (material?.recurrenceStats) {
          elements.push(
            <UniversalRecurrenceStatsCard
              key={`universal-stats-${key}`}
              analytics={material.recurrenceStats}
              focusTitle={material.focus}
              onSelectSubfocus={handleNavigateToQuiz}
            />
          );
        } else if (parsedData && Array.isArray(parsedData.donutSlices || parsedData.items)) {
          elements.push(
            <UniversalRecurrenceStatsCard
              key={`universal-stats-${key}`}
              analytics={parsedData}
              slices={parsedData.donutSlices || parsedData.items}
              totalQuestions={parsedData.totalQuestions}
              focusTitle={material?.focus || parsedData.focus || parsedData.title}
              onSelectSubfocus={handleNavigateToQuiz}
            />
          );
        } else {
          elements.push(<GemelaridadeRecurrenceStatsCard key={`gem-comp-${key}`} topic="complicacoes" />);
        }
      } else if (
        lang === 'gem-stats-stff' ||
        fullCode.includes('RecorrÃªncia TemÃ¡tica de SÃ­ndrome da TransfusÃ£o Feto-Fetal')
      ) {
        let parsedData: (NonNullable<React.ComponentProps<typeof UniversalRecurrenceStatsCard>['analytics']> & {
          donutSlices?: React.ComponentProps<typeof UniversalRecurrenceStatsCard>['slices'];
          items?: React.ComponentProps<typeof UniversalRecurrenceStatsCard>['slices'];
          totalQuestions?: number;
          focus?: string;
          title?: string;
        }) | null = null;
        try {
          const trimmed = fullCode.trim();
          if (trimmed.startsWith('{')) parsedData = JSON.parse(trimmed);
        } catch (e) {
          console.warn('[StudyMaterialReader] Erro ao decodificar JSON de gem-stats-stff:', e);
        }

        if (material?.recurrenceStats) {
          elements.push(
            <UniversalRecurrenceStatsCard
              key={`universal-stats-${key}`}
              analytics={material.recurrenceStats}
              focusTitle={material.focus}
              onSelectSubfocus={handleNavigateToQuiz}
            />
          );
        } else if (parsedData && Array.isArray(parsedData.donutSlices || parsedData.items)) {
          elements.push(
            <UniversalRecurrenceStatsCard
              key={`universal-stats-${key}`}
              analytics={parsedData}
              slices={parsedData.donutSlices || parsedData.items}
              totalQuestions={parsedData.totalQuestions}
              focusTitle={material?.focus || parsedData.focus || parsedData.title}
              onSelectSubfocus={handleNavigateToQuiz}
            />
          );
        } else {
          elements.push(<GemelaridadeRecurrenceStatsCard key={`gem-stff-${key}`} topic="stff" />);
        }
      } else if (
        lang === 'gem-stats-parto' ||
        fullCode.includes('RecorrÃªncia TemÃ¡tica de Parto em GestaÃ§Ã£o MÃºltipla')
      ) {
        let parsedData: (NonNullable<React.ComponentProps<typeof UniversalRecurrenceStatsCard>['analytics']> & {
          donutSlices?: React.ComponentProps<typeof UniversalRecurrenceStatsCard>['slices'];
          items?: React.ComponentProps<typeof UniversalRecurrenceStatsCard>['slices'];
          totalQuestions?: number;
          focus?: string;
          title?: string;
        }) | null = null;
        try {
          const trimmed = fullCode.trim();
          if (trimmed.startsWith('{')) parsedData = JSON.parse(trimmed);
        } catch (e) {
          console.warn('[StudyMaterialReader] Erro ao decodificar JSON de gem-stats-parto:', e);
        }

        if (material?.recurrenceStats) {
          elements.push(
            <UniversalRecurrenceStatsCard
              key={`universal-stats-${key}`}
              analytics={material.recurrenceStats}
              focusTitle={material.focus}
              onSelectSubfocus={handleNavigateToQuiz}
            />
          );
        } else if (parsedData && Array.isArray(parsedData.donutSlices || parsedData.items)) {
          elements.push(
            <UniversalRecurrenceStatsCard
              key={`universal-stats-${key}`}
              analytics={parsedData}
              slices={parsedData.donutSlices || parsedData.items}
              totalQuestions={parsedData.totalQuestions}
              focusTitle={material?.focus || parsedData.focus || parsedData.title}
              onSelectSubfocus={handleNavigateToQuiz}
            />
          );
        } else {
          elements.push(<GemelaridadeRecurrenceStatsCard key={`gem-parto-${key}`} topic="parto" />);
        }
      } else if (
        lang === 'exam-stats' ||
        fullCode.includes('RecorrÃªncia EstatÃ­stica em Provas') ||
        fullCode.includes('FrequÃªncia Relativa de CobranÃ§a')
      ) {
        let parsedData: (NonNullable<React.ComponentProps<typeof UniversalRecurrenceStatsCard>['analytics']> & {
          donutSlices?: React.ComponentProps<typeof UniversalRecurrenceStatsCard>['slices'];
          items?: React.ComponentProps<typeof ExamRecurrenceStatsCard>['data'];
          totalQuestions?: number;
          focus?: string;
          title?: string;
        }) | null = null;
        try {
          const trimmed = fullCode.trim();
          if (trimmed.startsWith('{')) {
            parsedData = JSON.parse(trimmed);
          }
        } catch (e) {
          console.warn('[StudyMaterialReader] Erro ao decodificar JSON de exam-stats:', e);
        }

        const rawSlices = parsedData?.donutSlices || (parsedData?.items as React.ComponentProps<typeof UniversalRecurrenceStatsCard>['slices'] | undefined);

        if (material?.recurrenceStats) {
          elements.push(
            <UniversalRecurrenceStatsCard
              key={`universal-stats-${key}`}
              analytics={material.recurrenceStats}
              focusTitle={material.focus}
              onSelectSubfocus={handleNavigateToQuiz}
            />
          );
        } else if (parsedData && Array.isArray(rawSlices) && rawSlices.length > 0) {
          elements.push(
            <UniversalRecurrenceStatsCard
              key={`universal-stats-${key}`}
              analytics={parsedData}
              slices={rawSlices}
              totalQuestions={parsedData.totalQuestions}
              focusTitle={material?.focus || parsedData.focus || parsedData.title}
              onSelectSubfocus={handleNavigateToQuiz}
            />
          );
        } else if (parsedData && Array.isArray(parsedData.items) && parsedData.items.length > 0) {
          elements.push(
            <ExamRecurrenceStatsCard
              key={`exam-stats-${key}`}
              data={parsedData.items}
              totalQuestions={parsedData.totalQuestions}
              title={parsedData.title}
            />
          );
        } else {
          // Se nÃ£o hÃ¡ dados vÃ¡lidos do censo, aponta como erro no resumo (tolerÃ¢ncia zero no plano canÃ´nico)
          elements.push(
            <ExamRecurrenceStatsCard key={`exam-stats-${key}`} data={[]} />
          );
        }
      } else if (
        lang === 'risk-factors' ||
        fullCode.includes('FATORES_RISCO') ||
        fullCode.includes('FATORES_PROTECAO')
      ) {
        elements.push(<RiskFactorsComparisonCard key={`risk-factors-${key}`} />);
      } else if (
        lang === 'topography-symptoms' ||
        fullCode.includes('LocalizaÃ§Ã£o do Mioma') ||
        fullCode.includes('Submucosos (FIGO 0, 1, 2)')
      ) {
        elements.push(<TopographicSymptomsCard key={`topography-${key}`} />);
      } else if (
        lang === 'diagnostic-pipeline' ||
        fullCode.includes('Suspeita ClÃ­nica de Mioma') ||
        fullCode.includes('EXAME INICIAL DE ESCOLHA')
      ) {
        elements.push(<DiagnosticPipelineCard key={`pipeline-${key}`} />);
      } else if (
        lang === 'degenerations' ||
        fullCode.includes('DegeneracaoHialina') ||
        fullCode.includes('DegeneracaoRubra')
      ) {
        elements.push(<DegenerationsCard key={`degenerations-${key}`} />);
      } else if (
        lang === 'treatment-algorithm' ||
        fullCode.includes('Inicio["Paciente com DiagnÃ³stico de Miomatose Uterina"]') ||
        fullCode.includes('CONTROLE_SANGRAMENTO')
      ) {
        elements.push(<TreatmentAlgorithmCard key={`treatment-${key}`} />);
      } else if (
        lang === 'lasmar-score' ||
        lang === 'stepw' ||
        fullCode.includes('STEPW') ||
        fullCode.includes('Lasmar')
      ) {
        elements.push(<LasmarStepwCard key={`stepw-${key}`} />);
      } else if (
        lang === 'figo' ||
        fullCode.includes('SEROSA UTERINA') ||
        fullCode.includes('CAVIDADE ENDOMETRIAL') ||
        fullCode.includes('ClassificaÃ§Ã£o FIGO')
      ) {
        elements.push(<FigoAnatomicalDiagram key={`figo-${key}`} />);
      } else if (lang === 'mermaid') {
        let diagramTitle = '';
        const titleMatch = fullCode.match(/title\s+["']?([^"'\n]+)["']?/i);
        if (titleMatch) {
          diagramTitle = titleMatch[1].trim();
        }
        elements.push(
          <MermaidDiagram
            key={`mermaid-${key}`}
            code={fullCode}
            title={diagramTitle || 'Esquema Visual de DecisÃ£o ClÃ­nica'}
          />
        );
      } else if (lang === 'diff-diagnosis') {
        interface DiffEntity {
          name?: string;
          period?: string;
          feverDuration?: string;
          uterineSigns?: string;
          lochia?: string;
          hallmark?: string;
          keyConduct?: string;
          criteria?: string[];
          conduct?: string;
        }
        let diffData: { title?: string; entities?: DiffEntity[] } | null = null;
        try {
          diffData = JSON.parse(fullCode.trim());
        } catch (e) {
          console.warn('[StudyMaterialReader] Erro ao decodificar JSON de diff-diagnosis:', e);
        }

        if (diffData && Array.isArray(diffData.entities)) {
          elements.push(
            <div
              key={`diff-${key}`}
              className="my-8 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#121215] overflow-hidden shadow-xs"
            >
              <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3 bg-zinc-50/60 dark:bg-zinc-900/50">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
                    style={{ backgroundColor: accentConfig.primaryHex }}
                  >
                    <Stethoscope className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-heading font-black text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                      {diffData.title || 'DiagnÃ³stico Diferencial Comparativo'}
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      CritÃ©rios discriminativos de prova e condutas homologadas
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-[var(--accent-subtle)] text-[var(--primary-color)] border border-[var(--accent-border)]">
                  Diferencial Canônico
                </span>
              </div>

              <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                {diffData.entities.map((ent: DiffEntity, idx: number) => (
                  <div
                    key={idx}
                    className="p-4 sm:p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40 flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 border-b border-zinc-200/60 dark:border-zinc-800/80 pb-2">
                        <span className="font-heading font-black text-sm text-zinc-900 dark:text-zinc-100">
                          {ent.name}
                        </span>
                        {ent.period && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-zinc-200/60 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            {ent.period}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        {ent.feverDuration && (
                          <div>
                            <strong className="text-zinc-800 dark:text-zinc-200">Curva TÃ©rmica:</strong> {ent.feverDuration}
                          </div>
                        )}
                        {ent.uterineSigns && (
                          <div>
                            <strong className="text-zinc-800 dark:text-zinc-200">Sinais Uterinos:</strong> {ent.uterineSigns}
                          </div>
                        )}
                        {ent.lochia && (
                          <div>
                            <strong className="text-zinc-800 dark:text-zinc-200">LÃ³quios:</strong> {ent.lochia}
                          </div>
                        )}
                        {ent.hallmark && (
                          <div className="pt-1 text-zinc-800 dark:text-zinc-200 font-medium">
                            <span className="text-amber-600 dark:text-amber-400 font-bold">Achado Cardinal: </span>
                            {ent.hallmark}
                          </div>
                        )}
                      </div>
                    </div>

                    {ent.keyConduct && (
                      <div className="pt-2 border-t border-zinc-200/60 dark:border-zinc-800/80 text-xs">
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block mb-0.5">
                          Conduta PadrÃ£o-Ouro
                        </span>
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200 leading-snug">
                          {ent.keyConduct}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        }
      } else if (lang === 'clinical-score') {
        interface ClinicalScoreParam {
          parameter?: string;
          normalRange?: string;
          alertTrigger?: string;
          clinicalMeaning?: string;
        }
        let scoreData: {
          title?: string;
          parameters?: ClinicalScoreParam[];
          actionThreshold?: {
            bundleProtocol?: string;
            triggerCondition?: string;
            mandatorySteps?: string[];
          };
        } | null = null;
        try {
          scoreData = JSON.parse(fullCode.trim());
        } catch (e) {
          console.warn('[StudyMaterialReader] Erro ao decodificar JSON de clinical-score:', e);
        }

        if (scoreData && Array.isArray(scoreData.parameters)) {
          elements.push(
            <div
              key={`score-${key}`}
              className="my-8 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#121215] overflow-hidden shadow-xs"
            >
              <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3 bg-zinc-50/60 dark:bg-zinc-900/50">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
                    style={{ backgroundColor: accentConfig.primaryHex }}
                  >
                    <HeartPulse className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-heading font-black text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                      {scoreData.title || 'Escore ClÃ­nico & Protocolo'}
                    </h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      CritÃ©rios de estratificaÃ§Ã£o e conduta imediata
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
                  Gatilho de Sepse
                </span>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                <div className="overflow-x-auto rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-zinc-100/80 dark:bg-zinc-900/80 border-b border-zinc-200/80 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 font-bold">
                        <th className="p-3">ParÃ¢metro</th>
                        <th className="p-3">Normalidade</th>
                        <th className="p-3">Gatilho de Alerta</th>
                        <th className="p-3">Significado ClÃ­nico</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 bg-white dark:bg-[#121215]">
                      {scoreData.parameters.map((param: ClinicalScoreParam, pIdx: number) => (
                        <tr key={pIdx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30 transition-colors">
                          <td className="p-3 font-bold text-zinc-900 dark:text-zinc-100">{param.parameter}</td>
                          <td className="p-3 text-zinc-600 dark:text-zinc-300">{param.normalRange}</td>
                          <td className="p-3 font-semibold text-rose-600 dark:text-rose-400">{param.alertTrigger}</td>
                          <td className="p-3 text-zinc-600 dark:text-zinc-400">{param.clinicalMeaning}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {scoreData.actionThreshold && (
                  <div className="p-4 sm:p-5 rounded-2xl border border-rose-500/30 bg-rose-500/5 space-y-3">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span className="font-heading font-black text-xs sm:text-sm text-rose-700 dark:text-rose-400">
                        {scoreData.actionThreshold.bundleProtocol || 'PROTOCOLO DE CONDUTA IMEDIATA'}
                      </span>
                    </div>
                    {scoreData.actionThreshold.triggerCondition && (
                      <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        {scoreData.actionThreshold.triggerCondition}
                      </p>
                    )}
                    {Array.isArray(scoreData.actionThreshold.mandatorySteps) && (
                      <ul className="text-xs space-y-1.5 text-zinc-700 dark:text-zinc-300 font-medium">
                        {scoreData.actionThreshold.mandatorySteps.map((step: string, sIdx: number) => (
                          <li key={sIdx} className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        }
      } else {
        elements.push(
          <div
            key={`code-${key}`}
            className="my-5 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800"
          >
            {lang && (
              <div className="bg-zinc-100 dark:bg-zinc-900 px-4 py-1.5 text-[11px] font-mono text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                {lang}
              </div>
            )}
            <pre className="p-4 bg-zinc-950 text-zinc-200 font-mono text-xs overflow-x-auto whitespace-pre leading-relaxed">
              <code>{fullCode}</code>
            </pre>
          </div>
        );
      }

      inCodeBlock = false;
      codeBlockLang = '';
      codeBlockLines = [];
    };

    const renderMathFormula = (rawMath: string, key: string) => {
      if (!rawMath) return;
      const mathContent = rawMath.startsWith('$$') && rawMath.endsWith('$$')
        ? rawMath.slice(2, -2).trim()
        : rawMath.replace(/^\$+/, '').replace(/\$+$/, '').trim();

      // Extrai lado esquerdo e fraÃ§Ã£o com suporte a chaves aninhadas (\text{...})
      const eqIdx = mathContent.indexOf('=');
      if (eqIdx !== -1 && mathContent.includes('\\frac')) {
        const leftRaw = mathContent.slice(0, eqIdx).trim();
        const rightRaw = mathContent.slice(eqIdx + 1).trim();

        // Regex que suporta chaves aninhadas no numerador e denominador
        const fracRegex = /\\frac\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}/;
        const match = rightRaw.match(fracRegex);
        if (match) {
          const leftSide = formatMedicalMath(leftRaw);
          const num = formatMedicalMath(match[1]);
          const den = formatMedicalMath(match[2]);

          elements.push(
            <div
              key={`math-${key}`}
              className="my-5 p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/90 dark:border-zinc-800 shadow-xs flex flex-col items-center justify-center text-center space-y-3 not-prose"
            >
              <div className="w-full overflow-x-auto no-scrollbar py-1">
                <div className="inline-flex items-center justify-center gap-2 sm:gap-4 font-heading font-black text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 whitespace-nowrap min-w-full">
                  <span className="text-zinc-800 dark:text-zinc-200">{leftSide}</span>
                  <span className="text-zinc-400 font-normal text-base">=</span>
                  <div className="inline-flex flex-col items-center">
                    <span className="px-4 pb-1.5 border-b-2 border-zinc-500 dark:border-zinc-400 text-zinc-900 dark:text-zinc-100 font-bold text-center">
                      {num}
                    </span>
                    <span className="px-4 pt-1.5 text-zinc-600 dark:text-zinc-400 font-semibold text-center text-xs">
                      {den}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
          return;
        }
      }

      // Suporte avanÃ§ado e flexÃ­vel a ambiente cases: \begin{cases} ... \end{cases}
      // Suporta \implies, \iff, \Longleftrightarrow, etc. com barras simples ou duplas
      const casesMatch = mathContent.match(/^(.*?)(?:\\{1,2}(?:implies|iff|Longrightarrow|Longleftrightarrow|Rightarrow|Leftrightarrow)|âŸ¹|âŸº)\s*\\{1,2}begin\{cases\}([\s\S]*?)\\{1,2}end\{cases\}\s*$/);
      if (casesMatch) {
        const entity = formatMedicalMath(casesMatch[1]);
        const operatorSymbol = mathContent.includes('iff') || mathContent.includes('âŸº') ? 'âŸº' : 'âŸ¹';
        const rawItems = casesMatch[2].split(/\\{2,4}/);
        const items = rawItems
          .map(it => formatMedicalMath(it).trim())
          .filter(it => it.length > 0);

        elements.push(
          <div
            key={`math-cases-${key}`}
            className="my-6 p-5 sm:p-6 rounded-2xl bg-zinc-50/80 dark:bg-zinc-900/60 border border-zinc-200/90 dark:border-zinc-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5 not-prose"
          >
            <div className="flex items-center gap-3 shrink-0">
              <div
                className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-xs font-heading font-black text-sm shrink-0"
                style={{ backgroundColor: accentConfig.primaryHex }}
              >
                Tx
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block">
                  DefiniÃ§Ã£o / Algoritmo CanÃ´nico
                </span>
                <span className="font-heading font-black text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                  {entity}
                </span>
              </div>
            </div>

            <div className="hidden md:flex items-center justify-center text-zinc-400 dark:text-zinc-500 text-xl font-bold px-2">
              {operatorSymbol}
            </div>

            <div className="flex-1 space-y-2.5 w-full">
              {items.map((itemText, i) => {
                const cleanText = itemText.replace(/^\d+[\.\)]\s*/, '');
                return (
                  <div
                    key={i}
                    className="flex items-start gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs"
                  >
                    <div
                      className="w-6 h-6 rounded-full flex items-center justify-center text-white font-black text-xs shrink-0 mt-0.5"
                      style={{ backgroundColor: accentConfig.primaryHex }}
                    >
                      {i + 1}
                    </div>
                    <span className="font-heading font-bold text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-snug">
                      {cleanText}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        );
        return;
      }

      // Bloco padrÃ£o de fÃ³rmula caso nÃ£o seja fraÃ§Ã£o nem cases
      const formatted = formatMedicalMath(mathContent);
      elements.push(
        <div
          key={`math-block-${key}`}
          className="my-4 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/90 dark:border-zinc-800 shadow-xs flex items-center justify-center text-center not-prose overflow-x-auto no-scrollbar"
        >
          <span className="font-heading font-black text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            {formatted}
          </span>
        </div>
      );
    };

    let inUnorderedList = false;
    let unorderedListItems: Array<{ text: string; level: number }> = [];

    let inOrderedList = false;
    let orderedListItems: string[] = [];

    const flushUnorderedList = (key: string) => {
      if (inUnorderedList && unorderedListItems.length > 0) {
        const items = [...unorderedListItems];
        elements.push(
          <div key={`ul-${key}`} className="my-3 space-y-2 not-prose">
            {items.map((item, idx) => {
              if (item.level === 0) {
                return (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 font-medium leading-relaxed pt-1"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0 mt-1.5 shadow-2xs"
                      style={{ backgroundColor: accentConfig.primaryHex }}
                    />
                    <div className="flex-1">{renderInlineFormatting(item.text, consumedIds)}</div>
                  </div>
                );
              }

              if (item.level === 1) {
                return (
                  <div
                    key={idx}
                    className="ml-5 sm:ml-6 pl-3 sm:pl-4 border-l-2 border-zinc-200 dark:border-zinc-700/60 my-1 flex items-start gap-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed"
                  >
                    <span className="text-zinc-400 dark:text-zinc-500 font-mono text-xs shrink-0 select-none mt-0.5">
                      â†³
                    </span>
                    <div className="flex-1">{renderInlineFormatting(item.text, consumedIds)}</div>
                  </div>
                );
              }

              // level >= 2
              return (
                <div
                  key={idx}
                  className="ml-9 sm:ml-11 pl-3 border-l-2 border-zinc-200/60 dark:border-zinc-800 my-0.5 flex items-start gap-2 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed"
                >
                  <span className="w-1.5 h-0.5 bg-zinc-400 dark:bg-zinc-500 shrink-0 mt-2" />
                  <div className="flex-1">{renderInlineFormatting(item.text, consumedIds)}</div>
                </div>
              );
            })}
          </div>
        );
        inUnorderedList = false;
        unorderedListItems = [];
      }
    };

    const flushOrderedList = (key: string) => {
      if (inOrderedList && orderedListItems.length > 0) {
        const items = [...orderedListItems];
        elements.push(
          <ol
            key={`ol-${key}`}
            className="my-3 space-y-2 list-decimal pl-5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed"
          >
            {items.map((item, idx) => (
              <li key={idx} className="pl-1">
                {renderInlineFormatting(item, consumedIds)}
              </li>
            ))}
          </ol>
        );
        inOrderedList = false;
        orderedListItems = [];
      }
    };

    const flushAllLists = (key: string) => {
      flushUnorderedList(key);
      flushOrderedList(key);
    };

    lines.forEach((line, index) => {
      const trimmed = line.trim();

      // DetecÃ§Ã£o de blocos de cÃ³digo (```)
      if (trimmed.startsWith('```')) {
        flushAllLists(`pre-cb-${index}`);
        if (inCodeBlock) {
          flushCodeBlock(`cb-${index}`);
        } else {
          if (inTable) flushTable(`pre-cb-${index}`);
          inCodeBlock = true;
          codeBlockLang = trimmed.slice(3).trim();
          codeBlockLines = [];
        }
        return;
      }

      if (inCodeBlock) {
        codeBlockLines.push(line);
        return;
      }

      // DetecÃ§Ã£o de blocos matemÃ¡ticos multilinha ($$)
      if (trimmed === '$$') {
        flushAllLists(`pre-mb-${index}`);
        if (inMathBlock) {
          const fullMath = mathBlockLines.join(' ').trim();
          renderMathFormula(fullMath, `mb-${index}`);
          inMathBlock = false;
          mathBlockLines = [];
        } else {
          if (inTable) flushTable(`pre-mb-${index}`);
          inMathBlock = true;
          mathBlockLines = [];
        }
        return;
      }

      if (inMathBlock) {
        mathBlockLines.push(line);
        return;
      }

      // DetecÃ§Ã£o de Imagens em Markdown: ![Alt](url)
      const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
      if (imgMatch) {
        flushAllLists(`pre-img-${index}`);
        if (inTable) flushTable(`pre-img-${index}`);
        const alt = imgMatch[1];
        const src = imgMatch[2];
        elements.push(
          <figure key={`img-${index}`} className="my-6 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              className="mx-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-md max-h-[500px] object-contain"
            />
            {alt && (
              <figcaption className="mt-2 text-xs text-zinc-500 dark:text-zinc-400 italic">
                {alt}
              </figcaption>
            )}
          </figure>
        );
        return;
      }

      // DetecÃ§Ã£o de Tabelas Markdown
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        flushAllLists(`pre-table-${index}`);
        const cols = trimmed.slice(1, -1).split('|');
        if (!inTable) {
          inTable = true;
          tableHeaders = cols;
        } else if (cols.some((c) => c.includes('---'))) {
          // Linha divisÃ³ria da tabela
        } else {
          tableRows.push(cols);
        }
        return;
      } else if (inTable) {
        flushTable(`flush-${index}`);
      }

      // DetecÃ§Ã£o de Bloco MatemÃ¡tico de FÃ³rmula em linha Ãºnica: $$...$$ ou fÃ³rmulas de fraÃ§Ã£o isoladas
      if (
        (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) ||
        (trimmed.includes('\\frac') && trimmed.includes('='))
      ) {
        flushAllLists(`pre-math-${index}`);
        if (inTable) flushTable(`pre-math-${index}`);
        renderMathFormula(trimmed, `math-${index}`);
        return;
      }

      // TÃ­tulos Markdown: Elimina repetiÃ§Ã£o do tÃ­tulo principal jÃ¡ presente no cabeÃ§alho do leitor
      if (trimmed.startsWith('# ')) {
        // Todo H1 no topo do markdown Ã© ignorado pois o cabeÃ§alho do componente jÃ¡ renderiza o H1 oficial
        return;
      } else if (trimmed.startsWith('## ')) {
        const rawTitle = trimmed.replace('## ', '').trim();
        const isReferencesSection =
          rawTitle.toLowerCase().includes('diretrizes') ||
          rawTitle.toLowerCase().includes('referencias') ||
          rawTitle.toLowerCase().includes('referÃªncias');

        // Se for a seÃ§Ã£o de referÃªncias e ainda nÃ£o renderizou os pontos-chave, insere o carrossel ANTES das referÃªncias!
        if (isReferencesSection && !hasRenderedKeyPoints) {
          flushAllLists(`pre-keypoints-${index}`);
          elements.push(
            <React.Fragment key={`keypoints-carousel-inline-${index}`}>
              {renderKeyPointsCarousel()}
            </React.Fragment>
          );
          hasRenderedKeyPoints = true;
        }

        flushAllLists(`pre-h2-${index}`);
        const sectionSlug = rawTitle
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');

        elements.push(
          <h2
            key={index}
            data-ink-block={sectionSlug} id={sectionSlug}
            className="text-lg sm:text-xl font-heading font-bold text-zinc-900 dark:text-zinc-100 mt-8 mb-3 flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800/80 pb-2 scroll-mt-28 md:scroll-mt-36"
          >
            <span
              className="w-1.5 h-4.5 rounded-full inline-block"
              style={{ backgroundColor: accentConfig.primaryHex }}
            />
            {renderInlineFormatting(rawTitle, consumedIds)}
          </h2>
        );
      } else if (trimmed.startsWith('### ')) {
        flushAllLists(`pre-h3-${index}`);
        elements.push(
          <h3
            key={index}
            className="text-base sm:text-lg font-heading font-semibold text-zinc-800 dark:text-zinc-200 mt-5 mb-2"
          >
            {renderInlineFormatting(trimmed.replace('### ', ''), consumedIds)}
          </h3>
        );
      } else if (trimmed.startsWith('> [!IMPORTANT]')) {
        flushAllLists(`pre-callout-${index}`);
        elements.push(
          <div
            key={index}
            className="my-4 p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 dark:bg-emerald-500/10 text-emerald-900 dark:text-emerald-300 text-xs sm:text-sm flex gap-3 items-start"
          >
            <BookOpen className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <div className="space-y-1">
              <strong className="block font-bold">AtualizaÃ§Ã£o de Diretriz Oficial</strong>
              <div>{renderInlineFormatting(trimmed.replace('> [!IMPORTANT]', '').trim(), consumedIds)}</div>
            </div>
          </div>
        );
      } else if (trimmed.startsWith('> [!WARNING]') || trimmed.startsWith('> [!CAUTION]')) {
        flushAllLists(`pre-callout-${index}`);
        elements.push(
          <div
            key={index}
            className="my-4 p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 dark:bg-rose-500/10 text-rose-900 dark:text-rose-300 text-xs sm:text-sm flex gap-3 items-start"
          >
            <AlertTriangle className="w-4 h-5 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
            <div className="space-y-1">
              <strong className="block font-bold">Ponto CrÃ­tico / Armadilha da Banca</strong>
              <div>{renderInlineFormatting(trimmed.replace(/> \[(?:!WARNING|!CAUTION)\]/, '').trim(), consumedIds)}</div>
            </div>
          </div>
        );
      } else if (trimmed.startsWith('> ')) {
        flushAllLists(`pre-quote-${index}`);
        elements.push(
          <blockquote
            key={index}
            className="my-3 pl-4 border-l-3 border-zinc-400 dark:border-zinc-600 text-zinc-600 dark:text-zinc-400 italic text-xs sm:text-sm"
          >
            {renderInlineFormatting(trimmed.replace('> ', ''), consumedIds)}
          </blockquote>
        );
      } else {
        // Listas com marcadores hierÃ¡rquicos (IndentaÃ§Ã£o)
        const ulMatch = line.match(/^(\s*)([\*\-])\s+(.+)$/);
        if (ulMatch) {
          flushOrderedList(`pre-ul-${index}`);
          inUnorderedList = true;
          const indentSpaces = ulMatch[1].replace(/\t/g, '  ').length;
          const level = indentSpaces >= 4 ? 2 : indentSpaces >= 2 ? 1 : 0;
          unorderedListItems.push({ text: ulMatch[3], level });
        } else if (/^\d+\.\s/.test(trimmed)) {
          flushUnorderedList(`pre-ol-${index}`);
          inOrderedList = true;
          orderedListItems.push(trimmed.replace(/^\d+\.\s/, ''));
        } else if (trimmed === '---') {
          flushAllLists(`pre-hr-${index}`);
          elements.push(<hr key={index} className="my-6 border-zinc-200 dark:border-zinc-800" />);
        } else if (trimmed.length > 0) {
          flushAllLists(`pre-p-${index}`);
          elements.push(
            <p
              key={index}
              className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 my-2.5 leading-relaxed"
            >
              {renderInlineFormatting(trimmed, consumedIds)}
            </p>
          );
        }
      }
    });

    flushAllLists('final');
    if (inCodeBlock) flushCodeBlock('final');
    if (inMathBlock && mathBlockLines.length > 0) {
      renderMathFormula(mathBlockLines.join(' ').trim(), 'math-final');
      inMathBlock = false;
      mathBlockLines = [];
    }
    if (inTable) flushTable('final');

    // Se o resumo nÃ£o possuÃ­a seÃ§Ã£o formal de referÃªncias, renderiza os pontos-chave aqui
    if (!hasRenderedKeyPoints) {
      elements.push(
        <React.Fragment key="keypoints-carousel-fallback">
          {renderKeyPointsCarousel()}
        </React.Fragment>
      );
    }

    return elements;
  };

  const sectionPills = useMemo(() => {
    if (!material.markdownContent) return [];
    const h2Lines = material.markdownContent
      .split(/\r?\n/)
      .filter((l) => l.trim().startsWith('## '));

    return h2Lines.map((l) => {
      const rawTitle = l.trim().replace('## ', '').trim();
      const slug = rawTitle
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const shortTitle = rawTitle.replace(/^[0-9.]+\s*/, '').replace(/^[^\w\s]+\s*/, '');
      return { rawTitle, slug, shortTitle };
    });
  }, [material.markdownContent]);

  // Scroll Spy com Observer ajustado para nÃ£o conflitar com a barra superior
  const [activeSectionSlug, setActiveSectionSlug] = useState<string>('');
  const [isMobileTocOpen, setIsMobileTocOpen] = useState<boolean>(false);

  useOverlayDismiss({
    isOpen: isMobileTocOpen,
    onClose: () => setIsMobileTocOpen(false)
  });
  const [readingProgress, setReadingProgress] = useState<number>(0);
  const pillRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  // CÃ¡lculo da barra de progresso de leitura
  useEffect(() => {
    const handleScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (total > 0) {
        setReadingProgress(Math.min(100, Math.max(0, (window.scrollY / total) * 100)));
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (sectionPills.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSectionSlug(entry.target.id);
          }
        });
      },
      { rootMargin: '-100px 0px -55% 0px' }
    );

    sectionPills.forEach((p) => {
      const el = document.getElementById(p.slug);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [sectionPills]);

  // AnimaÃ§Ã£o suave e automÃ¡tica para centralizar o botÃ£o ativo na barra de tÃ³picos sem precisar rolar manualmente
  useEffect(() => {
    if (activeSectionSlug && pillRefs.current[activeSectionSlug]) {
      pillRefs.current[activeSectionSlug]?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center'
      });
    }
  }, [activeSectionSlug]);

  const selectionColorClass = !isHighlighterActive
    ? 'selection:bg-zinc-200 dark:selection:bg-zinc-800'
    : activeMarkStyle === 'strikethrough'
      ? 'selection:bg-rose-200 dark:selection:bg-rose-950 selection:text-rose-950 dark:selection:text-rose-100'
      : activeMarkStyle === 'underline'
        ? 'selection:bg-sky-200 dark:selection:bg-sky-950 selection:text-sky-950 dark:selection:text-sky-100'
        : activeHighlighterColor === 'green'
          ? 'selection:bg-emerald-300 dark:selection:bg-emerald-400 selection:text-black dark:selection:text-black'
          : activeHighlighterColor === 'pink'
            ? 'selection:bg-pink-300 dark:selection:bg-pink-400 selection:text-black dark:selection:text-black'
            : activeHighlighterColor === 'blue'
              ? 'selection:bg-sky-300 dark:selection:bg-sky-400 selection:text-black dark:selection:text-black'
              : activeHighlighterColor === 'orange'
                ? 'selection:bg-orange-300 dark:selection:bg-orange-400 selection:text-black dark:selection:text-black'
                : activeHighlighterColor === 'purple'
                  ? 'selection:bg-purple-300 dark:selection:bg-purple-400 selection:text-black dark:selection:text-black'
                  : 'selection:bg-amber-300 dark:selection:bg-amber-400 selection:text-black dark:selection:text-black';

  return (
    <div className="space-y-6 w-full max-w-7xl mx-auto">
      {/* Barra Superior de AÃ§Ãµes */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <BackArrowButton
          onClick={onBack}
          title="Voltar para a lista"
          ariaLabel="Voltar para lista"
          variant="surface"
        />

        <div className="flex flex-wrap items-center gap-2">
          {/* Barra de Controle de Marca-Texto InstantÃ¢neo (Fluidez MÃ¡xima) */}
          <StudyHighlighterBar
            isHighlighterActive={isHighlighterActive}
            onToggleHighlighter={() => setIsHighlighterActive((prev) => !prev)}
            activeColor={activeHighlighterColor}
            onSelectColor={setActiveHighlighterColor}
            activeStyle={activeMarkStyle}
            onSelectStyle={setActiveMarkStyle}
            highlightsCount={highlights.length}
            onClearAllHighlights={handleClearAllHighlights}
          />

          {/* Modo Treino / OclusÃ£o Ativa */}
          <ClozeStudyToggle
            isClozeMode={isClozeMode}
            onToggleClozeMode={() => setIsClozeMode((prev) => !prev)}
            revealAll={revealAllCloze}
            onToggleRevealAll={() => setRevealAllCloze((prev) => !prev)}
          />

          {material.flashcardCount && material.flashcardCount > 0 ? (
            <Button
              type="button"
              size="xs"
              onClick={() => onPracticeFlashcards && onPracticeFlashcards(material)}
              className="text-white shadow-xs"
              style={{ backgroundColor: accentConfig.primaryHex }}
              leftIcon={<Play className="w-3.5 h-3.5 fill-current" />}
            >
              Praticar {material.flashcardCount} Flashcards
            </Button>
          ) : null}
        </div>
      </div>

      {/* Cabeçalho do Material Limpo (Largura total harmonizada com o restante do site) */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="secondary" size="sm">
            {material.specialty}
          </Badge>
          <span className="text-zinc-400">â€¢</span>
          <span className="text-zinc-500 dark:text-zinc-400 font-medium">{material.theme}</span>
          {material.guidelineBadge && (
            <>
              <span className="text-zinc-400">â€¢</span>
              <Badge variant="success" size="sm" className="gap-1 font-bold">
                <CheckCircle2 className="w-3 h-3" />
                {material.guidelineBadge}
              </Badge>
            </>
          )}
        </div>

        <h1 className="text-xl sm:text-2xl lg:text-3xl font-heading font-black tracking-tight text-zinc-900 dark:text-zinc-100">
          {material.title}
        </h1>

        <div className="flex items-center gap-4 text-[11px] text-zinc-500 dark:text-zinc-400 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
          <span className="flex items-center gap-1.5 font-medium">
            <Clock className="w-3.5 h-3.5" />
            {material.readTimeMinutes} min de leitura
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <Calendar className="w-3.5 h-3.5" />
            Atualizado {material.lastUpdatedYear}
          </span>
        </div>
      </div>

      {/* Barra de Progresso Fina no Topo */}
      <div
        className="fixed top-0 left-0 right-0 h-1 bg-amber-500 z-50 transition-all duration-75 pointer-events-none"
        style={{ width: `${readingProgress}%` }}
      />

      {/* Barra de NavegaÃ§Ã£o RÃ¡pida Sticky com Scroll Spy (Desktop/Tablet) */}
      {sectionPills.length > 0 && (
        <div className="hidden md:block sticky top-[calc(4rem+env(safe-area-inset-top,0px))] z-20 p-2 sm:p-2.5 rounded-none bg-white/95 dark:bg-[#121215]/95 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800/80 shadow-xs transition-all">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {sectionPills.map((pill) => {
              const isActive = activeSectionSlug === pill.slug;
              return (
                <a
                  key={pill.slug}
                  ref={(el) => {
                    pillRefs.current[pill.slug] = el;
                  }}
                  href={`#${pill.slug}`}
                  onClick={() => setActiveSectionSlug(pill.slug)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap transition-all duration-200 border shrink-0 ${isActive
                    ? 'text-white shadow-xs'
                    : 'bg-zinc-100/80 dark:bg-zinc-900/80 text-zinc-700 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  style={
                    isActive
                      ? {
                        backgroundColor: accentConfig.primaryHex,
                        borderColor: accentConfig.primaryHex
                      }
                      : {}
                  }
                >
                  {pill.shortTitle}
                </a>
              );
            })}
          </div>
        </div>
      )}

      {/* BotÃ£o Flutuante do SumÃ¡rio ClÃ­nico para Telas Mobile (acima da barra inferior com safe-area) */}
      {sectionPills.length > 0 && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-4 z-40 md:hidden">
          <button
            type="button"
            onClick={() => setIsMobileTocOpen(true)}
            className="min-h-[42px] flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold text-white shadow-xl active:scale-95 transition-all cursor-pointer touch-manipulation border border-white/20"
            style={{
              backgroundColor: accentConfig.primaryHex,
              color: accentConfig.primaryContrastHex
            }}
          >
            <BookOpen className="w-4 h-4" />
            <span>SumÃ¡rio ({sectionPills.length})</span>
          </button>
        </div>
      )}

      {/* Bottom Sheet do SumÃ¡rio ClÃ­nico para Telas Mobile */}
      {isMobileTocOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex flex-col justify-end md:hidden animate-in fade-in"
          onClick={() => setIsMobileTocOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#121215] rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] max-h-[75dvh] overflow-y-auto overscroll-contain space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-zinc-200 dark:border-zinc-800">
              <span className="font-heading font-black text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                <span>NavegaÃ§Ã£o no Resumo</span>
              </span>
              <button
                type="button"
                onClick={() => setIsMobileTocOpen(false)}
                className="w-10 h-10 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                aria-label="Fechar sumário"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-1.5 pt-1">
              {sectionPills.map((pill) => {
                const isActive = activeSectionSlug === pill.slug;
                return (
                  <a
                    key={pill.slug}
                    href={`#${pill.slug}`}
                    onClick={() => {
                      setActiveSectionSlug(pill.slug);
                      setIsMobileTocOpen(false);
                    }}
                    className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-bold transition-all min-h-[44px] ${isActive
                        ? 'text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                      }`}
                    style={
                      isActive
                        ? {
                          backgroundColor: accentConfig.primaryHex,
                          color: accentConfig.primaryContrastHex
                        }
                        : {}
                    }
                  >
                    <span>{pill.shortTitle}</span>
                    <ChevronRight className="w-4 h-4 opacity-70" />
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Corpo Formatado do Material (Largura total expandida e confortÃ¡vel no mobile) */}
      <article
        ref={articleRef}
        onMouseUp={handleArticleMouseUp}
        onTouchEnd={() => {
          window.setTimeout(() => handleArticleMouseUp(), 60);
        }}
        className={`p-4 sm:p-8 rounded-2xl sm:rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 shadow-xs prose prose-zinc dark:prose-invert max-w-none relative isolate overflow-hidden ${selectionColorClass}`}
      >
        <StudyInkLayer content={`material:${material.id}`} />
        {renderMarkdownContent(material.markdownContent)}
      </article>

      {/* Rodapé de Ação */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800/80 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            Fixar este conteÃºdo na memÃ³ria
          </h4>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Pratique os cartÃµes de repetiÃ§Ã£o espaÃ§ada derivados deste resumo clÃ­nico.
          </p>
        </div>

        {material.flashcardCount && material.flashcardCount > 0 ? (
          <button
            type="button"
            onClick={() => onPracticeFlashcards && onPracticeFlashcards(material)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-xs cursor-pointer hover:opacity-95 transition-all"
            style={{ backgroundColor: accentConfig.primaryHex }}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Iniciar PrÃ¡tica de Flashcards</span>
          </button>
        ) : null}
      </div>

      {/* Barra Flutuante de MarcaÃ§Ã£o de Texto */}
      {activeEditingHighlight && (
        <HighlightDetailPopover
          highlight={activeEditingHighlight.highlight}
          anchorRect={activeEditingHighlight.anchorRect}
          onUpdate={handleUpdateHighlight}
          onRemove={handleRemoveHighlight}
          onClose={() => setActiveEditingHighlight(null)}
          onCreateFlashcard={handleCreateFlashcardFromHighlight}
        />
      )}

      {/* Painel Flutuante de Selecao de Texto */}
      {activeSelection && (
        <StudySelectionFloatingMenu
          selectedText={activeSelection.text}
          sentenceContext={activeSelection.sentenceContext}
          anchorRect={activeSelection.anchorRect}
          activeColor={activeHighlighterColor}
          onHighlight={handleApplyHighlightFromSelection}
          onCreateFlashcardAuto={handleCreateFlashcardAuto}
          onOpenFlashcardDrawer={handleOpenFlashcardDrawerForSelection}
          onClose={() => setActiveSelection(null)}
        />
      )}

      {/* Drawer Central de Flashcard Pre-Preenchido */}
      <AddFlashcardDrawer
        isOpen={isAddCardDrawerOpen}
        onClose={() => setIsAddCardDrawerOpen(false)}
        onCardSaved={(_savedCard, deckName) => {
          showToast(`Salvo em CartÃµes Originais â†’ ${deckName || 'Baralho PadrÃ£o'}!`);
        }}
        editingCardId={drawerPrefill.cardId}
        initialFront={drawerPrefill.front}
        initialBack={drawerPrefill.back}
        initialSpecialty={drawerPrefill.specialty}
        initialTema={drawerPrefill.tema}
        initialFoco={drawerPrefill.foco}
        initialComment={drawerPrefill.comment}
      />

      {/* Caderno Lateral de Destaques & AnotaÃ§Ãµes */}


      {/* Toast Flutuante (acima da barra inferior mobile) */}
      {(toastMessage || toastAction) && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 inset-x-3 sm:inset-x-auto sm:right-6 z-50 flex flex-wrap items-center justify-between sm:justify-start gap-2.5 sm:gap-3 px-4 py-2.5 rounded-2xl bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-2xl text-xs font-bold animate-in fade-in slide-in-from-bottom-2">
          <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toastAction ? toastAction.message : toastMessage}</span>
          {toastAction?.actionLabel && toastAction?.onAction && (
            <button
              type="button"
              onClick={() => {
                toastAction.onAction?.();
                setToastAction(null);
              }}
              className="ml-2 px-2.5 py-1 rounded-lg bg-white/20 dark:bg-zinc-900/20 hover:bg-white/30 dark:hover:bg-zinc-900/30 text-white dark:text-zinc-900 font-extrabold text-[11px] cursor-pointer transition-colors"
            >
              {toastAction.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
