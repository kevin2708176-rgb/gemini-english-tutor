import React from 'react';
import { CorrectionItem, SavedSession, UiLanguage } from '../types';
import { exportSessionMarkdown } from '../services/storage';
import { getDifficultyOption } from '../services/evaluator';
import { getT } from '../i18n/translations';
import {
  X,
  Award,
  Bookmark,
  BookmarkCheck,
  Download,
  CheckCircle2,
  TrendingUp,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';

interface ScoreReportModalProps {
  session: SavedSession | null;
  uiLanguage: UiLanguage;
  onClose: () => void;
  savedNotes: CorrectionItem[];
  onToggleSaveNote: (item: CorrectionItem) => void;
  isSavedToHistory: boolean;
  onSaveSession: (session: SavedSession) => void;
  autoRecordedGrammarCount?: number;
  onOpenGrammarNotebook?: () => void;
}

export const ScoreReportModal: React.FC<ScoreReportModalProps> = ({
  session,
  uiLanguage,
  onClose,
  savedNotes,
  onToggleSaveNote,
  isSavedToHistory,
  onSaveSession,
  autoRecordedGrammarCount = 0,
  onOpenGrammarNotebook,
}) => {
  if (!session) return null;

  const isJa = uiLanguage === 'ja';
  const t = getT(uiLanguage);
  const { score } = session;
  const diffOpt = getDifficultyOption(session.difficulty);
  const passThreshold = score.passThreshold ?? diffOpt.passThreshold;
  const passed = typeof score.passed === 'boolean' ? score.passed : score.overall >= passThreshold;

  const circumference = 2 * Math.PI * 44;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(100, score.overall)) / 100);

  const handleDownloadMd = () => {
    const md = exportSessionMarkdown(session);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LingoLive-${session.topicTitle}-${new Date(session.createdAt)
      .toISOString()
      .slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const dimensions = [
    { label: isJa ? '流暢さ Fluency' : '流利度 Fluency', value: score.fluency, barColor: 'bg-emerald-500' },
    { label: isJa ? '文法正確度 Grammar' : '语法准确度 Grammar', value: score.grammar, barColor: 'bg-indigo-500' },
    { label: isJa ? '語彙力 Vocabulary' : '词汇丰富度 Vocabulary', value: score.vocabulary, barColor: 'bg-sky-500' },
    { label: isJa ? '自然な表現 Naturalness' : '地道表达 Naturalness', value: score.naturalness, barColor: 'bg-violet-500' },
  ];

  const gaugeStroke = passed ? '#10b981' : score.overall >= 40 ? '#f59e0b' : '#e11d48';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl border border-slate-200/80">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{t.reportTitle}</h2>
              <p className="text-xs text-slate-500">
                {session.topicTitle} · {isJa ? diffOpt.labelJa : diffOpt.label} · {Math.max(1, Math.round(session.durationSec / 60))} min
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Official Exam Pass/Review Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 ${
              passed
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                : 'border-rose-200 bg-rose-50/70 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {passed ? (
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-rose-600" />
              )}
              <span className="text-sm font-extrabold">
                {isJa ? diffOpt.labelJa : diffOpt.label}：{passed ? t.passBadge : t.reviewBadge}
              </span>
            </div>
            <span className="text-xs font-medium opacity-80">{t.passRule(passThreshold)}</span>
          </div>

          {/* Score Overview */}
          <div className="flex flex-col sm:flex-row items-center gap-6 rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-indigo-50/30 p-5">
            {/* Circular gauge (0-100 strict) */}
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="44" fill="none" stroke="#e2e8f0" strokeWidth="8" />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke={gaugeStroke}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="text-3xl font-extrabold text-slate-900">{score.overall}</span>
                <span className="text-[10px] font-bold text-slate-500">/ 100</span>
              </div>
            </div>

            {/* 4 Dimension Bars */}
            <div className="w-full flex-1 space-y-2.5">
              {dimensions.map((d) => (
                <div key={d.label}>
                  <div className="mb-1 flex justify-between text-xs font-medium">
                    <span className="text-slate-600">{d.label}</span>
                    <span className="font-bold text-slate-900">{d.value}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      className={`h-full rounded-full ${d.barColor} transition-all duration-500`}
                      style={{ width: `${Math.max(0, Math.min(100, d.value))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Summary */}
          <div className="rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-indigo-600">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t.aiSummary}</span>
            </div>
            {score.summary}
          </div>

          {/* Strengths & Improvements */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/40 p-4">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>{t.strengthsTitle}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-emerald-900/90">
                {score.strengths.map((s, idx) => (
                  <li key={idx} className="leading-relaxed">• {s}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-amber-200/70 bg-amber-50/40 p-4">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-800">
                <TrendingUp className="h-4 w-4 text-amber-600" />
                <span>{t.improvementsTitle}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-amber-900/90">
                {score.improvements.map((s, idx) => (
                  <li key={idx} className="leading-relaxed">• {s}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Corrections List — Curated Top 3 */}
          <div className="space-y-2.5">
            {autoRecordedGrammarCount > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-200/80 bg-rose-50/70 px-4 py-2.5 text-xs text-rose-800">
                <span>{t.autoGrammarNotice(autoRecordedGrammarCount)}</span>
                {onOpenGrammarNotebook && (
                  <button
                    type="button"
                    onClick={onOpenGrammarNotebook}
                    className="shrink-0 rounded-lg bg-white border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    {t.viewGrammarBook}
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t.topFeedbackTitle(session.corrections.length)}
              </h3>
              <span className="text-[11px] text-slate-400">{t.topFeedbackSub}</span>
            </div>
            {session.corrections.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                {t.noCorrections}
              </div>
            ) : (
              <div className="space-y-2.5">
                {session.corrections.slice(0, 3).map((c) => {
                  const isBookmarked = savedNotes.some(
                    (n) => n.id === c.id || n.original === c.original
                  );
                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">
                            {c.category}
                          </span>
                          {c.priorityTag && (
                            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200/70">
                              {c.priorityTag}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleSaveNote({ ...c, topicTitle: session.topicTitle })}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition cursor-pointer ${
                            isBookmarked
                              ? 'bg-amber-50 text-amber-700'
                              : 'text-slate-500 hover:bg-slate-100'
                          }`}
                        >
                          {isBookmarked ? (
                            <>
                              <BookmarkCheck className="h-3.5 w-3.5" />
                              <span>{t.bookmarkedBtn}</span>
                            </>
                          ) : (
                            <>
                              <Bookmark className="h-3.5 w-3.5" />
                              <span>{t.bookmarkBtn}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="mt-2 space-y-1.5 text-xs">
                        <p className="text-slate-400 line-through">{c.original}</p>
                        <p className="font-semibold text-emerald-700">→ {c.improved}</p>
                        <p className="text-slate-600 leading-relaxed pt-0.5">{c.explanation}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={handleDownloadMd}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.exportMd}</span>
          </button>

          <div className="flex items-center gap-2">
            {!isSavedToHistory ? (
              <button
                type="button"
                onClick={() => onSaveSession(session)}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                {t.saveToArchive}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{t.autoSavedArchive}</span>
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              {t.close}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
