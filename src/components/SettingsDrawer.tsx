import React, { useState } from 'react';
import {
  FeedbackLanguage,
  FeedbackTiming,
  GeminiVoiceName,
  TutorSettings,
} from '../types';
import {
  DIFFICULTY_OPTIONS,
  RESPONSE_LENGTH_OPTIONS,
  TEACHER_VOICES,
} from '../data/presets';
import {
  X,
  KeyRound,
  Eye,
  EyeOff,
  Volume2,
  Check,
  Sparkles,
  SlidersHorizontal,
  MessageSquareText,
  GraduationCap,
} from 'lucide-react';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: TutorSettings;
  onChange: (patch: Partial<TutorSettings>) => void;
  onPreviewVoice: (voice: GeminiVoiceName) => void;
  previewingVoice: GeminiVoiceName | null;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  settings,
  onChange,
  onPreviewVoice,
  previewingVoice,
}) => {
  const [showKey, setShowKey] = useState(false);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/25 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-slate-200/80">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <SlidersHorizontal className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">外教与对话偏好</h2>
              <p className="text-xs text-slate-500">实时生效，支持真实 Gemini Live API</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-7">
          {/* 1. Gemini API Connection */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <KeyRound className="h-4 w-4 text-indigo-500" />
                <span>Gemini Live API 密钥</span>
              </label>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  settings.apiKey.trim()
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                {settings.apiKey.trim() ? '已填 Key · 真实全双工' : '未填 Key · 演示模式'}
              </span>
            </div>

            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={settings.apiKey}
                onChange={(e) => onChange({ apiKey: e.target.value })}
                placeholder="输入 AIza... 立即解锁真实全双工语音"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3.5 pr-10 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              密钥仅保存在你的本地浏览器 `localStorage`，直连 Google Gemini Live WebSocket，不经过任何第三方服务器。留空即可使用内置模拟演示模式。
            </p>

            <div className="grid grid-cols-1 gap-2 pt-1">
              <label className="text-xs font-medium text-slate-600">Live 语音模型 ID</label>
              <select
                value={settings.liveModel}
                onChange={(e) => onChange({ liveModel: e.target.value })}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-400 focus:outline-none"
              >
                <option value="gemini-2.5-flash-native-audio-preview-12-2025">
                  gemini-2.5-flash-native-audio-preview-12-2025 (推荐)
                </option>
                <option value="gemini-2.5-flash-native-audio-preview-09-2025">
                  gemini-2.5-flash-native-audio-preview-09-2025
                </option>
                <option value="gemini-2.0-flash-exp">gemini-2.0-flash-exp</option>
              </select>
            </div>
          </section>

          <hr className="border-slate-100" />

          {/* 2. Difficulty Level */}
          <section className="space-y-3">
            <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <GraduationCap className="h-4 w-4 text-indigo-500" />
              <span>对话难度 (CEFR 等级)</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTY_OPTIONS.map((opt) => {
                const selected = settings.difficulty === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ difficulty: opt.id })}
                    className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">{opt.label}</div>
                    <div className="text-[10px] text-slate-500">{opt.sublabel}</div>
                  </button>
                );
              })}
            </div>
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {DIFFICULTY_OPTIONS.find((d) => d.id === settings.difficulty)?.description}
            </p>
          </section>

          <hr className="border-slate-100" />

          {/* 3. Response Length */}
          <section className="space-y-3">
            <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <MessageSquareText className="h-4 w-4 text-indigo-500" />
              <span>外教每次回复长度</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {RESPONSE_LENGTH_OPTIONS.map((opt) => {
                const selected = settings.responseLength === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ responseLength: opt.id })}
                    className={`rounded-xl border p-2.5 text-center transition cursor-pointer ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50/70 text-indigo-900 ring-1 ring-indigo-500/30'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="mt-0.5 text-[10px] text-slate-500">{opt.detail}</div>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-slate-100" />

          {/* 4. Feedback Toggle & Timing */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                <span className="text-sm font-semibold text-slate-800">表达纠错与反馈</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.feedbackEnabled}
                onClick={() => onChange({ feedbackEnabled: !settings.feedbackEnabled })}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition cursor-pointer ${
                  settings.feedbackEnabled ? 'bg-indigo-600' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition ${
                    settings.feedbackEnabled ? 'translate-x-5.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {settings.feedbackEnabled && (
              <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <div>
                  <div className="mb-2 text-xs font-semibold text-slate-700">什么时候进行反馈？</div>
                  <div className="space-y-1.5">
                    {(
                      [
                        {
                          id: 'immediate',
                          title: '每句实时反馈',
                          desc: '每次你说完后，立即给出简短语法纠偏或地道表达升级',
                        },
                        {
                          id: 'periodic',
                          title: '阶段性反馈（每 3 轮）',
                          desc: '保持自然连贯，每 3 轮对话集中复盘一次重点问题',
                        },
                        {
                          id: 'end_of_session',
                          title: '仅在对话结束后复盘',
                          desc: '对话过程零打断，结束后生成完整多维评分与纠错报告',
                        },
                      ] as { id: FeedbackTiming; title: string; desc: string }[]
                    ).map((item) => {
                      const active = settings.feedbackTiming === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onChange({ feedbackTiming: item.id })}
                          className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                            active
                              ? 'border-indigo-500 bg-white shadow-xs'
                              : 'border-transparent hover:bg-white/70'
                          }`}
                        >
                          <div
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              active
                                ? 'border-indigo-600 bg-indigo-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {active && <Check className="h-2.5 w-2.5" />}
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-slate-800">{item.title}</div>
                            <div className="text-[11px] text-slate-500">{item.desc}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold text-slate-700">反馈解析语言</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'bilingual', label: '中英双语' },
                        { id: 'zh', label: '中文解析' },
                        { id: 'en', label: '全英解析' },
                      ] as { id: FeedbackLanguage; label: string }[]
                    ).map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => onChange({ feedbackLanguage: lang.id })}
                        className={`rounded-lg border py-1.5 text-xs font-medium transition cursor-pointer ${
                          settings.feedbackLanguage === lang.id
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between pt-1 cursor-pointer">
                  <span className="text-xs font-medium text-slate-700">
                    结束对话时自动保存评分与反馈记录
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.autoSaveFeedback}
                    onChange={(e) => onChange({ autoSaveFeedback: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>
              </div>
            )}
          </section>

          <hr className="border-slate-100" />

          {/* 5. Teacher Voice Selection */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <Volume2 className="h-4 w-4 text-indigo-500" />
                <span>选择外教声音 (Gemini Prebuilt Voices)</span>
              </label>
            </div>
            <div className="space-y-2">
              {TEACHER_VOICES.map((voice) => {
                const selected = settings.voice === voice.id;
                const isPreviewing = previewingVoice === voice.id;
                return (
                  <div
                    key={voice.id}
                    onClick={() => onChange({ voice: voice.id })}
                    className={`flex items-center justify-between rounded-2xl border p-3 transition cursor-pointer ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${voice.avatarBg} text-sm font-bold text-white shadow-xs`}
                      >
                        {voice.name[0]}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900">{voice.name}</span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {voice.id}
                          </span>
                          <span className="text-[11px] text-slate-500">{voice.accent}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                          {voice.description}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPreviewVoice(voice.id);
                      }}
                      className={`ml-2 shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        isPreviewing
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-600'
                      }`}
                    >
                      {isPreviewing ? '播放中...' : '试听'}
                    </button>
                  </div>
                );
              })}
            </div>

            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="text-xs text-slate-600">演示模式下启用浏览器英语语音朗读</span>
              <input
                type="checkbox"
                checked={settings.demoVoiceOutput}
                onChange={(e) => onChange({ demoVoiceOutput: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
            </label>
          </section>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 px-6 py-3.5 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 cursor-pointer"
          >
            完成并应用设置
          </button>
        </div>
      </aside>
    </div>
  );
};
