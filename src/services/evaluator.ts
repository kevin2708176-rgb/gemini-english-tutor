import {
  CorrectionItem,
  DifficultyLevel,
  ScoreBreakdown,
  TopicPreset,
  TranscriptMessage,
  TutorSettings,
} from '../types';
import { DIFFICULTY_OPTIONS, RESPONSE_LENGTH_OPTIONS, TEACHER_VOICES } from '../data/presets';

export function buildSystemInstruction(settings: TutorSettings, topic: TopicPreset): string {
  const diff = DIFFICULTY_OPTIONS.find((d) => d.id === settings.difficulty);
  const len = RESPONSE_LENGTH_OPTIONS.find((r) => r.id === settings.responseLength);
  const teacher = TEACHER_VOICES.find((v) => v.id === settings.voice);

  const topicInstruction =
    topic.id === 'webpage'
      ? `Webpage Discussion Mode:\n- URL: ${settings.webpageUrl || 'Not specified'}\n- Page Title: ${
          settings.webpageTitle || 'Shared Article'
        }\n- Extracted Content / Excerpt:\n"""\n${
          settings.webpageSummary ||
          'The user wants to discuss this webpage. Ask them what aspect of the page they found most interesting.'
        }\n"""\nDiscuss this webpage naturally with the user, referencing specific ideas from the excerpt above.`
      : topic.id === 'custom'
      ? `Custom Topic: "${settings.customTopicTitle || 'Free Talk'}". Scenario: ${
          settings.customTopicScenario || 'Have a natural English conversation with the user.'
        }`
      : `Topic: "${topic.titleEn}". Roleplay instruction: ${topic.rolePrompt}`;

  let feedbackInstruction = '';
  if (!settings.feedbackEnabled) {
    feedbackInstruction =
      'FEEDBACK MODE: OFF. Do NOT correct the user’s grammar, vocabulary, or pronunciation during the conversation. Stay 100% immersed in natural roleplay.';
  } else {
    const langHint =
      settings.feedbackLanguage === 'zh'
        ? 'Give explanations in concise Chinese.'
        : settings.feedbackLanguage === 'en'
        ? 'Give explanations in clear English.'
        : 'Give brief bilingual (English + Chinese) tips.';

    if (settings.feedbackTiming === 'immediate') {
      feedbackInstruction = `FEEDBACK MODE: IMMEDIATE (STRICT QUALITY). Only give feedback if the user made a genuine grammar mistake, awkward collocation, or has a high-value native upgrade. If their sentence is already natural and accurate, do NOT nitpick or invent filler tips—just continue the conversation. Never repeat a tip you already gave earlier. Keep any tip to 1 concise point (${langHint}).`;
    } else if (settings.feedbackTiming === 'periodic') {
      feedbackInstruction = `FEEDBACK MODE: PERIODIC (TOP 3 MAX). Keep turns 1 and 2 purely conversational with no interruptions. On every 3rd user turn, give a focused mini-review of AT MOST 3 points (prefer 1–2 if fewer real issues exist), prioritizing the most frequent mistakes or most useful natural upgrades (${langHint}). Never repeat earlier tips.`;
    } else {
      feedbackInstruction =
        'FEEDBACK MODE: END OF SESSION ONLY. Do NOT interrupt or correct the user during the conversation. Keep the dialogue flowing smoothly; detailed top-3 feedback will be presented after the session ends.';
    }
  }

  return [
    `You are ${teacher?.name ?? 'Clara'}, an encouraging, warm, full-duplex English speaking tutor powered by Gemini.`,
    `Tone & Persona: ${teacher?.tone ?? 'Warm & Clear'} (${teacher?.accent ?? 'American English'}).`,
    `Target CEFR Difficulty: ${settings.difficulty} (${diff?.sublabel ?? 'Intermediate'}) — ${
      diff?.description ?? ''
    }. Match your vocabulary, idiom density, and speaking clarity to this exact level.`,
    `Response Length Rule: ${len?.promptRule ?? 'Keep responses 2-4 sentences.'}`,
    topicInstruction,
    feedbackInstruction,
    'Full-Duplex Rule: Be natural, conversational, and receptive to interruptions. If the user interrupts you, stop immediately and respond to their new point gracefully. Always speak primarily in English unless giving brief Chinese feedback as requested.',
  ].join('\n\n');
}

async function callGeminiJson<T>(
  apiKey: string,
  preferredModel: string,
  prompt: string,
  temperature = 0.2
): Promise<T | null> {
  const key = apiKey.trim();
  if (!key) return null;

  const candidateModels = Array.from(
    new Set([preferredModel || 'gemini-2.5-flash', 'gemini-2.0-flash'])
  );

  for (const model of candidateModels) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature,
            },
          }),
        }
      );

      if (!res.ok) continue;
      const data = await res.json();
      const raw: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;

      const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      return JSON.parse(cleaned) as T;
    } catch {
      // Try next candidate model
    }
  }

  return null;
}

interface PatternRule {
  ruleId: string;
  regex: RegExp;
  improved: (text: string) => string;
  explanation: string;
  category: CorrectionItem['category'];
  impact: number;
}

const LOCAL_CORRECTION_RULES: PatternRule[] = [
  {
    ruleId: 'irreg-lead',
    regex: /\bleaded\b/i,
    improved: (t) => t.replace(/\bleaded\b/gi, 'led').replace(/\bmore fast\b/gi, 'faster'),
    explanation: '动词 lead 的过去式是不规则变化 led（不是 leaded）。',
    category: 'grammar',
    impact: 95,
  },
  {
    ruleId: 'comp-more-fast',
    regex: /\bmore (fast|big|small|cheap|easy|hard|good|bad)\b/i,
    improved: (t) =>
      t
        .replace(/\bmore fast\b/gi, 'faster')
        .replace(/\bmore big\b/gi, 'bigger')
        .replace(/\bmore small\b/gi, 'smaller')
        .replace(/\bmore cheap\b/gi, 'cheaper')
        .replace(/\bmore easy\b/gi, 'easier')
        .replace(/\bmore hard\b/gi, 'harder')
        .replace(/\bmore good\b/gi, 'better')
        .replace(/\bmore bad\b/gi, 'worse'),
    explanation: '单音节或常见不规则形容词的比较级不用 more，直接用 faster / better / easier 等形式。',
    category: 'grammar',
    impact: 92,
  },
  {
    ruleId: 'am-agree',
    regex: /\b(i am|i'm|we are)\s+agree\b/i,
    improved: (t) => t.replace(/\b(i am|i'm)\s+agree\b/gi, 'I agree').replace(/\bwe are\s+agree\b/gi, 'we agree'),
    explanation: 'agree 本身是动词，直接说 I agree 即可，不需要加 be 动词 am/are。',
    category: 'grammar',
    impact: 95,
  },
  {
    ruleId: 'discuss-about',
    regex: /\bdiscuss(ed|ing)?\s+about\b/i,
    improved: (t) => t.replace(/\bdiscuss(ed|ing)?\s+about\b/gi, 'discuss$1'),
    explanation: 'discuss 是及物动词，后面直接接话题，不需要加介词 about。',
    category: 'grammar',
    impact: 90,
  },
  {
    ruleId: 'go-to-home',
    regex: /\bgo(ing|es)?\s+to\s+home\b/i,
    improved: (t) => t.replace(/\bgo(ing|es)?\s+to\s+home\b/gi, 'go$1 home'),
    explanation: 'home 作地点副词时前面不加 to，直接说 go home。',
    category: 'grammar',
    impact: 90,
  },
  {
    ruleId: 'yesterday-night',
    regex: /\byesterday night\b/i,
    improved: (t) => t.replace(/\byesterday night\b/gi, 'last night'),
    explanation: '英语中“昨晚”习惯说 last night，而不是 yesterday night。',
    category: 'naturalness',
    impact: 88,
  },
  {
    ruleId: 'everyday-adverb',
    regex: /\b(work|study|go|exercise|practice|overtime|almost)\b.*\beveryday\b/i,
    improved: (t) => t.replace(/\beveryday\b/gi, 'every day'),
    explanation: '作时间状语“每天”时分开写为 every day；合写的 everyday 是形容词（如 everyday life）。',
    category: 'grammar',
    impact: 85,
  },
  {
    ruleId: 'contact-easy',
    regex: /\bcontact friends easy\b/i,
    improved: (t) =>
      t.replace(/\bcontact friends easy\b/gi, 'stay in touch with friends effortlessly'),
    explanation: '修饰动词需用副词 easily / effortlessly；stay in touch with 比 contact 更地道。',
    category: 'naturalness',
    impact: 88,
  },
  {
    ruleId: 'depend-on-phone',
    regex: /\bdepend on phone\b/i,
    improved: (t) => t.replace(/\bdepend on phone\b/gi, 'rely heavily on their smartphones'),
    explanation: '可数名词 phone 需加限定词或复数；rely heavily on smartphones 是更地道的表达。',
    category: 'vocabulary',
    impact: 86,
  },
  {
    ruleId: 'restaurant-recommend',
    regex: /\brestaurant recommend\b/i,
    improved: (t) => t.replace(/\brestaurant recommend\b/gi, 'restaurant recommendations'),
    explanation: '此处需要名词形式 recommendations（如 "any good restaurant recommendations nearby?"）。',
    category: 'grammar',
    impact: 90,
  },
  {
    ruleId: 'if-ai-do',
    regex: /\bif AI do\b/i,
    improved: (t) => t.replace(/\bif AI do\b/gi, 'if AI handles'),
    explanation: 'AI 作第三人称单数主语，动词需用三单形式 does / handles。',
    category: 'grammar',
    impact: 92,
  },
  {
    ruleId: 'very-tired',
    regex: /\bvery tired\b/i,
    improved: (t) => t.replace(/\bvery tired\b/gi, 'completely exhausted'),
    explanation: '用 completely exhausted 或 worn out 替代 very tired，表达更生动地道。',
    category: 'vocabulary',
    impact: 78,
  },
];

export async function analyzeUserTurn(
  userText: string,
  settings: TutorSettings,
  topicTitle: string,
  previousCorrections: CorrectionItem[] = []
): Promise<CorrectionItem | null> {
  const trimmed = userText.trim();
  if (!trimmed || trimmed.split(/\s+/).length < 3) return null;

  // 1. Real Gemini analysis when API key is configured
  if (settings.apiKey.trim()) {
    const prevSummary =
      previousCorrections.length > 0
        ? `\nAlready given tips in this session (DO NOT repeat these same points):\n${previousCorrections
            .slice(-5)
            .map((c) => `- ${c.original} -> ${c.improved} (${c.explanation})`)
            .join('\n')}`
        : '';

    const prompt = `You are a strict, accurate English speaking coach evaluating a learner at CEFR ${settings.difficulty} level in topic "${topicTitle}".
Learner utterance: "${trimmed}"${prevSummary}

Rules:
1. Only set hasIssue=true if there is a REAL grammar error, unnatural Chinglish phrasing, or a genuinely useful, concrete upgrade for this specific sentence.
2. If the sentence is already natural and grammatically solid, you MUST return {"hasIssue": false}. Do NOT add generic filler words like "Honestly," or repeat previous tips.
3. Keep the explanation concise, specific to this exact sentence, and in Chinese (with key English phrases).

Return STRICT JSON:
{"hasIssue": boolean, "improved": string, "explanation": string, "category": "grammar"|"vocabulary"|"naturalness"|"fluency"}`;

    const parsed = await callGeminiJson<{
      hasIssue?: boolean;
      improved?: string;
      explanation?: string;
      category?: CorrectionItem['category'];
    }>(settings.apiKey, settings.evalModel, prompt, 0.15);

    if (parsed) {
      if (
        parsed.hasIssue &&
        parsed.improved &&
        parsed.improved.trim().toLowerCase() !== trimmed.toLowerCase()
      ) {
        return {
          id: `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          original: trimmed,
          improved: parsed.improved.trim(),
          explanation: parsed.explanation?.trim() || '更地道的表达建议。',
          category: parsed.category || 'naturalness',
          timestamp: Date.now(),
          topicTitle,
        };
      }
      return null;
    }
  }

  // 2. Accurate local rule-based fallback (NO generic repetitive filler!)
  const alreadyGivenExplanations = new Set(previousCorrections.map((c) => c.explanation));
  for (const rule of LOCAL_CORRECTION_RULES) {
    if (rule.regex.test(trimmed)) {
      if (alreadyGivenExplanations.has(rule.explanation)) {
        // Skip repeating the exact same rule inline; it will still be counted for frequency in the final report
        continue;
      }
      const improved = rule.improved(trimmed);
      if (improved.toLowerCase() === trimmed.toLowerCase()) continue;
      return {
        id: `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        original: trimmed,
        improved,
        explanation: rule.explanation,
        category: rule.category,
        timestamp: Date.now(),
        topicTitle,
      };
    }
  }

  return null;
}

/**
 * Deduplicates corrections, counts frequency of recurring issues, ranks by frequency + practical impact,
 * and strictly returns AT MOST `maxItems` (default 3) highest-value feedback points.
 */
export function curateTopCorrections(
  corrections: CorrectionItem[],
  maxItems = 3
): CorrectionItem[] {
  if (corrections.length === 0) return [];

  const categoryWeight: Record<CorrectionItem['category'], number> = {
    grammar: 4,
    naturalness: 3,
    vocabulary: 2,
    fluency: 1,
  };

  const grouped = new Map<string, { item: CorrectionItem; count: number }>();

  for (const c of corrections) {
    // Group by normalized explanation or improved phrase to merge recurring errors
    const key = `${c.category}:${c.explanation.slice(0, 28).toLowerCase()}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      grouped.set(key, { item: c, count: c.frequency || 1 });
    }
  }

  return Array.from(grouped.values())
    .sort((a, b) => {
      // 1. Most frequent first
      if (b.count !== a.count) return b.count - a.count;
      // 2. Highest practical impact category
      return (categoryWeight[b.item.category] ?? 1) - (categoryWeight[a.item.category] ?? 1);
    })
    .slice(0, maxItems)
    .map(({ item, count }) => ({
      ...item,
      frequency: count,
      priorityTag:
        item.priorityTag ||
        (count >= 2
          ? `高频问题 · 出现 ${count} 次`
          : item.category === 'grammar'
          ? '核心语法纠正'
          : '最实用地道升级'),
    }));
}

export function generateDemoReply(
  userText: string,
  turnIndex: number,
  settings: TutorSettings,
  topic: TopicPreset,
  correction: CorrectionItem | null
): string {
  const lower = userText.toLowerCase();
  let coreReply = '';

  if (topic.id === 'webpage') {
    const titleRef = settings.webpageTitle || 'this article';
    if (lower.includes('explain') || lower.includes('summary') || lower.includes('takeaway')) {
      coreReply = `Sure! In plain English, "${titleRef}" focuses on the core shift happening in this space and why it matters long term. Which part of the author's reasoning surprised you most?`;
    } else {
      coreReply = `That's a sharp takeaway on "${titleRef}"! I like how you weighed the author's argument critically. Do you think this trend will play out the same way in your daily life or industry?`;
    }
  } else if (lower.includes('tired') || lower.includes('overtime') || lower.includes('busy')) {
    coreReply =
      "Oof, working overtime all week sounds really draining! You definitely deserve a proper break. What's your favorite way to unwind when you finally get some free time?";
  } else if (lower.includes('hiking') || lower.includes('weekend') || lower.includes('movie')) {
    coreReply =
      "That sounds like a fantastic plan! Getting outdoors or diving into a great sci-fi story is such a refreshing reset. Do you usually go with friends or enjoy the solo time?";
  } else if (lower.includes('project') || lower.includes('payment') || lower.includes('team') || lower.includes('ai')) {
    coreReply =
      "Impressive ownership there—leading a high-impact upgrade takes real coordination. What was the trickiest bottleneck your team ran into, and how did you resolve it?";
  } else if (lower.includes('room') || lower.includes('check in') || lower.includes('restaurant')) {
    coreReply =
      "Of course! I've assigned you a quiet corner room on the 8th floor, well away from the elevators. For dinner, there's a wonderful neighborhood bistro just two blocks east—would you like me to reserve a table?";
  } else if (lower.includes('smartphone') || lower.includes('double-edged') || lower.includes('isolated')) {
    coreReply =
      "That's a really balanced perspective. The paradox of being hyper-connected online yet distracted in person is something almost everyone feels now. How do you personally set boundaries with screen time?";
  } else {
    const fallbacks = [
      "That's a great point! I love how clearly you laid that out. Could you share a concrete example from your own experience?",
      "Totally makes sense! It sounds like you've put real thought into that. If you could change one thing about the situation, what would it be?",
      "Interesting take—I hadn't looked at it from that angle before. How do people around you usually react to that?",
    ];
    coreReply = fallbacks[turnIndex % fallbacks.length];
  }

  // Respect ResponseLength setting
  const sentences = coreReply.match(/[^.!?]+[.!?]+/g) || [coreReply];
  if (settings.responseLength === 'brief') {
    coreReply = sentences.slice(0, 1).join(' ').trim() + ' What do you think?';
  } else if (settings.responseLength === 'detailed') {
    coreReply =
      coreReply +
      " From a broader perspective, practicing how to unpack the 'why' behind your viewpoint is one of the fastest ways to sound truly fluent.";
  }

  // Respect Feedback toggle & timing
  if (settings.feedbackEnabled && correction) {
    if (settings.feedbackTiming === 'immediate') {
      const tip =
        settings.feedbackLanguage === 'en'
          ? `Quick tip: try saying "${correction.improved}". `
          : `💡 小优化：可以说 "${correction.improved}"。`;
      return `${tip}${coreReply}`;
    }
    if (settings.feedbackTiming === 'periodic' && (turnIndex + 1) % 3 === 0) {
      return `✨ [3轮阶段复盘] 刚才最值得注意的一处升级是 "${correction.improved}"。回到话题：${coreReply}`;
    }
  }

  return coreReply;
}

export interface SessionEvaluationResult {
  score: ScoreBreakdown;
  topCorrections: CorrectionItem[];
}

export async function evaluateSession(
  messages: TranscriptMessage[],
  corrections: CorrectionItem[],
  settings: TutorSettings,
  topicTitle: string
): Promise<SessionEvaluationResult> {
  const userMsgs = messages.filter((m) => m.role === 'user');
  const transcriptText = messages
    .filter((m) => m.role !== 'system')
    .map((m) => `${m.role === 'user' ? 'Learner' : 'Tutor'}: ${m.text}`)
    .join('\n');

  // 1. Real Gemini whole-session evaluation & Top-3 curation
  if (settings.apiKey.trim() && userMsgs.length > 0) {
    const prompt = `You are a certified CEFR & IELTS English speaking assessor.
Analyze the ENTIRE conversation transcript below accurately and specifically.
Target Level: ${settings.difficulty}
Topic: ${topicTitle}

Transcript:
${transcriptText}

STRICT FEEDBACK RULES:
1. Evaluate ONLY what the Learner actually said in the transcript above. Never invent errors they did not make, and never give generic boilerplate advice.
2. In "topCorrections", select AT MOST 3 items (0 to 3 items total). Prioritize:
   - Mistakes that appeared most frequently across the conversation, OR
   - The single most impactful/useful grammar fixes or native upgrades.
   - Deduplicate: each item must address a distinct, concrete point from the learner's actual sentences.
3. For each item in "topCorrections", set "priorityTag" in Chinese (e.g. "高频错误 · 出现2次", "核心语法纠正", "最实用地道升级").
4. In "strengths" and "improvements", cite specific phrasing or patterns from this exact conversation (2 concise Chinese bullets each).

Return STRICT JSON with this exact schema:
{
  "overall": 0-100 integer,
  "fluency": 0-100 integer,
  "grammar": 0-100 integer,
  "vocabulary": 0-100 integer,
  "naturalness": 0-100 integer,
  "estimatedCefr": "A1"|"A2"|"B1"|"B2"|"C1"|"C2",
  "summary": "2-sentence specific Chinese summary referencing what the learner actually discussed",
  "strengths": ["specific Chinese bullet 1", "specific Chinese bullet 2"],
  "improvements": ["specific Chinese bullet 1", "specific Chinese bullet 2"],
  "topCorrections": [
    {
      "original": "exact sentence or phrase from learner",
      "improved": "accurate, natural native version",
      "explanation": "concise Chinese explanation of why this matters",
      "category": "grammar"|"vocabulary"|"naturalness"|"fluency",
      "frequency": 1,
      "priorityTag": "高频错误 · 出现2次 | 核心语法纠正 | 最实用地道升级"
    }
  ]
}`;

    const parsed = await callGeminiJson<
      ScoreBreakdown & {
        topCorrections?: Array<{
          original: string;
          improved: string;
          explanation: string;
          category?: CorrectionItem['category'];
          frequency?: number;
          priorityTag?: string;
        }>;
      }
    >(settings.apiKey, settings.evalModel, prompt, 0.25);

    if (parsed && typeof parsed.overall === 'number') {
      const topCorrections: CorrectionItem[] = Array.isArray(parsed.topCorrections)
        ? parsed.topCorrections
            .filter((c) => c.original && c.improved && c.original.trim() !== c.improved.trim())
            .slice(0, 3)
            .map((c, idx) => ({
              id: `top-corr-${Date.now()}-${idx}`,
              original: c.original.trim(),
              improved: c.improved.trim(),
              explanation: c.explanation?.trim() || '更自然地道的母语表达。',
              category: c.category || 'naturalness',
              timestamp: Date.now(),
              topicTitle,
              frequency: c.frequency || 1,
              priorityTag: c.priorityTag || '最实用地道升级',
            }))
        : curateTopCorrections(corrections, 3);

      return {
        score: {
          overall: Math.round(parsed.overall),
          fluency: Math.round(parsed.fluency ?? parsed.overall),
          grammar: Math.round(parsed.grammar ?? parsed.overall),
          vocabulary: Math.round(parsed.vocabulary ?? parsed.overall),
          naturalness: Math.round(parsed.naturalness ?? parsed.overall),
          estimatedCefr: parsed.estimatedCefr || settings.difficulty,
          summary: parsed.summary || '整体交流流畅自然，表达意图清晰。',
          strengths:
            Array.isArray(parsed.strengths) && parsed.strengths.length > 0
              ? parsed.strengths.slice(0, 3)
              : ['能够围绕主题自然展开观点并回应追问'],
          improvements:
            Array.isArray(parsed.improvements) && parsed.improvements.length > 0
              ? parsed.improvements.slice(0, 3)
              : ['继续保持高频开口输出，留意动词时态与固定搭配'],
        },
        topCorrections,
      };
    }
  }

  // 2. Local fallback: scan all user turns for recurring rules, rank & strictly cap at Top 3
  const allDetected: CorrectionItem[] = [...corrections];
  for (const msg of userMsgs) {
    for (const rule of LOCAL_CORRECTION_RULES) {
      if (rule.regex.test(msg.text)) {
        const alreadyCapturedForMsg = allDetected.some(
          (c) => c.original === msg.text && c.explanation === rule.explanation
        );
        if (!alreadyCapturedForMsg) {
          allDetected.push({
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            original: msg.text,
            improved: rule.improved(msg.text),
            explanation: rule.explanation,
            category: rule.category,
            timestamp: msg.timestamp,
            topicTitle,
          });
        }
      }
    }
  }

  const topCorrections = curateTopCorrections(allDetected, 3);

  const allWords = userMsgs.flatMap((m) => m.text.toLowerCase().match(/[a-z']+/g) || []);
  const uniqueWords = new Set(allWords);
  const avgWordsPerTurn = userMsgs.length > 0 ? allWords.length / userMsgs.length : 0;
  const lexicalRatio = allWords.length > 0 ? uniqueWords.size / allWords.length : 0.6;
  const grammarIssues = topCorrections.filter((c) => c.category === 'grammar').length;

  const fluency = Math.min(
    96,
    Math.max(66, Math.round(72 + Math.min(18, avgWordsPerTurn * 1.1) + userMsgs.length * 1.5))
  );
  const grammar = Math.min(
    96,
    Math.max(64, Math.round(90 - grammarIssues * 7 + Math.min(5, userMsgs.length)))
  );
  const vocabulary = Math.min(
    95,
    Math.max(65, Math.round(68 + lexicalRatio * 24 + Math.min(8, uniqueWords.size * 0.25)))
  );
  const naturalness = Math.min(
    95,
    Math.max(68, Math.round(78 + Math.min(14, avgWordsPerTurn * 0.7) - topCorrections.length * 2))
  );
  const overall = Math.round(
    fluency * 0.28 + grammar * 0.25 + vocabulary * 0.23 + naturalness * 0.24
  );

  const estimatedCefr: DifficultyLevel =
    overall >= 92
      ? 'C2'
      : overall >= 86
      ? 'C1'
      : overall >= 80
      ? 'B2'
      : overall >= 73
      ? 'B1'
      : overall >= 66
      ? 'A2'
      : 'A1';

  const longestTurn = [...userMsgs].sort((a, b) => b.text.length - a.text.length)[0]?.text ?? '';
  const quotedSnippet =
    longestTurn.length > 48 ? `"${longestTurn.slice(0, 48)}..."` : longestTurn ? `"${longestTurn}"` : '';

  return {
    score: {
      overall,
      fluency,
      grammar,
      vocabulary,
      naturalness,
      estimatedCefr,
      summary: `本次围绕「${topicTitle}」完成 ${userMsgs.length} 轮对话（平均每轮 ${Math.round(
        avgWordsPerTurn
      )} 词），估算水平 ${estimatedCefr}。已为你精选出最值得优先消化的 ${
        topCorrections.length
      } 条高价值反馈。`,
      strengths: [
        quotedSnippet
          ? `在 ${quotedSnippet} 中表达意图完整，能直接回应主题`
          : `能够围绕「${topicTitle}」自然推进对话`,
        uniqueWords.size >= 18
          ? `用词丰富度不错（本轮共使用 ${uniqueWords.size} 个不同词汇）`
          : '句子结构清晰直接，沟通效率高',
      ],
      improvements: [
        topCorrections.length > 0
          ? `优先掌握下方精选的 ${topCorrections.length} 条高频/实用替换表达（例如：${topCorrections[0].improved}）`
          : '表达准确率很高！下一次可以尝试使用更长的复合句或举具体例子展开观点',
        avgWordsPerTurn < 12
          ? '目前单轮回复偏短，建议每轮多补充一句原因或细节（because / for example）'
          : '可以在结尾主动反问对方，让真实对话节奏更自然',
      ],
    },
    topCorrections,
  };
}
