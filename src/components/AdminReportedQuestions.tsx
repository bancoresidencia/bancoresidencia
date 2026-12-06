'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  ShieldCheck,
  Layers,
  Eye,
  Edit3,
  X,
  UserCheck,
  GraduationCap,
  ImagePlus,
  Trash2
} from 'lucide-react';
import { QuestionReport, ReportStatus, QuestionOption, Question } from '@/types';
import {
  fetchReportedQuestionsForAdmin,
  updateQuestionReportStatus
} from '@/services/questionService';
import { useTheme } from '@/context/ThemeContext';
import { renderFormattedMedicalText } from '@/utils/textSanitizer';

interface StagingState {
  reportId: string;
  questionId: string;
  newLetter: string;
  statement: string;
  especialidade: string;
  tema: string;
  foco: string;
  images: string[];
  imageUrlInput: string;
  isUploadingImage: boolean;
  commentary: string;
  options: QuestionOption[];
  isGenerating: boolean;
  isAiGenerated?: boolean;
  provider?: string;
  activeTab: 'preview' | 'edit';
  error?: string | null;
}

const renderFormattedText = (text: string | null | undefined) => {
  return renderFormattedMedicalText(text, { boldColorClass: 'font-bold text-zinc-900 dark:text-white' });
};

export const AdminReportedQuestions: React.FC = () => {
  const { accentConfig } = useTheme();

  const [reports, setReports] = useState<QuestionReport[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedStatusTab, setSelectedStatusTab] = useState<string>('pending');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  // Estado de Curadoria e Homologação de Gabarito com Prévia
  const [staging, setStaging] = useState<StagingState | null>(null);
  const [isSavingStaging, setIsSavingStaging] = useState<boolean>(false);

  const loadReports = async () => {
    setIsLoading(true);
    try {
      const data = await fetchReportedQuestionsForAdmin('all');
      setReports(data);
    } catch (err) {
      console.error('Erro ao buscar reports:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  // Contadores para KPIs
  const counts = useMemo(() => {
    const total = reports.length;
    const pending = reports.filter((r) => r.status === 'pending').length;
    const inProgress = reports.filter((r) => r.status === 'in_progress').length;
    const resolved = reports.filter((r) => r.status === 'resolved').length;
    const dismissed = reports.filter((r) => r.status === 'dismissed').length;
    return { total, pending, inProgress, resolved, dismissed };
  }, [reports]);

  // Contagem de recorrência por questão (reportes abertos e totais)
  const reportCountByQuestion = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of reports) {
      if (r.status === 'pending' || r.status === 'in_progress') {
        map.set(r.questionId, (map.get(r.questionId) || 0) + 1);
      }
    }
    return map;
  }, [reports]);

  // Filtro por tab de status, busca textual e ordenação por relevância/recorrência
  const filteredReports = useMemo(() => {
    const list = reports.filter((rep) => {
      if (selectedStatusTab !== 'all' && rep.status !== selectedStatusTab) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCode = rep.question?.code?.toLowerCase().includes(q);
        const matchBanca = rep.question?.banca?.toLowerCase().includes(q) || rep.question?.institution?.toLowerCase().includes(q);
        const matchDetails = rep.details.toLowerCase().includes(q);
        const matchReason = rep.reason.toLowerCase().includes(q);
        const matchStudent = (rep.userName || '').toLowerCase().includes(q) ||
                             (rep.userEmail || '').toLowerCase().includes(q) ||
                             (rep.userProfile?.name || '').toLowerCase().includes(q) ||
                             (rep.userProfile?.college || '').toLowerCase().includes(q) ||
                             (rep.userProfile?.specialtyTarget || '').toLowerCase().includes(q);
        if (!matchCode && !matchBanca && !matchDetails && !matchReason && !matchStudent) {
          return false;
        }
      }
      return true;
    });

    const getPriorityScore = (rep: QuestionReport) => {
      const dupCount = reportCountByQuestion.get(rep.questionId) || 1;
      const reason = (rep.reason || '').toLowerCase();
      const severityBoost = reason.includes('gabarito') ? 3 : reason.includes('imagem') ? 2 : 1;
      return dupCount * 10 + severityBoost;
    };

    return [...list].sort((a, b) => {
      const scoreDiff = getPriorityScore(b) - getPriorityScore(a);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [reports, selectedStatusTab, searchQuery, reportCountByQuestion]);

  const handleUpdateStatus = async (reportId: string, status: ReportStatus, note?: string) => {
    const res = await updateQuestionReportStatus(reportId, status, note);
    if (res.success) {
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, status, adminNotes: note || r.adminNotes, resolvedAt: status === 'resolved' ? new Date().toISOString() : r.resolvedAt }
            : r
        )
      );
      setActionSuccessMsg(`Report marcado como "${status}".`);
      setTimeout(() => setActionSuccessMsg(null), 3000);
    }
  };

  // Estado e handler de Atualização Direta e Automática no Supabase (1 clique)
  const [quickSavingReportId, setQuickSavingReportId] = useState<string | null>(null);
  // Confirmação pendente: { reportId, letter } — aguarda 2º clique para executar
  const [pendingConfirm, setPendingConfirm] = useState<{ reportId: string; letter: string } | null>(null);

  const handleQuickUpdateGabarito = async (report: QuestionReport, newLetter: string) => {
    const isAnulada = newLetter === 'ANULADA';
    setQuickSavingReportId(report.id);

    try {
      const res = await fetch('/api/admin/curadoria/update-gabarito', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: report.questionId,
          correctAnswer: newLetter,
          isAnulada,
          reportId: report.id
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setReports((prev) =>
          prev.map((r) => {
            if (r.id === report.id) {
              return {
                ...r,
                status: 'resolved',
                adminNotes: `Gabarito retificado automaticamente para [${newLetter}] e denúncia resolvida pelo administrador.`,
                resolvedAt: new Date().toISOString(),
                question: {
                  ...r.question,
                  correctAnswer: newLetter as Question['correctAnswer'],
                  isAnulada
                }
              };
            }
            return r;
          })
        );

        // Dispara evento global em tempo real para sincronizar todo o site
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('bancoresidencia_question_updated', {
              detail: {
                questionId: report.questionId,
                correctAnswer: newLetter,
                isAnulada
              }
            })
          );
        }

        setActionSuccessMsg(`Gabarito da questão atualizado para "${newLetter}" no Supabase de maneira automática!`);
        setTimeout(() => setActionSuccessMsg(null), 4000);
      } else {
        alert(data.error || 'Erro ao atualizar gabarito no Supabase.');
      }
    } catch (err) {
      console.error('Erro na atualização rápida do gabarito:', err);
      alert('Falha de conexão ao atualizar gabarito no Supabase.');
    } finally {
      setQuickSavingReportId(null);
    }
  };

  // Inicia o processo de homologação: seleciona a nova alternativa e gera o comentário clínico via Azure Chave 2
  const handleStartGabaritoStaging = async (report: QuestionReport, newLetter: string, preserveEditedFields = false) => {
    const q = report.question;
    const initialOptions =
      preserveEditedFields && staging && staging.reportId === report.id
        ? staging.options.map((o) => ({ ...o }))
        : q?.options && q.options.length > 0
        ? q.options.map((o) => ({ ...o }))
        : [];
    const targetStatement =
      preserveEditedFields && staging && staging.reportId === report.id
        ? staging.statement
        : q?.statement || '';
    const targetEsp =
      preserveEditedFields && staging && staging.reportId === report.id
        ? staging.especialidade
        : q?.especialidade || '';
    const targetTema =
      preserveEditedFields && staging && staging.reportId === report.id
        ? staging.tema
        : q?.tema || '';
    const targetFoco =
      preserveEditedFields && staging && staging.reportId === report.id
        ? staging.foco
        : q?.foco || '';
    const targetImages =
      preserveEditedFields && staging && staging.reportId === report.id
        ? staging.images
        : Array.isArray(q?.images)
        ? q.images
        : [];

    setExpandedQuestionId(report.id);
    setStaging({
      reportId: report.id,
      questionId: report.questionId,
      newLetter,
      statement: targetStatement,
      especialidade: targetEsp,
      tema: targetTema,
      foco: targetFoco,
      images: targetImages,
      imageUrlInput: '',
      isUploadingImage: false,
      commentary: q?.commentary || '',
      options: initialOptions,
      isGenerating: true,
      activeTab: 'preview',
      error: null
    });

    try {
      const res = await fetch('/api/admin/curadoria/generate-commentary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: report.questionId,
          statement: targetStatement,
          options: initialOptions,
          newCorrectAnswer: newLetter,
          institution: q?.institution || q?.banca,
          banca: q?.banca,
          year: q?.year,
          especialidade: targetEsp,
          tema: targetTema,
          foco: targetFoco,
          studentNotes: report.details,
          currentCommentary: q?.commentary || ''
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setStaging((prev) =>
          prev && prev.reportId === report.id
            ? {
                ...prev,
                commentary: data.commentary || prev.commentary,
                options: data.options || prev.options,
                isGenerating: false,
                isAiGenerated: data.isAiGenerated,
                provider: data.provider
              }
            : prev
        );
      } else {
        setStaging((prev) =>
          prev && prev.reportId === report.id
            ? { ...prev, isGenerating: false, error: data.error || 'Erro ao gerar comentário.' }
            : prev
        );
      }
    } catch (err: unknown) {
      console.error('Erro ao gerar comentário:', err);
      setStaging((prev) =>
        prev && prev.reportId === report.id
          ? { ...prev, isGenerating: false, error: 'Erro de conexão com o motor de comentário.' }
          : prev
      );
    }
  };

  // Upload de imagem WebP para o Supabase Storage (reutiliza /api/admin/medevo/upload)
  const handleUploadStagingImage = async (file: File) => {
    if (!staging) return;
    setStaging((prev) => (prev ? { ...prev, isUploadingImage: true, error: null } : prev));
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('questionId', staging.questionId);
      const res = await fetch('/api/admin/medevo/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (res.ok && data.success && data.publicUrl) {
        setStaging((prev) =>
          prev
            ? {
                ...prev,
                images: [...prev.images, data.publicUrl],
                isUploadingImage: false
              }
            : prev
        );
      } else {
        setStaging((prev) =>
          prev
            ? { ...prev, isUploadingImage: false, error: data.error || 'Falha no upload da imagem.' }
            : prev
        );
      }
    } catch {
      setStaging((prev) =>
        prev ? { ...prev, isUploadingImage: false, error: 'Erro de conexão ao enviar imagem.' } : prev
      );
    }
  };

  const handleAddStagingImageUrl = () => {
    if (!staging) return;
    const url = staging.imageUrlInput.trim();
    if (!url || (!url.startsWith('https://') && !url.startsWith('/'))) {
      setStaging({ ...staging, error: 'Informe uma URL válida começando com https:// ou /' });
      return;
    }
    setStaging({
      ...staging,
      images: [...staging.images, url],
      imageUrlInput: '',
      error: null
    });
  };

  const handleRemoveStagingImage = (idx: number) => {
    if (!staging) return;
    setStaging({
      ...staging,
      images: staging.images.filter((_, i) => i !== idx)
    });
  };

  // Confirma e salva o novo gabarito, alternativas, imagens, taxonomia e comentário no Supabase
  const handleConfirmAndSaveToSupabase = async () => {
    if (!staging) return;
    setIsSavingStaging(true);

    try {
      const res = await fetch('/api/admin/curadoria/update-gabarito', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: staging.questionId,
          correctAnswer: staging.newLetter,
          isAnulada: staging.newLetter === 'ANULADA',
          commentary: staging.commentary,
          options: staging.options,
          images: staging.images,
          statement: staging.statement,
          especialidade: staging.especialidade,
          tema: staging.tema,
          foco: staging.foco,
          reportId: staging.reportId
        })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        const nowIso = new Date().toISOString();
        setReports((prev) =>
          prev.map((r) => {
            if (r.id === staging.reportId || (r.questionId === staging.questionId && (r.status === 'pending' || r.status === 'in_progress'))) {
              return {
                ...r,
                status: 'resolved',
                adminNotes: `Gabarito retificado para [${staging.newLetter}] e comentário padrão-ouro homologado pelo administrador.`,
                resolvedAt: nowIso,
                question: {
                  ...r.question,
                  correctAnswer: staging.newLetter as Question['correctAnswer'],
                  commentary: staging.commentary,
                  options: staging.options,
                  images: staging.images,
                  statement: staging.statement,
                  especialidade: staging.especialidade,
                  tema: staging.tema,
                  foco: staging.foco,
                  isAnulada: staging.newLetter === 'ANULADA'
                }
              };
            }
            return r;
          })
        );

        // Sincroniza em tempo real com a aba "Banco de Questões" na mesma sessão
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('bancoresidencia_question_updated', {
              detail: {
                questionId: staging.questionId,
                correctAnswer: staging.newLetter,
                commentary: staging.commentary,
                options: staging.options,
                images: staging.images,
                isAnulada: staging.newLetter === 'ANULADA'
              }
            })
          );
        }

        setActionSuccessMsg(`Questão atualizada (${staging.newLetter}) e salva com sucesso no Supabase!`);
        setTimeout(() => setActionSuccessMsg(null), 4000);
        setStaging(null);
      } else {
        alert(data.error || 'Erro ao salvar gabarito e comentário no Supabase.');
      }
    } catch {
      alert('Erro de conexão ao salvar gabarito no Supabase.');
    } finally {
      setIsSavingStaging(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 animate-in fade-in duration-200">
      {/* Header do Painel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div 
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0"
            style={{ backgroundColor: accentConfig.primaryHex }}
          >
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-white tracking-tight">
                Auditoria de Questões Reportadas
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                Acesso Restrito Admin
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Gerencie apontamentos de gabarito divergente, enunciados e erros enviados pelos estudantes durante a resolução.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadReports}
          disabled={isLoading}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {actionSuccessMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-in slide-in-from-top-2 duration-150">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}

      {/* Grid de KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setSelectedStatusTab('all')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            selectedStatusTab === 'all'
              ? 'border-zinc-900 dark:border-white bg-zinc-100 dark:bg-zinc-800/80 shadow-xs'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121215] hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
          }`}
        >
          <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 block">Total Geral</span>
          <span className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white mt-1 block">
            {counts.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedStatusTab('pending')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            selectedStatusTab === 'pending'
              ? 'border-amber-500 bg-amber-500/10 shadow-xs'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121215] hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
          }`}
        >
          <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
            <Clock className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold">Pendentes</span>
          </div>
          <span className="text-xl sm:text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 block">
            {counts.pending}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedStatusTab('in_progress')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            selectedStatusTab === 'in_progress'
              ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] shadow-xs'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121215] hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[var(--primary-color)]">
            <AlertCircle className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold">Em Análise</span>
          </div>
          <span className="text-xl sm:text-2xl font-extrabold text-[var(--primary-color)] mt-1 block">
            {counts.inProgress}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedStatusTab('resolved')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            selectedStatusTab === 'resolved'
              ? 'border-emerald-500 bg-emerald-500/10 shadow-xs'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121215] hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
          }`}
        >
          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold">Resolvidos</span>
          </div>
          <span className="text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 block">
            {counts.resolved}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedStatusTab('dismissed')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            selectedStatusTab === 'dismissed'
              ? 'border-zinc-500 bg-zinc-500/10 shadow-xs'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121215] hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
          }`}
        >
          <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
            <XCircle className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold">Descartados</span>
          </div>
          <span className="text-xl sm:text-2xl font-extrabold text-zinc-700 dark:text-zinc-300 mt-1 block">
            {counts.dismissed}
          </span>
        </button>
      </div>

      {/* Barra de Busca e Filtros */}
      <div className="flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800">
        <Search className="w-4 h-4 text-zinc-400 shrink-0 ml-1.5" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filtrar por código da questão, banca, aluno ou palavra-chave no comentário..."
          className="w-full bg-transparent text-xs text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer pr-1"
          >
            Limpar
          </button>
        )}
      </div>

      {/* Lista de Reports */}
      {isLoading ? (
        <div className="p-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
          <RotateCcw className="w-6 h-6 animate-spin mx-auto mb-2 text-zinc-400" />
          <span>Carregando denúncias e apontamentos...</span>
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto opacity-70" />
          <h4 className="text-sm font-bold text-zinc-900 dark:text-white">Nenhum report pendente nesta categoria</h4>
          <p className="text-xs max-w-md mx-auto">
            Todas as questões reportadas pelos alunos para o filtro selecionado foram auditadas ou não há novos apontamentos.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReports.map((report) => {
            const isExpanded = expandedQuestionId === report.id;
            const q = report.question;

            return (
              <div
                key={report.id}
                className="p-5 rounded-2xl bg-white dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-4 transition-all"
              >
                {/* Linha Superior: Cabeçalho do Card */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-zinc-100 dark:border-zinc-800/80">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-zinc-900 dark:text-white">
                        {q?.institution || q?.banca || 'Questão'} {q?.year || ''}
                      </span>
                      {q?.code && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                          #{q.code}
                        </span>
                      )}
                      {q?.especialidade && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[var(--accent-subtle)] text-[var(--primary-color)] border border-[var(--accent-border)]">
                          {q.especialidade}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <p className="text-[11px] text-zinc-400 flex flex-wrap items-center gap-1.5">
                        <span>Reportado por</span>
                        <strong className="text-zinc-800 dark:text-zinc-200 font-semibold">
                          {report.userProfile?.name || report.userName || 'Estudante'}
                        </strong>
                        {report.userProfile?.isRegistered && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <UserCheck className="w-2.5 h-2.5" />
                            Aluno Cadastrado
                          </span>
                        )}
                        {(report.userProfile?.email || report.userEmail) && (
                          <span className="text-zinc-500 dark:text-zinc-500">
                            ({report.userProfile?.email || report.userEmail})
                          </span>
                        )}
                        <span className="text-zinc-400">
                          em {new Date(report.createdAt).toLocaleString('pt-BR')}
                        </span>
                      </p>
                    </div>
                    {(report.userProfile?.college || report.userProfile?.specialtyTarget) && (
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-zinc-500 dark:text-zinc-400 pt-0.5">
                        {report.userProfile.college && (
                          <span className="inline-flex items-center gap-1">
                            <GraduationCap className="w-3 h-3 text-zinc-400" />
                            <span>{report.userProfile.college}</span>
                          </span>
                        )}
                        {report.userProfile.college && report.userProfile.specialtyTarget && (
                          <span>•</span>
                        )}
                        {report.userProfile.specialtyTarget && (
                          <span className="font-medium text-[var(--primary-color)]">
                            Alvo: {report.userProfile.specialtyTarget}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Badges de Status, Recorrência e Categoria */}
                  <div className="flex flex-wrap items-center gap-2">
                    {(reportCountByQuestion.get(report.questionId) || 0) > 1 && (
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                        {reportCountByQuestion.get(report.questionId)}× reportes abertos
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      {report.reason}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                        report.status === 'resolved'
                          ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                          : report.status === 'in_progress'
                          ? 'bg-[var(--accent-subtle)] text-[var(--primary-color)] border-[var(--accent-border)]'
                          : report.status === 'dismissed'
                          ? 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20'
                          : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                      }`}
                    >
                      {report.status === 'resolved'
                        ? 'Resolvido'
                        : report.status === 'in_progress'
                        ? 'Em Análise'
                        : report.status === 'dismissed'
                        ? 'Descartado'
                        : 'Pendente'}
                    </span>
                  </div>
                </div>

                {/* Comentário e Apontamento do Estudante */}
                <div className="p-3.5 rounded-2xl bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Apontamento do Aluno:</span>
                  </div>
                  <p className="text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                    &ldquo;{report.details}&rdquo;
                  </p>
                </div>

                {/* Gabarito atual registrado no sistema */}
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold text-zinc-500 dark:text-zinc-400">Gabarito Atual no Banco:</span>
                  <span className="w-7 h-7 rounded-lg font-bold text-xs flex items-center justify-center bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs">
                    {q?.correctAnswer || 'N/D'}
                  </span>

                  <button
                    type="button"
                    onClick={() => setExpandedQuestionId(isExpanded ? null : report.id)}
                    className="flex items-center gap-1 text-xs text-[var(--primary-color)] font-semibold hover:underline cursor-pointer ml-auto"
                  >
                    <span>{isExpanded ? 'Ocultar Questão' : 'Ver Enunciado Completo'}</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Visualizador do Enunciado e Alternativas Colapsável */}
                {isExpanded && q && (
                  <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-3 text-xs animate-in slide-in-from-top-2 duration-150">
                    <div>
                      <span className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">Enunciado:</span>
                      <p className="text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                        {renderFormattedText(q.statement)}
                      </p>
                    </div>

                    {q.images && q.images.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <span className="font-bold text-zinc-700 dark:text-zinc-300 block">Imagens vinculadas ({q.images.length}):</span>
                        <div className="flex flex-wrap gap-2">
                          {q.images.map((imgUrl, idx) => (
                            <a
                              key={idx}
                              href={imgUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="block rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                            >
                              <img src={imgUrl} alt={`Imagem ${idx + 1}`} className="max-h-40 w-auto object-contain" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {q.options && q.options.length > 0 && (
                      <div className="space-y-1.5 pt-2">
                        <span className="font-bold text-zinc-700 dark:text-zinc-300 block">Alternativas:</span>
                        {q.options.map((opt) => (
                          <div
                            key={opt.letter}
                            className={`p-2.5 rounded-xl border flex items-start gap-2.5 ${
                              opt.letter === q.correctAnswer
                                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200 font-semibold'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                            }`}
                          >
                            <span className="w-5 h-5 rounded-md text-[10px] font-bold flex items-center justify-center bg-zinc-200 dark:bg-zinc-800 shrink-0">
                              {opt.letter}
                            </span>
                            <span className="flex-1">{renderFormattedText(opt.text)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Ações Administrativas de Auditoria */}
                <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
                  {/* Seletor de Nova Alternativa Correta: Atualização Automática no Supabase */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 mr-1">
                      Substituir Gabarito:
                    </span>
                    {(['A', 'B', 'C', 'D', 'E', 'ANULADA'] as const).map((letra) => {
                      const isSavingThis = quickSavingReportId === report.id;
                      const isCurrentDb = q?.correctAnswer === letra;
                      const isStaged = staging && staging.reportId === report.id && staging.newLetter === letra;
                      const isPendingThis =
                        pendingConfirm?.reportId === report.id && pendingConfirm?.letter === letra;

                      const handleLetterClick = () => {
                        if (isCurrentDb) return; // já é o gabarito atual, nada a fazer
                        if (isPendingThis) {
                          // 2º clique: confirma e executa
                          setPendingConfirm(null);
                          handleQuickUpdateGabarito(report, letra);
                        } else {
                          // 1º clique: entra em modo de confirmação pendente
                          setPendingConfirm({ reportId: report.id, letter: letra });
                          // Cancela a confirmação automaticamente após 4 s se não houver 2º clique
                          setTimeout(() => {
                            setPendingConfirm((prev) =>
                              prev?.reportId === report.id && prev?.letter === letra ? null : prev
                            );
                          }, 4000);
                        }
                      };

                      return (
                        <button
                          key={letra}
                          type="button"
                          disabled={isSavingThis}
                          onClick={handleLetterClick}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold transition-all cursor-pointer flex items-center gap-1 ${
                            isPendingThis
                              ? 'bg-orange-500 text-white ring-2 ring-orange-400 ring-offset-2 dark:ring-offset-zinc-900 shadow-sm animate-pulse'
                              : isStaged
                              ? 'bg-amber-500 text-white ring-2 ring-amber-400 ring-offset-2 dark:ring-offset-zinc-900 shadow-sm'
                              : isCurrentDb
                              ? 'bg-emerald-600 text-white shadow-xs cursor-default'
                              : 'bg-zinc-100 dark:bg-zinc-800 hover:bg-emerald-500 hover:text-white dark:hover:bg-emerald-600 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700'
                          }`}
                          title={
                            isPendingThis
                              ? `Clique novamente para confirmar [${letra}] — cancela em 4 s`
                              : isCurrentDb
                              ? `Gabarito atual: [${letra}]`
                              : `Clique 1× para selecionar, clique 2× para gravar [${letra}] no Supabase`
                          }
                        >
                          {isSavingThis ? <RotateCcw className="w-3 h-3 animate-spin" /> : null}
                          {isStaged && !isSavingThis ? <Layers className="w-3 h-3 animate-pulse" /> : null}
                          <span>{isPendingThis ? `✓ ${letra}?` : letra}</span>
                        </button>
                      );
                    })}

                    {/* Curadoria Aprofundada com IA (Opcional) */}
                    <button
                      type="button"
                      onClick={() => handleStartGabaritoStaging(report, q?.correctAnswer || 'A')}
                      className="ml-1 px-2.5 py-1 rounded-md text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 flex items-center gap-1 cursor-pointer transition-colors"
                      title="Abrir curadoria profunda com IA para gerar raciocínio clínico e justificativas de alternativas"
                    >
                      <Layers className="w-3 h-3" />
                      <span>Curadoria IA</span>
                    </button>
                  </div>

                  {/* Botões de Transição de Status */}
                  <div className="flex items-center gap-2">
                    {report.status !== 'in_progress' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(report.id, 'in_progress')}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--accent-subtle)] text-[var(--primary-color)] hover:bg-[var(--primary-hover)]/20 transition-colors cursor-pointer"
                      >
                        Em Análise
                      </button>
                    )}
                    {report.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(report.id, 'resolved')}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 text-white hover:bg-emerald-600 transition-colors cursor-pointer shadow-xs"
                      >
                        Marcar Resolvido
                      </button>
                    )}
                    {report.status !== 'dismissed' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(report.id, 'dismissed')}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                      >
                        Descartar
                      </button>
                    )}
                  </div>
                </div>

                {/* PAINEL DE CURADORIA, PRÉVIA DA QUESTÃO E HOMOLOGAÇÃO */}
                {staging && staging.reportId === report.id && (
                  <div className="mt-4 p-5 rounded-2xl bg-amber-500/5 dark:bg-[#18181b] border-2 border-amber-500/30 space-y-4 shadow-lg animate-in slide-in-from-top-3 duration-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-amber-500/20">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                          <Layers className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                            <span>Prévia de Homologação: Novo Gabarito</span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-500 text-white font-mono text-xs font-extrabold shadow-xs">
                              [{staging.newLetter}]
                            </span>
                          </h4>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {staging.isGenerating
                              ? 'Reconstruindo raciocínio clínico e justificativas padrão-ouro via Azure Chave 2...'
                              : staging.isAiGenerated
                              ? `Comentário médico reconstruído automaticamente (${staging.provider === 'azure-key-2' ? 'Azure OpenAI Chave 2' : staging.provider || 'IA'})`
                              : 'Estrutura padrão-ouro formatada para o novo gabarito (pronta para revisão)'}
                          </p>
                        </div>
                      </div>

                      {/* Seletor de Gabarito + Alternador de Abas */}
                      <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                        <div className="flex items-center gap-1 bg-zinc-200/60 dark:bg-zinc-800 p-1 rounded-xl">
                          {(['A', 'B', 'C', 'D', 'E', 'ANULADA'] as const).map((letra) => (
                            <button
                              key={letra}
                              type="button"
                              disabled={staging.isGenerating}
                              onClick={() => setStaging({ ...staging, newLetter: letra })}
                              className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-all cursor-pointer ${
                                staging.newLetter === letra
                                  ? 'bg-amber-500 text-white shadow-xs'
                                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                              }`}
                              title={`Definir gabarito alvo como [${letra}]`}
                            >
                              {letra === 'ANULADA' ? 'ANUL' : letra}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          disabled={staging.isGenerating || isSavingStaging}
                          onClick={() => handleStartGabaritoStaging(report, staging.newLetter, true)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                          title="Gerar comentário e justificativas com Azure Chave 2 para o gabarito selecionado"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>Gerar IA (Azure 2)</span>
                        </button>

                        {!staging.isGenerating && (
                          <div className="flex items-center gap-1 bg-zinc-200/60 dark:bg-zinc-800 p-1 rounded-xl">
                            <button
                              type="button"
                              onClick={() => setStaging({ ...staging, activeTab: 'preview' })}
                              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                staging.activeTab === 'preview'
                                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs'
                                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Prévia</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setStaging({ ...staging, activeTab: 'edit' })}
                              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                staging.activeTab === 'edit'
                                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs'
                                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                              }`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Editar Tudo</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Gestão de Imagens da Questão (Upload WebP + URL + Prévia) */}
                    {!staging.isGenerating && (
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
                            <ImagePlus className="w-3.5 h-3.5 text-amber-500" />
                            <span>Imagens da Questão ({staging.images.length})</span>
                          </span>
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 cursor-pointer transition-colors">
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>{staging.isUploadingImage ? 'Enviando WebP...' : 'Upload Imagem (WebP)'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              disabled={staging.isUploadingImage}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadStagingImage(file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="url"
                            value={staging.imageUrlInput}
                            onChange={(e) => setStaging({ ...staging, imageUrlInput: e.target.value })}
                            placeholder="Ou cole uma URL pública (https://... ou /images/...)"
                            className="flex-1 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                          />
                          <button
                            type="button"
                            onClick={handleAddStagingImageUrl}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
                          >
                            Adicionar URL
                          </button>
                        </div>

                        {staging.images.length > 0 && (
                          <div className="flex flex-wrap gap-2.5 pt-1">
                            {staging.images.map((imgUrl, idx) => (
                              <div
                                key={`${imgUrl}-${idx}`}
                                className="relative group rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 p-1"
                              >
                                <img src={imgUrl} alt={`Anexo ${idx + 1}`} className="h-24 w-auto object-contain rounded-lg" />
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStagingImage(idx)}
                                  className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-red-600 text-white opacity-90 hover:opacity-100 shadow-xs cursor-pointer"
                                  title="Remover imagem"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {staging.error && (
                      <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{staging.error}</span>
                      </div>
                    )}

                    {staging.isGenerating ? (
                      <div className="py-8 px-4 text-center space-y-3 bg-white/60 dark:bg-zinc-900/40 rounded-2xl border border-amber-500/20">
                        <RotateCcw className="w-7 h-7 animate-spin mx-auto text-amber-500" />
                        <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                          Processando justificativas das alternativas e síntese clínica para a Alternativa [{staging.newLetter}]...
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                          Destacando trechos incorretos nos distratores e fundamentando a nova conduta correta de acordo com as diretrizes oficiais.
                        </p>
                      </div>
                    ) : staging.activeTab === 'preview' ? (
                      <div className="space-y-4">
                        {/* Enunciado da Questão */}
                        <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs shadow-xs">
                          <span className="font-bold text-zinc-500 dark:text-zinc-400 block mb-1.5 uppercase text-[10px] tracking-wider">
                            Enunciado Oficial
                          </span>
                          <p className="text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                            {renderFormattedText(staging.statement)}
                          </p>
                        </div>

                        {/* Alternativas com Destaque do Novo Gabarito e Justificativas */}
                        <div className="space-y-2">
                          <span className="font-bold text-zinc-500 dark:text-zinc-400 block text-[10px] uppercase tracking-wider">
                            Alternativas & Justificativas Retificadas:
                          </span>
                          {staging.options.map((opt) => {
                            const isTarget = opt.letter.toUpperCase() === staging.newLetter.toUpperCase();

                            return (
                              <div
                                key={opt.letter}
                                className={`p-3.5 rounded-2xl border transition-all ${
                                  isTarget
                                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100 shadow-xs'
                                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200'
                                }`}
                              >
                                <div className="flex items-start gap-2.5">
                                  <span
                                    className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                                      isTarget
                                        ? 'bg-emerald-600 text-white font-mono shadow-xs'
                                        : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-mono'
                                    }`}
                                  >
                                    {opt.letter}
                                  </span>
                                  <div className="flex-1 space-y-1.5 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-medium leading-relaxed">{renderFormattedText(opt.text)}</span>
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                          isTarget
                                            ? 'bg-emerald-500 text-white'
                                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                                        }`}
                                      >
                                        {isTarget ? 'NOVO GABARITO HOMOLOGADO' : 'DISTRATOR / INCORRETA'}
                                      </span>
                                    </div>

                                    {opt.explanation && (
                                      <div className="p-2.5 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/60 border border-zinc-200/60 dark:border-zinc-700/60 text-[11.5px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                                        {renderFormattedText(opt.explanation)}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Síntese Clínica & Comentário Unificado */}
                        {staging.commentary && (
                          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs shadow-xs">
                            <span className="font-bold text-zinc-500 dark:text-zinc-400 block uppercase text-[10px] tracking-wider">
                              Comentário Clínico Padrão-Ouro (Visão do Estudante)
                            </span>
                            <div className="text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                              {renderFormattedText(staging.commentary)}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Aba de Edição Manual Completa */
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                              Especialidade
                            </label>
                            <input
                              type="text"
                              value={staging.especialidade}
                              onChange={(e) => setStaging({ ...staging, especialidade: e.target.value })}
                              className="w-full p-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                              Tema
                            </label>
                            <input
                              type="text"
                              value={staging.tema}
                              onChange={(e) => setStaging({ ...staging, tema: e.target.value })}
                              className="w-full p-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
                              Foco
                            </label>
                            <input
                              type="text"
                              value={staging.foco}
                              onChange={(e) => setStaging({ ...staging, foco: e.target.value })}
                              className="w-full p-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Enunciado (Editável):
                          </label>
                          <textarea
                            rows={4}
                            value={staging.statement}
                            onChange={(e) => setStaging({ ...staging, statement: e.target.value })}
                            className="w-full p-3 rounded-2xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-amber-500 font-sans"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                            Comentário Geral e Síntese Clínica (Editável):
                          </label>
                          <textarea
                            rows={8}
                            value={staging.commentary}
                            onChange={(e) => setStaging({ ...staging, commentary: e.target.value })}
                            className="w-full p-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-amber-500 font-sans"
                            placeholder="Escreva ou ajuste a fundamentação clínica..."
                          />
                        </div>

                        <div className="space-y-2.5 pt-2 border-t border-amber-500/20">
                          <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                            Explicação Específica por Alternativa:
                          </label>
                          {staging.options.map((opt, oIdx) => (
                            <div key={opt.letter} className="flex items-start gap-2.5">
                              <span
                                className={`w-6 h-6 mt-1 rounded-lg text-xs font-mono font-bold flex items-center justify-center shrink-0 ${
                                  opt.letter.toUpperCase() === staging.newLetter.toUpperCase()
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                                }`}
                              >
                                {opt.letter}
                              </span>
                              <input
                                type="text"
                                value={opt.explanation || ''}
                                onChange={(e) => {
                                  const newOpts = [...staging.options];
                                  newOpts[oIdx] = { ...newOpts[oIdx], explanation: e.target.value };
                                  setStaging({ ...staging, options: newOpts });
                                }}
                                placeholder={`Justificativa para alternativa ${opt.letter}...`}
                                className="flex-1 p-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Barra de Ações Inferior de Homologação */}
                    <div className="pt-3 border-t border-amber-500/20 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStartGabaritoStaging(report, staging.newLetter)}
                          disabled={staging.isGenerating || isSavingStaging}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                        >
                          <RotateCcw className={`w-3.5 h-3.5 ${staging.isGenerating ? 'animate-spin' : ''}`} />
                          <span>Regenerar Comentário</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setStaging(null)}
                          disabled={isSavingStaging}
                          className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-400 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancelar</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleConfirmAndSaveToSupabase}
                        disabled={staging.isGenerating || isSavingStaging}
                        className="flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md transition-all cursor-pointer disabled:opacity-50"
                      >
                        {isSavingStaging ? (
                          <>
                            <RotateCcw className="w-4 h-4 animate-spin" />
                            <span>Salvando no Supabase...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Confirmar e Salvar no Supabase</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
