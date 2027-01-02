import React, { useState } from 'react';
import { CorrectionItem, GrammarRecord, SavedSession, UiLanguage } from '../types';
import { exportGrammarLogMarkdown, exportSessionMarkdown } from '../services/storage';
import { getT } from '../i18n/translations';
import {
  X,
  Bookmark,
  History,
  Trash2,
  Download,
  ChevronRight,
  Award,
  BookOpenCheck,
} from 'lucide-react';

interface SavedFeedbackDrawerProps {
  open: boolean;
  uiLanguage: UiLanguage;
  onClose: () => void;
  sessions: SavedSession[];
  savedNotes: CorrectionItem[];
  grammarLog: GrammarRecord[];
  initialTab?: 'sessions' | 'grammar' | 'notes';
  onOpenSession: (session: SavedSession) => void;
  onDeleteSession: (sessionId: string) => void;
  onDeleteGrammarRecord: (recordId: string) => void;
  onRemoveNote: (item: CorrectionItem) => void;
}

export const SavedFeedbackDrawer: React.FC<SavedFeedbackDrawerProps> = ({
  open,
  uiLanguage,
  onClose,
  sessions,
  savedNotes,
  grammarLog,
  initialTab = 'sessions',
  onOpenSession,
  onDeleteSession,
  onDeleteGrammarRecord,
  onRemoveNote,
}) => {
  const [tab, setTab] = useState<'sessions' | 'grammar' | 'notes'>(initialTab);
  const t = getT(uiLanguage);
  const isJa = uiLanguage === 'ja';

  React.useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  if (!open) return null;

  const avgScore =
    sessions.length > 0
      ? Math.round(sessions.reduce((acc, s) => acc + s.score.overall, 0) / sessions.length)
      : 0;

  const handleExportGrammar = () => {
    const md = exportGrammarLogMarkdown(grammarLog);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LingoLive-语法错题本-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/25 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-slate-200/80">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">{t.archiveTitle}</h2>
            <p className="text-xs text-slate-500">
              {isJa
                ? `${sessions.length} 回採点 · 平均 ${avgScore || '--'} 点 · 文法ミス ${grammarLog.length} 件`
                : `${sessions.length} 次评分 · 平均分 ${avgScore || '--'} · ${grammarLog.length} 条自动语法记录`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3 Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-slate-100 bg-slate-50/70 p-2 px-4">
          <button
            onClick={() => setTab('sessions')}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition cursor-pointer ${
              tab === 'sessions'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>{t.tabScore} ({sessions.length})</span>
          </button>
          <button
            onClick={() => setTab('grammar')}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition cursor-pointer ${
              tab === 'grammar'
                ? 'bg-white text-rose-700 shadow-xs'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <BookOpenCheck className="h-3.5 w-3.5" />
            <span>{t.tabGrammar} ({grammarLog.length})</span>
          </button>
          <button
            onClick={() => setTab('notes')}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition cursor-pointer ${
              tab === 'notes'
                ? 'bg-white text-amber-700 shadow-xs'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>{t.tabNotes} ({savedNotes.length})</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {tab === 'sessions' ? (
            sessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
                还没有保存的对话评分记录，完成一次对话即可自动归档。
              </div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className="group rounded-2xl border border-slate-200/90 bg-white p-4 transition hover:border-indigo-300 hover:shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="flex-1 cursor-pointer"
                      onClick={() => onOpenSession(s)}
                    >
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                          <Award className="h-3 w-3" />
                          {s.score.overall}分 · {s.score.estimatedCefr}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(s.createdAt).toLocaleDateString('zh-CN')}
                        </span>
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-slate-900 flex items-center gap-1">
                        <span>{s.topicTitle}</span>
                        <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-500" />
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                        {s.score.summary}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                    <span>
                      精选反馈 {s.corrections.length} 条 · 难度 {s.difficulty}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const md = exportSessionMarkdown(s);
                          const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `LingoLive-${s.topicTitle}.md`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        title="导出 Markdown"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSession(s.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="删除记录"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )
          ) : tab === 'grammar' ? (
            <>
              <div className="flex items-center justify-between rounded-2xl bg-rose-50/70 border border-rose-100 px-3.5 py-2.5 text-xs">
                <span className="text-rose-800 font-medium">
                  每次对话结束自动总结语法错误，重复错误自动累计次数
                </span>
                {grammarLog.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportGrammar}
                    className="ml-2 shrink-0 inline-flex items-center gap-1 rounded-lg bg-white border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>导出</span>
                  </button>
                )}
              </div>

              {grammarLog.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
                  暂无语法错题记录，太棒了！对话结束后捕捉到的语法错误会自动归档到这里。
                </div>
              ) : (
                grammarLog.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200/70">
                          累计 {rec.occurrences} 次
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {rec.topicTitle} · {new Date(rec.lastSeenAt).toLocaleDateString('zh-CN')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteGrammarRecord(rec.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 cursor-pointer"
                        title="已掌握并移除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-400 line-through">{rec.original}</p>
                    <p className="text-xs font-semibold text-emerald-700">→ {rec.improved}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{rec.explanation}</p>
                  </div>
                ))
              )}
            </>
          ) : savedNotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
              点击对话中的反馈卡片或报告里的「收藏表达」，即可保存在这里随时复习。
            </div>
          ) : (
            savedNotes.map((note) => (
              <div
                key={note.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-700">
                      {note.category}
                    </span>
                    {note.topicTitle && (
                      <span className="text-[11px] text-slate-400">{note.topicTitle}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveNote(note)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    title="移除收藏"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="text-xs text-slate-400 line-through">{note.original}</p>
                <p className="text-xs font-semibold text-emerald-700">→ {note.improved}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{note.explanation}</p>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
