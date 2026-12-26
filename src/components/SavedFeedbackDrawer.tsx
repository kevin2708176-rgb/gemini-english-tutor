import React, { useState } from 'react';
import { CorrectionItem, SavedSession } from '../types';
import { exportSessionMarkdown } from '../services/storage';
import {
  X,
  Bookmark,
  History,
  Trash2,
  Download,
  ChevronRight,
  Award,
} from 'lucide-react';

interface SavedFeedbackDrawerProps {
  open: boolean;
  onClose: () => void;
  sessions: SavedSession[];
  savedNotes: CorrectionItem[];
  onOpenSession: (session: SavedSession) => void;
  onDeleteSession: (sessionId: string) => void;
  onRemoveNote: (item: CorrectionItem) => void;
}

export const SavedFeedbackDrawer: React.FC<SavedFeedbackDrawerProps> = ({
  open,
  onClose,
  sessions,
  savedNotes,
  onOpenSession,
  onDeleteSession,
  onRemoveNote,
}) => {
  const [tab, setTab] = useState<'sessions' | 'notes'>('sessions');

  if (!open) return null;

  const avgScore =
    sessions.length > 0
      ? Math.round(sessions.reduce((acc, s) => acc + s.score.overall, 0) / sessions.length)
      : 0;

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
            <h2 className="text-base font-bold text-slate-900">反馈档案与金句本</h2>
            <p className="text-xs text-slate-500">
              共 {sessions.length} 次评分记录 · 平均分 {avgScore || '--'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-slate-100 bg-slate-50/70 p-2.5 px-6">
          <button
            onClick={() => setTab('sessions')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
              tab === 'sessions'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>历史评分 ({sessions.length})</span>
          </button>
          <button
            onClick={() => setTab('notes')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
              tab === 'notes'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>收藏表达 ({savedNotes.length})</span>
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
                      纠错 {s.corrections.length} 条 · 难度 {s.difficulty}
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
