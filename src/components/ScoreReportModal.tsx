import React from 'react';
import { CorrectionItem, SavedSession } from '../types';
import { exportSessionMarkdown } from '../services/storage';
import {
  X,
  Award,
  Bookmark,
  BookmarkCheck,
  Download,
  CheckCircle2,
  TrendingUp,
  Sparkles,
} from 'lucide-react';

interface ScoreReportModalProps {
  session: SavedSession | null;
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
  onClose,
  savedNotes,
  onToggleSaveNote,
  isSavedToHistory,
  onSaveSession,
  autoRecordedGrammarCount = 0,
  onOpenGrammarNotebook,
}) => {
  if (!session) return null;

  const { score } = session;
  const circumference = 2 * Math.PI * 44;
  const dashOffset = circumference * (1 - score.overall / 100);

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
    { label: '流利度 Fluency', value: score.fluency, barColor: 'bg-emerald-500' },
    { label: '语法准确度 Grammar', value: score.grammar, barColor: 'bg-indigo-500' },
    { label: '词汇丰富度 Vocabulary', value: score.vocabulary, barColor: 'bg-sky-500' },
    { label: '地道表达 Naturalness', value: score.naturalness, barColor: 'bg-violet-500' },
  ];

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
              <h2 className="text-base font-bold text-slate-900">口语多维评分与复盘报告</h2>
              <p className="text-xs text-slate-500">
                {session.topicTitle} · 设定 {session.difficulty} · {Math.max(1, Math.round(session.durationSec / 60))} 分钟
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
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Score Overview */}
          <div className="flex flex-col sm:flex-row items-center gap-6 rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-indigo-50/40 p-5">
            {/* Circular gauge */}
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="#4f46e5"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="text-3xl font-extrabold text-slate-900">{score.overall}</span>
                <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  CEFR {score.estimatedCefr}
                </span>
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
                      style={{ width: `${d.value}%` }}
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
              <span>AI 综合点评</span>
            </div>
            {score.summary}
          </div>

          {/* Strengths & Improvements */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/40 p-4">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>亮点表现</span>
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
                <span>下次提升建议</span>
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
                <span>
                  已自动将本次 <strong>{autoRecordedGrammarCount} 条语法错误</strong> 总结并归档至「语法错题本」
                </span>
                {onOpenGrammarNotebook && (
                  <button
                    type="button"
                    onClick={onOpenGrammarNotebook}
                    className="shrink-0 rounded-lg bg-white border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    查看错题本
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                精选高价值反馈（{session.corrections.length} / 3）
              </h3>
              <span className="text-[11px] text-slate-400">按高频与实用度优先筛选</span>
            </div>
            {session.corrections.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                本次对话表达非常自然，没有捕捉到明显的语法或搭配问题！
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
                              <span>已收藏</span>
                            </>
                          ) : (
                            <>
                              <Bookmark className="h-3.5 w-3.5" />
                              <span>收藏表达</span>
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-6 py-3.5">
          <button
            type="button"
            onClick={handleDownloadMd}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出 Markdown 复盘</span>
          </button>

          <div className="flex items-center gap-2">
            {!isSavedToHistory ? (
              <button
                type="button"
                onClick={() => onSaveSession(session)}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                保存到反馈档案
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>已自动保存到本地档案</span>
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
