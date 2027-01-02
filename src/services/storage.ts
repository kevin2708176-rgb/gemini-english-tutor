import { CorrectionItem, GrammarRecord, SavedSession, TutorSettings } from '../types';
import { DEFAULT_SETTINGS } from '../data/presets';

const SETTINGS_KEY = 'lingolive_settings_v1';
const SESSIONS_KEY = 'lingolive_sessions_v1';
const SAVED_NOTES_KEY = 'lingolive_saved_notes_v1';
const GRAMMAR_LOG_KEY = 'lingolive_grammar_log_v1';

export function loadSettings(): TutorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: TutorSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function loadSavedSessions(): SavedSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return SEED_SESSIONS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : SEED_SESSIONS;
  } catch {
    return SEED_SESSIONS;
  }
}

export function saveSessionRecord(session: SavedSession): SavedSession[] {
  const existing = loadSavedSessions();
  const updated = [session, ...existing.filter((s) => s.id !== session.id)];
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function deleteSessionRecord(sessionId: string): SavedSession[] {
  const existing = loadSavedSessions();
  const updated = existing.filter((s) => s.id !== sessionId);
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function loadSavedNotes(): CorrectionItem[] {
  try {
    const raw = localStorage.getItem(SAVED_NOTES_KEY);
    if (!raw) return SEED_NOTES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : SEED_NOTES;
  } catch {
    return SEED_NOTES;
  }
}

export function toggleSavedNote(item: CorrectionItem): CorrectionItem[] {
  const existing = loadSavedNotes();
  const exists = existing.some((n) => n.id === item.id || n.original === item.original);
  const updated = exists
    ? existing.filter((n) => n.id !== item.id && n.original !== item.original)
    : [{ ...item, saved: true }, ...existing];
  try {
    localStorage.setItem(SAVED_NOTES_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function loadGrammarLog(): GrammarRecord[] {
  try {
    const raw = localStorage.getItem(GRAMMAR_LOG_KEY);
    if (!raw) return SEED_GRAMMAR_LOG;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : SEED_GRAMMAR_LOG;
  } catch {
    return SEED_GRAMMAR_LOG;
  }
}

export function recordSessionGrammarErrors(
  corrections: CorrectionItem[],
  topicTitle: string,
  sessionId: string
): { all: GrammarRecord[]; addedCount: number } {
  const grammarItems = corrections.filter((c) => c.category === 'grammar');
  const existing = loadGrammarLog();
  if (grammarItems.length === 0) {
    return { all: existing, addedCount: 0 };
  }

  const next = [...existing];
  let addedCount = 0;

  for (const item of grammarItems) {
    const key = item.explanation.slice(0, 24).toLowerCase();
    const matchIdx = next.findIndex(
      (g) =>
        g.explanation.slice(0, 24).toLowerCase() === key ||
        g.original.toLowerCase() === item.original.toLowerCase()
    );

    if (matchIdx >= 0) {
      next[matchIdx] = {
        ...next[matchIdx],
        original: item.original,
        improved: item.improved,
        explanation: item.explanation,
        topicTitle,
        sessionId,
        lastSeenAt: Date.now(),
        occurrences: next[matchIdx].occurrences + (item.frequency || 1),
      };
      addedCount += 1;
    } else {
      next.unshift({
        id: `gram-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        original: item.original,
        improved: item.improved,
        explanation: item.explanation,
        topicTitle,
        occurrences: item.frequency || 1,
        lastSeenAt: Date.now(),
        sessionId,
      });
      addedCount += 1;
    }
  }

  // Sort by most recent / frequent
  next.sort((a, b) => b.lastSeenAt - a.lastSeenAt);

  try {
    localStorage.setItem(GRAMMAR_LOG_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return { all: next, addedCount };
}

export function deleteGrammarRecord(recordId: string): GrammarRecord[] {
  const existing = loadGrammarLog();
  const updated = existing.filter((g) => g.id !== recordId);
  try {
    localStorage.setItem(GRAMMAR_LOG_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function exportGrammarLogMarkdown(records: GrammarRecord[]): string {
  const lines = [
    '# LingoLive 语法错题自动总结本',
    '',
    `共记录 **${records.length}** 条高频/核心语法问题：`,
    '',
    ...records.map(
      (r, idx) =>
        `${idx + 1}. **原句**: ${r.original}\n   - **正确表达**: ${r.improved}\n   - **语法解析**: ${r.explanation}\n   - **累计出现**: ${r.occurrences} 次 | **场景**: ${r.topicTitle} | **最近日期**: ${new Date(
          r.lastSeenAt
        ).toLocaleDateString('zh-CN')}`
    ),
  ];
  return lines.join('\n');
}

export function exportSessionMarkdown(session: SavedSession): string {
  const dateStr = new Date(session.createdAt).toLocaleString('zh-CN');
  const lines = [
    `# LingoLive 口语复盘报告 — ${session.topicTitle}`,
    '',
    `- **练习时间**: ${dateStr}`,
    `- **设定难度**: ${session.difficulty} | **估算水平**: ${session.score.estimatedCefr}`,
    `- **综合评分**: **${session.score.overall} / 100**`,
    `  - 流利度: ${session.score.fluency} | 语法: ${session.score.grammar} | 词汇: ${session.score.vocabulary} | 地道度: ${session.score.naturalness}`,
    '',
    `## 综合点评`,
    session.score.summary,
    '',
    `## 亮点表现`,
    ...session.score.strengths.map((s) => `- ${s}`),
    '',
    `## 提升建议`,
    ...session.score.improvements.map((s) => `- ${s}`),
    '',
    `## 表达纠正与地道升级 (${session.corrections.length})`,
    ...(session.corrections.length === 0
      ? ['- 本次对话无显著语法错误。']
      : session.corrections.map(
          (c, i) =>
            `${i + 1}. **原句**: ${c.original}\n   - **地道升级**: ${c.improved}\n   - **解析**: ${c.explanation}`
        )),
    '',
    `## 完整对话记录`,
    ...session.messages
      .filter((m) => m.role !== 'system')
      .map((m) => `- **${m.role === 'user' ? 'You' : 'Tutor'}**: ${m.text}`),
  ];
  return lines.join('\n');
}

const SEED_GRAMMAR_LOG: GrammarRecord[] = [
  {
    id: 'seed-gram-1',
    original: 'Last quarter I leaded a team to make it more fast.',
    improved: 'Last quarter I led a team to speed it up significantly.',
    explanation: '动词 lead 的过去式是不规则变化 led（不是 leaded）；形容词 fast 的比较级直接用 faster。',
    topicTitle: '外企全英模拟面试',
    occurrences: 1,
    lastSeenAt: Date.now() - 86400000,
    sessionId: 'seed-session-1',
  },
];

const SEED_NOTES: CorrectionItem[] = [
  {
    id: 'seed-note-1',
    original: 'Last quarter I leaded a team to make it more fast.',
    improved: 'Last quarter I led a team to speed it up significantly.',
    explanation: 'lead 的过去式为 led；表达“让系统更快”用 speed it up 或 make it faster 更地道。',
    category: 'grammar',
    timestamp: Date.now() - 86400000 * 2,
    topicTitle: '外企全英模拟面试',
    saved: true,
  },
  {
    id: 'seed-note-2',
    original: 'I watched a good movie yesterday night.',
    improved: 'I caught a really gripping movie last night.',
    explanation: '“昨晚”用 last night；用 caught a gripping movie 替换 watched a good movie 更显 B2/C1 词汇力。',
    category: 'naturalness',
    timestamp: Date.now() - 86400000,
    topicTitle: '咖啡馆偶遇闲聊',
    saved: true,
  },
];

const SEED_SESSIONS: SavedSession[] = [
  {
    id: 'seed-session-1',
    createdAt: Date.now() - 86400000,
    durationSec: 215,
    topicTitle: '外企全英模拟面试',
    difficulty: 'B2',
    voice: 'Kore',
    feedbackTiming: 'immediate',
    mode: 'demo',
    messages: [
      {
        id: 'm1',
        role: 'assistant',
        text: "Thanks for joining today! Could you briefly walk me through a recent project you're most proud of?",
        timestamp: Date.now() - 86400000,
      },
      {
        id: 'm2',
        role: 'user',
        text: 'Last quarter I leaded a team of three to rebuild our checkout flow and make it more fast.',
        timestamp: Date.now() - 86380000,
      },
    ],
    corrections: [SEED_NOTES[0]],
    score: {
      overall: 84,
      fluency: 86,
      grammar: 79,
      vocabulary: 85,
      naturalness: 86,
      estimatedCefr: 'B2',
      passed: true,
      passThreshold: 70,
      summary: '面试表达逻辑清晰，能迅速切入项目成果。留意不规则动词过去式与比较级细节后即可稳定迈向 C1。',
      strengths: ['能够用结果导向的思维介绍项目经历', '语速平稳，衔接自然'],
      improvements: ['强化不规则动词过去式（如 lead -> led）的条件反射', '加入量化指标词如 by 40%, cut latency in half'],
    },
  },
];
