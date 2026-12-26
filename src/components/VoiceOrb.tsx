import React from 'react';
import { ConnectionState, DuplexState, TeacherVoice } from '../types';
import { Sparkles, Volume2, Mic, Hand } from 'lucide-react';

interface VoiceOrbProps {
  connectionState: ConnectionState;
  duplexState: DuplexState;
  inputLevel: number;
  outputLevel: number;
  teacher: TeacherVoice;
  isDemoMode: boolean;
  isMuted: boolean;
  onInterrupt?: () => void;
}

export const VoiceOrb: React.FC<VoiceOrbProps> = ({
  connectionState,
  duplexState,
  inputLevel,
  outputLevel,
  teacher,
  isDemoMode,
  isMuted,
  onInterrupt,
}) => {
  const isActive = connectionState === 'connected';
  const isSpeaking = duplexState === 'speaking';
  const isListening = duplexState === 'listening';
  const isThinking = duplexState === 'thinking';
  const isInterrupted = duplexState === 'interrupted';

  const activeLevel = isSpeaking ? outputLevel : isListening ? inputLevel : 0;
  const dynamicScale = isActive ? 1 + Math.min(0.22, activeLevel * 0.28) : 1;

  const orbGradient = isSpeaking
    ? 'from-indigo-500 via-violet-500 to-sky-400'
    : isInterrupted
    ? 'from-amber-400 via-orange-400 to-rose-400'
    : isListening && !isMuted
    ? 'from-emerald-400 via-teal-500 to-cyan-500'
    : isThinking
    ? 'from-sky-400 via-indigo-400 to-violet-500'
    : 'from-slate-200 via-indigo-200 to-sky-200';

  const statusText = !isActive
    ? connectionState === 'connecting'
      ? '正在建立 Gemini 全双工语音通道...'
      : '准备就绪 · 点击下方开始全双工对话'
    : isMuted
    ? '麦克风已静音 · 仅收听外教语音'
    : isSpeaking
    ? `${teacher.name} 正在发言 · 你可随时开口打断`
    : isInterrupted
    ? '已无缝打断 · 正在聆听你...'
    : isThinking
    ? `${teacher.name} 正在组织回复...`
    : '全双工聆听中 · 请自然开口说英语';

  return (
    <div className="flex flex-col items-center justify-center py-4 select-none">
      {/* Status Pill */}
      <div className="mb-6 flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-xs backdrop-blur-sm">
        <span
          className={`h-2 w-2 rounded-full ${
            !isActive
              ? 'bg-slate-300'
              : isSpeaking
              ? 'bg-indigo-500 animate-pulse'
              : isInterrupted
              ? 'bg-amber-500 animate-ping'
              : isMuted
              ? 'bg-rose-400'
              : 'bg-emerald-500 animate-pulse'
          }`}
        />
        <span>{statusText}</span>
        {isActive && (
          <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
            {isDemoMode ? '演示全双工' : 'Gemini Live'}
          </span>
        )}
      </div>

      {/* Animated Orb Stage */}
      <div className="relative flex h-52 w-52 items-center justify-center sm:h-60 sm:w-60">
        {/* Outer reactive rings */}
        {isActive && (
          <>
            <div
              className={`absolute inset-4 rounded-full border-2 ${
                isSpeaking ? 'border-indigo-300/60' : 'border-emerald-300/60'
              } animate-ring-pulse`}
            />
            <div
              className={`absolute inset-8 rounded-full border ${
                isSpeaking ? 'border-violet-300/50' : 'border-teal-300/50'
              } animate-ring-pulse`}
              style={{ animationDelay: '0.8s' }}
            />
          </>
        )}

        {/* Ambient soft glow */}
        <div
          className={`absolute h-40 w-40 rounded-full bg-gradient-to-tr ${orbGradient} blur-2xl transition-all duration-300 ${
            isActive ? 'opacity-45' : 'opacity-25'
          }`}
          style={{ transform: `scale(${dynamicScale * 1.12})` }}
        />

        {/* Core Voice Sphere */}
        <div
          className={`relative flex h-36 w-36 sm:h-40 sm:w-40 items-center justify-center rounded-full bg-gradient-to-br ${orbGradient} shadow-xl shadow-indigo-500/15 transition-transform duration-150 ${
            !isActive ? 'animate-orb-breathe' : ''
          }`}
          style={{ transform: `scale(${dynamicScale})` }}
        >
          {/* Specular glass highlight */}
          <div className="absolute inset-2 rounded-full bg-gradient-to-b from-white/45 via-white/10 to-transparent pointer-events-none" />

          {/* Center waveform bars */}
          <div className="relative z-10 flex items-center gap-1.5">
            {isActive ? (
              [0.55, 0.9, 1, 0.85, 0.5].map((weight, idx) => {
                const barH = Math.max(
                  10,
                  Math.min(48, 12 + activeLevel * 44 * weight + (isSpeaking || isThinking ? (idx % 2 === 0 ? 10 : 18) : 4))
                );
                return (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full bg-white/95 transition-all duration-100"
                    style={{ height: `${barH}px` }}
                  />
                );
              })
            ) : (
              <div className="flex flex-col items-center text-slate-600/80">
                <Sparkles className="h-7 w-7 text-indigo-500/80 mb-1" />
                <span className="text-[11px] font-semibold tracking-wide uppercase text-slate-500">
                  {teacher.name}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Teacher identity + Barge-in hint */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100/90 px-3 py-1 text-xs font-medium text-slate-700">
          {isSpeaking ? (
            <Volume2 className="h-3.5 w-3.5 text-indigo-500" />
          ) : (
            <Mic className="h-3.5 w-3.5 text-emerald-600" />
          )}
          <span>外教 {teacher.name}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-500">{teacher.accent}</span>
        </div>

        {isActive && isSpeaking && onInterrupt && (
          <button
            onClick={onInterrupt}
            className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 transition hover:bg-amber-100 cursor-pointer"
            title="模拟或触发全双工打断"
          >
            <Hand className="h-3.5 w-3.5" />
            <span>立即插话打断</span>
          </button>
        )}
      </div>
    </div>
  );
};
