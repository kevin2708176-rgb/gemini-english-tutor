import React, { useEffect, useState } from 'react';
import { ConnectionState, DuplexState, GeminiVoiceName, TeacherVoice } from '../types';
import { Volume2, Mic, Hand } from 'lucide-react';

interface TeacherAvatarProps {
  teacher: TeacherVoice;
  connectionState: ConnectionState;
  duplexState: DuplexState;
  inputLevel: number;
  outputLevel: number;
  isDemoMode: boolean;
  isMuted: boolean;
  onInterrupt?: () => void;
}

interface AvatarAppearance {
  skin: string;
  skinShadow: string;
  hair: string;
  shirt: string;
  shirtAccent: string;
  bgFrom: string;
  bgTo: string;
  hairStyle: 'bob' | 'bun' | 'shortWave' | 'classicSide' | 'ponytail' | 'slickBack';
  glasses?: 'round' | 'rect';
  earrings?: boolean;
  beard?: boolean;
}

const AVATAR_CONFIG: Record<GeminiVoiceName, AvatarAppearance> = {
  Aoede: {
    // Clara - warm natural female
    skin: '#FCDCC5',
    skinShadow: '#F2C1A0',
    hair: '#4A312C',
    shirt: '#6366F1',
    shirtAccent: '#A5B4FC',
    bgFrom: '#EEF2FF',
    bgTo: '#E0E7FF',
    hairStyle: 'bob',
    earrings: true,
  },
  Kore: {
    // Emma - articulate professional female
    skin: '#F9D8C0',
    skinShadow: '#EBB99A',
    hair: '#2B2427',
    shirt: '#0284C7',
    shirtAccent: '#7DD3FC',
    bgFrom: '#F0F9FF',
    bgTo: '#E0F2FE',
    hairStyle: 'bun',
    glasses: 'rect',
    earrings: true,
  },
  Puck: {
    // Leo - energetic friendly male
    skin: '#F8D4B4',
    skinShadow: '#E6B58E',
    hair: '#5C3A21',
    shirt: '#F59E0B',
    shirtAccent: '#FDE68A',
    bgFrom: '#FFFBEB',
    bgTo: '#FEF3C7',
    hairStyle: 'shortWave',
  },
  Charon: {
    // Arthur - calm academic male
    skin: '#F3CFAF',
    skinShadow: '#DFAF8A',
    hair: '#334155',
    shirt: '#334155',
    shirtAccent: '#94A3B8',
    bgFrom: '#F8FAFC',
    bgTo: '#E2E8F0',
    hairStyle: 'classicSide',
    glasses: 'round',
    beard: true,
  },
  Zephyr: {
    // Maya - bright encouraging female
    skin: '#F5CCA8',
    skinShadow: '#E0AF86',
    hair: '#3D261F',
    shirt: '#10B981',
    shirtAccent: '#A7F3D0',
    bgFrom: '#ECFDF5',
    bgTo: '#D1FAE5',
    hairStyle: 'ponytail',
    earrings: true,
  },
  Fenrir: {
    // Marcus - executive male
    skin: '#E8B892',
    skinShadow: '#D19B72',
    hair: '#1E293B',
    shirt: '#E11D48',
    shirtAccent: '#FDA4AF',
    bgFrom: '#FFF1F2',
    bgTo: '#FFE4E6',
    hairStyle: 'slickBack',
    beard: true,
  },
};

export const TeacherAvatar: React.FC<TeacherAvatarProps> = ({
  teacher,
  connectionState,
  duplexState,
  inputLevel,
  outputLevel,
  isDemoMode,
  isMuted,
  onInterrupt,
}) => {
  const [isBlinking, setIsBlinking] = useState(false);

  // Natural periodic eye blinking
  useEffect(() => {
    let timeoutId: number;
    const scheduleBlink = () => {
      const delay = 2600 + Math.random() * 2800;
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 145);
      }, delay);
    };
    scheduleBlink();
    return () => window.clearTimeout(timeoutId);
  }, []);

  const look = AVATAR_CONFIG[teacher.id] ?? AVATAR_CONFIG.Aoede;
  const isActive = connectionState === 'connected';
  const isSpeaking = duplexState === 'speaking';
  const isListening = duplexState === 'listening';
  const isThinking = duplexState === 'thinking';
  const isInterrupted = duplexState === 'interrupted';

  const activeLevel = isSpeaking ? outputLevel : isListening ? inputLevel : 0;

  // Dynamic head micro-motion
  const headRotate = isInterrupted
    ? -3.5
    : isThinking
    ? 3
    : isListening && inputLevel > 0.1
    ? Math.sin(inputLevel * 12) * 3
    : isSpeaking
    ? Math.sin(outputLevel * 10) * 1.8
    : 0;

  const headTranslateY = isSpeaking
    ? -Math.min(3.5, outputLevel * 5)
    : isListening && inputLevel > 0.12
    ? 1.5
    : 0;

  // Lip-sync mouth height driven by real-time output audio level
  const mouthOpen = isSpeaking ? Math.max(3.5, Math.min(13, 3.5 + outputLevel * 14)) : 0;

  const ringColor = isSpeaking
    ? 'border-indigo-400/50'
    : isInterrupted
    ? 'border-amber-400/70'
    : isListening && !isMuted
    ? 'border-emerald-400/55'
    : 'border-slate-200';

  const moodBadge = !isActive
    ? connectionState === 'connecting'
      ? '正在连线外教...'
      : '准备就绪'
    : isMuted
    ? '已静音'
    : isSpeaking
    ? '正在表达 · 可随时插话'
    : isInterrupted
    ? '已暂停 · 听你说'
    : isThinking
    ? '组织回复中...'
    : inputLevel > 0.1
    ? '认真倾听中...'
    : '全双工聆听中';

  return (
    <div className="relative z-10 flex flex-col items-center justify-center py-2 sm:py-3 select-none">
      {/* Compact Live Status Pill */}
      <div className="mb-4 flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 px-3.5 py-1 text-xs font-medium text-slate-600 shadow-xs backdrop-blur-md">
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
        <span>{moodBadge}</span>
        {isActive && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
            {isDemoMode ? '演示' : 'Live'}
          </span>
        )}
      </div>

      {/* Avatar Stage with Audio-Reactive Halo */}
      <div className="relative flex h-44 w-44 sm:h-52 sm:w-52 items-center justify-center">
        {/* Reactive outer ripple */}
        {isActive && (isSpeaking || (isListening && !isMuted)) && (
          <div
            className={`absolute inset-1 rounded-full border-2 ${ringColor} animate-ring-pulse`}
          />
        )}

        {/* Dynamic audio glow ring */}
        <div
          className={`absolute inset-3 rounded-full transition-transform duration-100 ${
            isSpeaking
              ? 'bg-indigo-400/20'
              : isInterrupted
              ? 'bg-amber-400/25'
              : isListening && !isMuted
              ? 'bg-emerald-400/20'
              : 'bg-slate-200/40'
          } blur-xl`}
          style={{ transform: `scale(${1 + Math.min(0.22, activeLevel * 0.3)})` }}
        />

        {/* Circular Portrait Frame */}
        <div
          className={`relative h-36 w-36 sm:h-44 sm:w-44 overflow-hidden rounded-full border-4 border-white shadow-xl shadow-slate-900/10 ring-2 ${ringColor} transition-all duration-200`}
          style={{
            background: `linear-gradient(155deg, ${look.bgFrom}, ${look.bgTo})`,
          }}
        >
          <svg
            viewBox="0 0 180 180"
            className="h-full w-full"
            aria-label={`AI Teacher ${teacher.name}`}
          >
            {/* Soft back hair for female styles */}
            {look.hairStyle === 'bob' && (
              <path
                d="M42 94 C40 50, 62 32, 90 32 C118 32, 140 50, 138 94 L142 132 C128 140, 52 140, 38 132 Z"
                fill={look.hair}
              />
            )}
            {look.hairStyle === 'bun' && (
              <>
                <circle cx="90" cy="30" r="18" fill={look.hair} />
                <ellipse cx="90" cy="76" rx="44" ry="44" fill={look.hair} />
              </>
            )}
            {look.hairStyle === 'ponytail' && (
              <>
                <path
                  d="M124 58 C146 60, 156 84, 148 118 C138 114, 130 98, 124 84 Z"
                  fill={look.hair}
                />
                <ellipse cx="90" cy="78" rx="44" ry="44" fill={look.hair} />
              </>
            )}

            {/* Shoulders & Outfit */}
            <path
              d="M30 180 C34 142, 58 130, 90 130 C122 130, 146 142, 150 180 Z"
              fill={look.shirt}
            />
            {/* Collar accent */}
            <path
              d="M72 131 L90 150 L108 131"
              fill="none"
              stroke={look.shirtAccent}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Neck */}
            <rect x="78" y="114" width="24" height="24" rx="10" fill={look.skinShadow} />

            {/* Animated Head Group */}
            <g
              style={{
                transformOrigin: '90px 92px',
                transform: `translateY(${headTranslateY}px) rotate(${headRotate}deg)`,
                transition: 'transform 160ms ease-out',
              }}
            >
              {/* Ears */}
              <circle cx="51" cy="88" r="8" fill={look.skinShadow} />
              <circle cx="129" cy="88" r="8" fill={look.skinShadow} />
              {look.earrings && (
                <>
                  <circle cx="51" cy="96" r="2.6" fill="#FBBF24" />
                  <circle cx="129" cy="96" r="2.6" fill="#FBBF24" />
                </>
              )}

              {/* Face base */}
              <rect x="54" y="46" width="72" height="78" rx="34" fill={look.skin} />

              {/* Soft cheeks */}
              <ellipse
                cx="66"
                cy="94"
                rx="7"
                ry="4"
                fill="#F43F5E"
                opacity={isSpeaking ? 0.2 : 0.12}
              />
              <ellipse
                cx="114"
                cy="94"
                rx="7"
                ry="4"
                fill="#F43F5E"
                opacity={isSpeaking ? 0.2 : 0.12}
              />

              {/* Beard for male characters */}
              {look.beard && (
                <path
                  d="M57 96 C58 117, 72 126, 90 126 C108 126, 122 117, 123 96 C116 105, 104 109, 90 109 C76 109, 64 105, 57 96 Z"
                  fill={look.hair}
                  opacity="0.22"
                />
              )}

              {/* Front Hair / Bangs */}
              {look.hairStyle === 'bob' && (
                <path
                  d="M50 74 C52 44, 72 36, 92 36 C116 36, 130 48, 130 74 C118 62, 104 56, 86 58 C72 60, 60 66, 50 74 Z"
                  fill={look.hair}
                />
              )}
              {look.hairStyle === 'bun' && (
                <path
                  d="M52 72 C54 44, 72 38, 90 38 C108 38, 126 44, 128 72 C116 58, 102 54, 90 56 C78 54, 64 58, 52 72 Z"
                  fill={look.hair}
                />
              )}
              {look.hairStyle === 'ponytail' && (
                <path
                  d="M52 74 C52 44, 70 36, 90 36 C110 36, 128 44, 128 74 C114 60, 100 54, 82 56 C68 58, 58 65, 52 74 Z"
                  fill={look.hair}
                />
              )}
              {look.hairStyle === 'shortWave' && (
                <path
                  d="M50 74 C48 44, 68 32, 92 32 C118 32, 134 46, 130 74 C122 60, 108 54, 94 56 C80 58, 66 56, 50 74 Z"
                  fill={look.hair}
                />
              )}
              {look.hairStyle === 'classicSide' && (
                <path
                  d="M52 74 C50 44, 70 35, 90 35 C112 35, 130 46, 128 74 C118 58, 98 54, 78 54 C66 54, 58 62, 52 74 Z"
                  fill={look.hair}
                />
              )}
              {look.hairStyle === 'slickBack' && (
                <path
                  d="M52 72 C52 44, 68 34, 90 34 C112 34, 128 44, 128 72 C118 56, 106 50, 90 50 C74 50, 62 56, 52 72 Z"
                  fill={look.hair}
                />
              )}

              {/* Eyebrows (lift on interruption or speaking emphasis) */}
              <g
                style={{
                  transform: `translateY(${isInterrupted ? -3.5 : isSpeaking ? -1.2 : 0}px)`,
                  transition: 'transform 140ms ease-out',
                }}
              >
                <path
                  d="M66 73 Q73 69 80 72"
                  fill="none"
                  stroke={look.hair}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  d="M100 72 Q107 69 114 73"
                  fill="none"
                  stroke={look.hair}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </g>

              {/* Eyes (blink + subtle glance when thinking) */}
              <g
                style={{
                  transform: `translateX(${isThinking ? 2.5 : 0}px)`,
                  transition: 'transform 200ms ease',
                }}
              >
                {isBlinking ? (
                  <>
                    <path
                      d="M68 83 Q74 87 80 83"
                      fill="none"
                      stroke="#1E293B"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M100 83 Q106 87 112 83"
                      fill="none"
                      stroke="#1E293B"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <>
                    <circle cx="74" cy="83" r={isInterrupted ? 4.4 : 3.8} fill="#1E293B" />
                    <circle cx="75.3" cy="81.6" r="1.3" fill="#FFFFFF" />
                    <circle cx="106" cy="83" r={isInterrupted ? 4.4 : 3.8} fill="#1E293B" />
                    <circle cx="107.3" cy="81.6" r="1.3" fill="#FFFFFF" />
                  </>
                )}
              </g>

              {/* Glasses if any */}
              {look.glasses === 'rect' && (
                <g stroke="#334155" strokeWidth="2" fill="rgba(255,255,255,0.18)">
                  <rect x="63" y="76" width="22" height="14" rx="4" />
                  <rect x="95" y="76" width="22" height="14" rx="4" />
                  <line x1="85" y1="83" x2="95" y2="83" />
                </g>
              )}
              {look.glasses === 'round' && (
                <g stroke="#475569" strokeWidth="2" fill="rgba(255,255,255,0.16)">
                  <circle cx="74" cy="83" r="10.5" />
                  <circle cx="106" cy="83" r="10.5" />
                  <line x1="84.5" y1="83" x2="95.5" y2="83" />
                </g>
              )}

              {/* Subtle Nose */}
              <path
                d="M90 86 L88 94 Q90 96 92 94"
                fill="none"
                stroke={look.skinShadow}
                strokeWidth="2.2"
                strokeLinecap="round"
              />

              {/* Expressive Lip-Sync Mouth */}
              {isSpeaking ? (
                <g>
                  <ellipse
                    cx="90"
                    cy="104"
                    rx={8.5}
                    ry={mouthOpen / 2}
                    fill="#9F1239"
                  />
                  {/* Upper teeth hint when mouth opens */}
                  {mouthOpen > 6 && (
                    <path
                      d="M84 101 Q90 103 96 101"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  )}
                </g>
              ) : isInterrupted ? (
                <ellipse cx="90" cy="104" rx="4.5" ry="3.8" fill="#BE123C" opacity="0.85" />
              ) : isThinking ? (
                <path
                  d="M84 105 Q90 103 96 105"
                  fill="none"
                  stroke="#9F1239"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M80 102 Q90 110 100 102"
                  fill="none"
                  stroke="#9F1239"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              )}
            </g>
          </svg>
        </div>

        {/* Live Mini Equalizer Badge on Avatar Rim */}
        {isActive && (
          <div className="absolute -bottom-1 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 shadow-sm">
            {[0.5, 1, 0.75, 0.9, 0.45].map((w, idx) => {
              const h = Math.max(4, Math.min(14, 4 + activeLevel * 12 * w + (isSpeaking ? 3 : 0)));
              return (
                <span
                  key={idx}
                  className={`w-1 rounded-full transition-all duration-100 ${
                    isSpeaking
                      ? 'bg-indigo-500'
                      : isInterrupted
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ height: `${h}px` }}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Teacher Name & Barge-in Action */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-slate-200/80 px-3 py-1 text-xs font-medium text-slate-700 shadow-2xs backdrop-blur-sm">
          {isSpeaking ? (
            <Volume2 className="h-3.5 w-3.5 text-indigo-500" />
          ) : (
            <Mic className="h-3.5 w-3.5 text-emerald-600" />
          )}
          <span className="font-bold text-slate-900">{teacher.name}</span>
          <span className="text-slate-300">·</span>
          <span className="text-slate-500">{teacher.accent}</span>
        </div>

        {isActive && isSpeaking && onInterrupt && (
          <button
            type="button"
            onClick={onInterrupt}
            className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 cursor-pointer"
          >
            <Hand className="h-3.5 w-3.5" />
            <span>插话打断</span>
          </button>
        )}
      </div>
    </div>
  );
};
