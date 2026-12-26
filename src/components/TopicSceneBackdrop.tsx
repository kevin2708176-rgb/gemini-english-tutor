import React from 'react';
import { Globe, ExternalLink } from 'lucide-react';
import { getHostname } from '../services/webpageFetcher';

interface TopicSceneBackdropProps {
  topicId: string;
  webpageUrl?: string;
  webpageTitle?: string;
  webpageSummary?: string;
  onEditWebpage?: () => void;
}

export const TopicSceneBackdrop: React.FC<TopicSceneBackdropProps> = ({
  topicId,
  webpageUrl,
  webpageTitle,
  webpageSummary,
  onEditWebpage,
}) => {
  if (topicId === 'webpage') {
    const host = webpageUrl ? getHostname(webpageUrl) : '';
    return (
      <div className="pointer-events-auto relative mb-2 overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/75 via-white to-sky-50/75 p-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-100/80 text-indigo-600">
              <Globe className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-bold text-slate-900">
                  {webpageTitle || '尚未指定探讨网页'}
                </span>
                {webpageUrl && (
                  <a
                    href={webpageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-500 hover:text-indigo-700 shrink-0"
                    title="在新标签页打开原网页"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
              <p className="truncate text-[11px] text-slate-500">
                {host || '点击右侧按钮粘贴文章链接或摘要，开始英文讨论'}
              </p>
              {webpageSummary && (
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                  {webpageSummary}
                </p>
              )}
            </div>
          </div>
          {onEditWebpage && (
            <button
              type="button"
              onClick={onEditWebpage}
              className="shrink-0 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
            >
              {webpageUrl ? '更换网页' : '输入链接'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 h-56 overflow-hidden rounded-t-3xl opacity-75"
      aria-hidden="true"
    >
      {topicId === 'coffee-chat' && (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="cafeGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.65" />
              <stop offset="55%" stopColor="#FFFBEB" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="600" height="220" fill="url(#cafeGrad)" />
          {/* Warm window panes */}
          <rect x="28" y="18" width="110" height="120" rx="14" fill="#FFF7ED" stroke="#FDE68A" strokeWidth="2" />
          <line x1="83" y1="18" x2="83" y2="138" stroke="#FDE68A" strokeWidth="2" />
          <line x1="28" y1="78" x2="138" y2="78" stroke="#FDE68A" strokeWidth="2" />
          {/* Sunbeams */}
          <polygon points="40,18 140,18 220,220 90,220" fill="#FDE68A" opacity="0.16" />
          {/* Minimalist coffee cup silhouette on right */}
          <g transform="translate(470, 92)" opacity="0.55">
            <path d="M12 20 Q16 8 12 0 M26 20 Q30 8 26 0" stroke="#D97706" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <rect x="0" y="26" width="44" height="34" rx="10" fill="#F59E0B" opacity="0.35" />
            <path d="M44 34 C56 34, 56 52, 44 52" fill="none" stroke="#D97706" strokeWidth="3.5" opacity="0.45" />
            <ellipse cx="22" cy="64" rx="30" ry="5" fill="#D97706" opacity="0.2" />
          </g>
        </svg>
      )}

      {topicId === 'tech-interview' && (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="officeGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.6" />
              <stop offset="60%" stopColor="#F0F9FF" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="600" height="220" fill="url(#officeGrad)" />
          {/* Subtle city skyline silhouettes */}
          <g fill="#BAE6FD" opacity="0.4">
            <rect x="30" y="70" width="38" height="110" rx="4" />
            <rect x="76" y="45" width="48" height="135" rx="4" />
            <rect x="132" y="90" width="34" height="90" rx="4" />
            <rect x="460" y="55" width="42" height="125" rx="4" />
            <rect x="510" y="80" width="52" height="100" rx="4" />
          </g>
          {/* Minimal glass whiteboard */}
          <rect x="430" y="28" width="130" height="72" rx="10" fill="#FFFFFF" opacity="0.65" stroke="#BAE6FD" strokeWidth="1.5" />
          <line x1="448" y1="50" x2="520" y2="50" stroke="#7DD3FC" strokeWidth="3" strokeLinecap="round" />
          <line x1="448" y1="66" x2="500" y2="66" stroke="#BAE6FD" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )}

      {topicId === 'ielts-speaking' && (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="ieltsGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#EEF2FF" stopOpacity="0.7" />
              <stop offset="65%" stopColor="#F5F3FF" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="600" height="220" fill="url(#ieltsGrad)" />
          {/* Minimal clock */}
          <circle cx="78" cy="70" r="30" fill="#FFFFFF" opacity="0.7" stroke="#C7D2FE" strokeWidth="2.5" />
          <line x1="78" y1="70" x2="78" y2="54" stroke="#818CF8" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="78" y1="70" x2="90" y2="76" stroke="#818CF8" strokeWidth="2.5" strokeLinecap="round" />
          {/* Minimal notebook lines */}
          <rect x="468" y="42" width="90" height="105" rx="12" fill="#FFFFFF" opacity="0.7" stroke="#C7D2FE" strokeWidth="2" />
          <line x1="484" y1="68" x2="542" y2="68" stroke="#A5B4FC" strokeWidth="3" strokeLinecap="round" />
          <line x1="484" y1="86" x2="532" y2="86" stroke="#C7D2FE" strokeWidth="3" strokeLinecap="round" />
          <line x1="484" y1="104" x2="520" y2="104" stroke="#C7D2FE" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )}

      {topicId === 'airport-hotel' && (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="travelGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ECFDF5" stopOpacity="0.7" />
              <stop offset="60%" stopColor="#F0FDFA" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="600" height="220" fill="url(#travelGrad)" />
          {/* Boutique lobby arch */}
          <path d="M40 180 L40 80 A45 45 0 0 1 130 80 L130 180 Z" fill="#CCFBF1" opacity="0.5" />
          {/* Airplane arc */}
          <path d="M390 120 Q470 40 560 72" fill="none" stroke="#5EEAD4" strokeWidth="2.5" strokeDasharray="6 6" />
          <circle cx="560" cy="72" r="5" fill="#14B8A6" opacity="0.5" />
        </svg>
      )}

      {topicId === 'ai-debate' && (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="debateGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F3E8FF" stopOpacity="0.65" />
              <stop offset="60%" stopColor="#EEF2FF" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="600" height="220" fill="url(#debateGrad)" />
          {/* Soft soundwave arcs */}
          <path d="M0 110 Q150 60 300 110 T600 110" fill="none" stroke="#C4B5FD" strokeWidth="2" opacity="0.5" />
          <path d="M0 132 Q150 82 300 132 T600 132" fill="none" stroke="#A5B4FC" strokeWidth="2" opacity="0.4" />
        </svg>
      )}

      {topicId === 'custom' && (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="customGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#EEF2FF" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="600" height="220" fill="url(#customGrad)" />
          <circle cx="70" cy="60" r="46" fill="#C7D2FE" opacity="0.25" />
          <circle cx="530" cy="80" r="56" fill="#BAE6FD" opacity="0.25" />
        </svg>
      )}
    </div>
  );
};
