import React, { useState } from 'react';
import { TopicPreset, TutorSettings } from '../types';
import { TOPIC_PRESETS } from '../data/presets';
import { fetchWebpageSummary } from '../services/webpageFetcher';
import { getT } from '../i18n/translations';
import { X, Compass, Sparkles, CheckCircle2, Globe, Loader2 } from 'lucide-react';

interface TopicSelectorModalProps {
  open: boolean;
  onClose: () => void;
  settings: TutorSettings;
  onSelectTopic: (topicId: string) => void;
  onUpdateCustom: (patch: Partial<TutorSettings>) => void;
}

const CATEGORIES: { id: string; label: string }[] = [
  { id: 'all', label: '全部场景' },
  { id: 'webpage', label: '网页探讨' },
  { id: 'daily', label: '日常生活' },
  { id: 'work', label: '职场进阶' },
  { id: 'exam', label: '考试冲刺' },
  { id: 'travel', label: '旅行实用' },
  { id: 'debate', label: '高阶思辨' },
  { id: 'custom', label: '自由定制' },
];

export const TopicSelectorModal: React.FC<TopicSelectorModalProps> = ({
  open,
  onClose,
  settings,
  onSelectTopic,
  onUpdateCustom,
}) => {
  const [activeCat, setActiveCat] = useState('all');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [fetchHint, setFetchHint] = useState<string | null>(null);

  if (!open) return null;

  const isJa = settings.uiLanguage === 'ja';
  const t = getT(settings.uiLanguage);

  const filtered: TopicPreset[] =
    activeCat === 'all'
      ? TOPIC_PRESETS
      : TOPIC_PRESETS.filter((t) => t.category === activeCat);

  const isCustomSelected = settings.selectedTopicId === 'custom';
  const isWebpageSelected = settings.selectedTopicId === 'webpage';

  const handleFetchWebpage = async () => {
    if (!settings.webpageUrl.trim()) return;
    setFetchingUrl(true);
    setFetchHint(null);
    try {
      const res = await fetchWebpageSummary(settings.webpageUrl);
      onUpdateCustom({
        webpageUrl: res.url,
        webpageTitle: res.title,
        webpageSummary: res.summary || settings.webpageSummary,
      });
      if (res.fetchedLive) {
        setFetchHint('已成功提取网页标题与正文摘要，可直接开始英文探讨！');
      } else {
        setFetchHint('该网站限制自动抓取，你可以在下方手动粘贴文章片段或输入想探讨的重点。');
      }
    } finally {
      setFetchingUrl(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200/80">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{t.topicModalTitle}</h2>
              <p className="text-xs text-slate-500">{t.topicModalSub}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Category Pills */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 px-5 sm:px-6 py-3">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCat(cat.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                activeCat === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Topics Grid */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {/* Webpage Discussion Editor (shown prominently when selected) */}
          {isWebpageSelected && (
            <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/60 to-sky-50/40 p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                <Globe className="h-4 w-4 text-indigo-600" />
                <span>指定网页深度探讨（URL 自动提取 + 手动补充）</span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={settings.webpageUrl}
                  onChange={(e) => onUpdateCustom({ webpageUrl: e.target.value })}
                  placeholder="粘贴网页链接，如 https://www.bbc.com/news/..."
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={fetchingUrl || !settings.webpageUrl.trim()}
                  onClick={handleFetchWebpage}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {fetchingUrl ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>提取中...</span>
                    </>
                  ) : (
                    <span>自动提取内容</span>
                  )}
                </button>
              </div>

              {fetchHint && (
                <p className="rounded-lg bg-white/80 px-3 py-1.5 text-[11px] font-medium text-indigo-700 border border-indigo-100">
                  {fetchHint}
                </p>
              )}

              <div className="space-y-2">
                <input
                  type="text"
                  value={settings.webpageTitle}
                  onChange={(e) => onUpdateCustom({ webpageTitle: e.target.value })}
                  placeholder="文章标题（自动提取或手动填写）"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-400 focus:outline-none"
                />
                <textarea
                  rows={3}
                  value={settings.webpageSummary}
                  onChange={(e) => onUpdateCustom({ webpageSummary: e.target.value })}
                  placeholder="自动提取的正文摘要将显示在这里；如遇防抓取网站，也可以直接粘贴文章段落或核心观点..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs leading-relaxed text-slate-700 focus:border-indigo-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Custom Topic Editor */}
          {isCustomSelected && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <span>自定义场景与角色设定</span>
              </div>
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">主题名称</label>
                  <input
                    type="text"
                    value={settings.customTopicTitle}
                    onChange={(e) => onUpdateCustom({ customTopicTitle: e.target.value })}
                    placeholder="例如：海外客户需求评审 / 硅谷投资人 Pitch"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    角色背景与练习目标
                  </label>
                  <textarea
                    rows={3}
                    value={settings.customTopicScenario}
                    onChange={(e) => onUpdateCustom({ customTopicScenario: e.target.value })}
                    placeholder="描述外教扮演的身份、你们的对话背景，以及你想重点练习的表达..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filtered.map((topic) => {
              const selected = settings.selectedTopicId === topic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => onSelectTopic(topic.id)}
                  className={`relative flex flex-col justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500/25'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        {isJa ? topic.categoryLabelJa : topic.categoryLabel}
                      </span>
                      <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600">
                        {isJa ? '推奨' : '推荐'} {topic.suggestedLevel.replace('EIKEN_', '英検')}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{isJa ? topic.titleJa : topic.title}</span>
                      {selected && <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0" />}
                    </h3>
                    <p className="text-[11px] font-medium text-slate-400">{topic.titleEn}</p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      {isJa ? topic.descriptionJa : topic.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 cursor-pointer"
          >
            {t.confirmTopic}
          </button>
        </div>
      </div>
    </div>
  );
};
