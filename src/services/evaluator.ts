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
      feedbackInstruction = `FEEDBACK MODE: IMMEDIATE. After every user turn, if there is a grammar mistake or a much more natural native phrasing, briefly and warmly mention 1 quick suggestion (${langHint}) before continuing the conversation naturally.`;
    } else if (settings.feedbackTiming === 'periodic') {
      feedbackInstruction = `FEEDBACK MODE: PERIODIC. Keep turns 1 and 2 purely conversational with no interruptions. On every 3rd user turn, give a short 2-point mini-review of the user's recent phrasing (${langHint}), then continue the conversation.`;
    } else {
      feedbackInstruction =
        'FEEDBACK MODE: END OF SESSION ONLY. Do NOT interrupt or correct the user during the conversation. Keep the dialogue flowing smoothly; detailed feedback will be presented after the session ends.';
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

interface PatternRule {
  regex: RegExp;
  improved: (text: string) => string;
  explanation: string;
  category: CorrectionItem['category'];
}

const DEMO_CORRECTION_RULES: PatternRule[] = [
  {
    regex: /\bleaded\b/i,
    improved: (t) => t.replace(/\bleaded\b/gi, 'led').replace(/\bmore fast\b/gi, 'faster'),
    explanation: '动词 lead 的过去式是不规则变化 led（不是 leaded）；形容词 fast 的比较级是 faster。',
    category: 'grammar',
  },
  {
    regex: /\bmore fast\b/i,
    improved: (t) => t.replace(/\bmore fast\b/gi, 'faster'),
    explanation: '单音节形容词 fast 的比较级直接加 -er，用 faster 更地道。',
    category: 'grammar',
  },
  {
    regex: /\byesterday night\b/i,
    improved: (t) => t.replace(/\byesterday night\b/gi, 'last night'),
    explanation: '英语中“昨晚”习惯说 last night，而不是 yesterday night。',
    category: 'naturalness',
  },
  {
    regex: /\beveryday\b/i,
    improved: (t) => t.replace(/\beveryday\b/gi, 'every day'),
    explanation: '作时间状语“每天”时应分开写为 every day；合写的 everyday 是形容词（如 everyday life）。',
    category: 'grammar',
  },
  {
    regex: /\bcontact friends easy\b/i,
    improved: (t) =>
      t.replace(/\bcontact friends easy\b/gi, 'stay in touch with friends effortlessly'),
    explanation: '修饰动词需用副词 easily / effortlessly；用 stay in touch with 比 contact 更自然地道。',
    category: 'naturalness',
  },
  {
    regex: /\bdepend on phone\b/i,
    improved: (t) => t.replace(/\bdepend on phone\b/gi, 'rely heavily on their smartphones'),
    explanation: '可数名词 phone 需要冠词或复数形式；rely heavily on smartphones 是更高级的 B2/C1 搭配。',
    category: 'vocabulary',
  },
  {
    regex: /\brestaurant recommend\b/i,
    improved: (t) => t.replace(/\brestaurant recommend\b/gi, 'restaurant recommendations'),
    explanation: '此处需要名词形式 recommendations，可以说 "Do you have any good restaurant recommendations nearby?"',
    category: 'grammar',
  },
  {
    regex: /\bif AI do\b/i,
    improved: (t) => t.replace(/\bif AI do\b/gi, 'if AI handles'),
    explanation: 'AI 作第三人称单数主语，动词需用三单形式 does / handles。',
    category: 'grammar',
  },
  {
    regex: /\bvery tired\b/i,
    improved: (t) => t.replace(/\bvery tired\b/gi, 'completely exhausted'),
    explanation: '用 completely exhausted 或 worn out 替代 very tired，可以让口语表达更有画面感与词汇丰富度。',
    category: 'vocabulary',
  },
];

export async function analyzeUserTurn(
  userText: string,
  settings: TutorSettings,
  topicTitle: string
): Promise<CorrectionItem | null> {
  const trimmed = userText.trim();
  if (!trimmed || trimmed.split(/\s+/).length < 3) return null;

  // Try real Gemini evaluation if API key is provided
  if (settings.apiKey.trim()) {
    try {
      const prompt = `You are an expert English speaking coach. Analyze the learner's spoken utterance at CEFR ${settings.difficulty} level in the topic "${topicTitle}".
Utterance: "${trimmed}"
If the sentence has a grammar error, awkward phrasing, or could be upgraded to sound noticeably more natural at ${settings.difficulty}+ level, return JSON:
{"hasIssue": true, "improved": "...", "explanation": "concise Chinese explanation with key English phrase", "category": "grammar|vocabulary|naturalness|fluency"}
If it is already completely natural and accurate, return {"hasIssue": false}.`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          settings.evalModel || 'gemini-2.5-flash'
        )}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.2,
            },
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.hasIssue && parsed.improved) {
            return {
              id: `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              original: trimmed,
              improved: parsed.improved,
              explanation: parsed.explanation || '更地道的母语表达建议。',
              category: parsed.category || 'naturalness',
              timestamp: Date.now(),
              topicTitle,
            };
          }
          return null;
        }
      }
    } catch {
      // Fall back to local heuristic below
    }
  }

  // Local intelligent demo analyzer
  for (const rule of DEMO_CORRECTION_RULES) {
    if (rule.regex.test(trimmed)) {
      return {
        id: `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        original: trimmed,
        improved: rule.improved(trimmed),
        explanation: rule.explanation,
        category: rule.category,
        timestamp: Date.now(),
        topicTitle,
      };
    }
  }

  // Provide an occasional naturalness upgrade for longer sentences
  if (trimmed.split(/\s+/).length >= 8 && !trimmed.toLowerCase().includes("i'd say")) {
    return {
      id: `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      original: trimmed,
      improved: `Honestly, ${trimmed.charAt(0).toLowerCase()}${trimmed.slice(1)}`,
      explanation: '表达清晰准确！在句首加入 Honestly / Personally 等口语话语标记词，可以让语流更像母语者。',
      category: 'fluency',
      timestamp: Date.now(),
      topicTitle,
    };
  }

  return null;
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
      return `✨ [3轮阶段复盘] 你刚才的表达很流畅，建议把这句升级为 "${correction.improved}" 会更地道！回到话题：${coreReply}`;
    }
  }

  return coreReply;
}

export async function evaluateSession(
  messages: TranscriptMessage[],
  corrections: CorrectionItem[],
  settings: TutorSettings,
  topicTitle: string
): Promise<ScoreBreakdown> {
  const userMsgs = messages.filter((m) => m.role === 'user');
  const transcriptText = messages
    .filter((m) => m.role !== 'system')
    .map((m) => `${m.role === 'user' ? 'Learner' : 'Tutor'}: ${m.text}`)
    .join('\n');

  // If API Key is present and we have conversation content, use Gemini for real scoring
  if (settings.apiKey.trim() && userMsgs.length > 0) {
    try {
      const prompt = `You are a certified CEFR & IELTS English speaking assessor.
Evaluate the learner's performance in this English conversation.
Target Level: ${settings.difficulty}
Topic: ${topicTitle}

Transcript:
${transcriptText}

Return STRICT JSON with this exact schema:
{
  "overall": 0-100 integer,
  "fluency": 0-100 integer,
  "grammar": 0-100 integer,
  "vocabulary": 0-100 integer,
  "naturalness": 0-100 integer,
  "estimatedCefr": "A1"|"A2"|"B1"|"B2"|"C1"|"C2",
  "summary": "2-sentence encouraging Chinese summary of performance",
  "strengths": ["Chinese bullet 1", "Chinese bullet 2"],
  "improvements": ["Chinese bullet 1", "Chinese bullet 2"]
}`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          settings.evalModel || 'gemini-2.5-flash'
        )}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.3,
            },
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (typeof parsed.overall === 'number') {
            return {
              overall: Math.round(parsed.overall),
              fluency: Math.round(parsed.fluency ?? parsed.overall),
              grammar: Math.round(parsed.grammar ?? parsed.overall),
              vocabulary: Math.round(parsed.vocabulary ?? parsed.overall),
              naturalness: Math.round(parsed.naturalness ?? parsed.overall),
              estimatedCefr: parsed.estimatedCefr || settings.difficulty,
              summary: parsed.summary || '整体交流流畅自然，表达意图清晰。',
              strengths: Array.isArray(parsed.strengths) ? parsed.strengths : ['开口积极，能够自然承接话题'],
              improvements: Array.isArray(parsed.improvements)
                ? parsed.improvements
                : ['可进一步丰富高阶连接词与地道搭配'],
            };
          }
        }
      }
    } catch {
      // Fallback to local scorer
    }
  }

  // Deterministic, realistic local multi-dimensional scorer
  const allWords = userMsgs
    .flatMap((m) => m.text.toLowerCase().match(/[a-z']+/g) || []);
  const uniqueWords = new Set(allWords);
  const avgWordsPerTurn = userMsgs.length > 0 ? allWords.length / userMsgs.length : 0;
  const lexicalRatio = allWords.length > 0 ? uniqueWords.size / allWords.length : 0.6;
  const grammarIssues = corrections.filter((c) => c.category === 'grammar').length;

  const fluency = Math.min(96, Math.max(66, Math.round(72 + Math.min(18, avgWordsPerTurn * 1.1) + userMsgs.length * 1.5)));
  const grammar = Math.min(96, Math.max(64, Math.round(88 - grammarIssues * 6 + Math.min(6, userMsgs.length))));
  const vocabulary = Math.min(95, Math.max(65, Math.round(68 + lexicalRatio * 24 + Math.min(8, uniqueWords.size * 0.25))));
  const naturalness = Math.min(95, Math.max(68, Math.round(76 + Math.min(14, avgWordsPerTurn * 0.7) - corrections.length * 2)));
  const overall = Math.round(fluency * 0.28 + grammar * 0.25 + vocabulary * 0.23 + naturalness * 0.24);

  const estimatedCefr: DifficultyLevel =
    overall >= 92 ? 'C2' : overall >= 86 ? 'C1' : overall >= 80 ? 'B2' : overall >= 73 ? 'B1' : overall >= 66 ? 'A2' : 'A1';

  return {
    overall,
    fluency,
    grammar,
    vocabulary,
    naturalness,
    estimatedCefr,
    summary: `本次围绕「${topicTitle}」共完成 ${userMsgs.length} 轮口语输出，平均每轮 ${Math.round(
      avgWordsPerTurn
    )} 词，综合表现达到 ${estimatedCefr} 水平。表达自然积极，建议重点消化下方收集的地道替换表达。`,
    strengths: [
      `对话回应连贯，能够围绕「${topicTitle}」持续展开观点`,
      uniqueWords.size >= 18
        ? `词汇运用较丰富（共使用 ${uniqueWords.size} 个不同词汇）`
        : '基础句型结构清晰，核心信息传达准确',
    ],
    improvements: [
      grammarIssues > 0
        ? `留意动词时态与单复数细节（本次捕捉到 ${grammarIssues} 处语法优化点）`
        : '可以尝试加入更多转折与举例连接词（如 "To be honest", "On the flip side"）',
      '尝试拉长单轮输出，在回答后主动反问或补充具体场景细节',
    ],
  };
}
