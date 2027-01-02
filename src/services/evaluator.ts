import {
  CorrectionItem,
  DifficultyLevel,
  HintSuggestion,
  ScoreBreakdown,
  TopicPreset,
  TranscriptMessage,
  TutorSettings,
} from '../types';
import { DIFFICULTY_OPTIONS, RESPONSE_LENGTH_OPTIONS, TEACHER_VOICES } from '../data/presets';

export function getDifficultyOption(level: DifficultyLevel) {
  return DIFFICULTY_OPTIONS.find((d) => d.id === level) ?? DIFFICULTY_OPTIONS[1];
}

export function buildSystemInstruction(settings: TutorSettings, topic: TopicPreset): string {
  const diff = getDifficultyOption(settings.difficulty);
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
      settings.feedbackLanguage === 'ja'
        ? 'Give explanations in concise, friendly Japanese.'
        : settings.feedbackLanguage === 'zh'
        ? 'Give explanations in concise Chinese.'
        : settings.feedbackLanguage === 'en'
        ? 'Give explanations in clear English.'
        : settings.uiLanguage === 'ja'
        ? 'Give brief bilingual (English + Japanese) tips.'
        : 'Give brief bilingual (English + Chinese) tips.';

    if (settings.feedbackTiming === 'immediate') {
      feedbackInstruction = `FEEDBACK MODE: IMMEDIATE (STRICT QUALITY). Only give feedback if the user made a genuine grammar mistake, awkward phrasing, or has a high-value native upgrade. If their sentence is already natural and accurate for their level, do NOT nitpick or invent filler tips—just continue the conversation. Never repeat a tip you already gave earlier. Keep any tip to 1 concise point (${langHint}).`;
    } else if (settings.feedbackTiming === 'periodic') {
      feedbackInstruction = `FEEDBACK MODE: PERIODIC (TOP 3 MAX). Keep turns 1 and 2 purely conversational with no interruptions. On every 3rd user turn, give a focused mini-review of AT MOST 3 points, prioritizing the most frequent mistakes or most useful natural upgrades (${langHint}). Never repeat earlier tips.`;
    } else {
      feedbackInstruction =
        'FEEDBACK MODE: END OF SESSION ONLY. Do NOT interrupt or correct the user during the conversation. Keep the dialogue flowing smoothly; detailed top-3 feedback will be presented after the session ends.';
    }
  }

  return [
    `You are ${teacher?.name ?? 'Clara'}, an encouraging, warm, full-duplex English speaking tutor powered by Gemini.`,
    `Tone & Persona: ${teacher?.tone ?? 'Warm & Clear'} (${teacher?.accent ?? 'American English'}).`,
    `Difficulty Guidance: ${diff.promptGuide}`,
    `Response Length Rule: ${len?.promptRule ?? 'Keep responses 2-4 sentences.'}`,
    topicInstruction,
    feedbackInstruction,
    'Full-Duplex Rule: Be natural, conversational, and receptive to interruptions. If the user interrupts you, stop immediately and respond to their new point gracefully. Always speak primarily in English unless giving brief feedback in the requested language.',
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

function getExplanationLanguageName(settings: TutorSettings): 'Japanese' | 'Chinese' | 'English' {
  if (settings.feedbackLanguage === 'ja') return 'Japanese';
  if (settings.feedbackLanguage === 'zh') return 'Chinese';
  if (settings.feedbackLanguage === 'en') return 'English';
  return settings.uiLanguage === 'ja' ? 'Japanese' : 'Chinese';
}

interface PatternRule {
  ruleId: string;
  regex: RegExp;
  improved: (text: string) => string;
  explanationZh: string;
  explanationJa: string;
  category: CorrectionItem['category'];
}

const LOCAL_CORRECTION_RULES: PatternRule[] = [
  {
    ruleId: 'irreg-lead',
    regex: /\bleaded\b/i,
    improved: (t) => t.replace(/\bleaded\b/gi, 'led').replace(/\bmore fast\b/gi, 'faster'),
    explanationZh: '动词 lead 的过去式是不规则变化 led（不是 leaded）。',
    explanationJa: '動詞 lead の過去形は不規則変化で led です（leaded は誤り）。',
    category: 'grammar',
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
    explanationZh: '单音节或常见不规则形容词的比较级不用 more，直接用 faster / better / easier。',
    explanationJa: '短い形容詞や不規則変化の比較級は more を付けず faster / better / easier を使います。',
    category: 'grammar',
  },
  {
    ruleId: 'am-agree',
    regex: /\b(i am|i'm|we are)\s+agree\b/i,
    improved: (t) =>
      t.replace(/\b(i am|i'm)\s+agree\b/gi, 'I agree').replace(/\bwe are\s+agree\b/gi, 'we agree'),
    explanationZh: 'agree 本身是动词，直接说 I agree 即可，不需要加 be 动词 am/are。',
    explanationJa: 'agree は一般動詞なので be動詞（am/are）は不要です。I agree と言います。',
    category: 'grammar',
  },
  {
    ruleId: 'discuss-about',
    regex: /\bdiscuss(ed|ing)?\s+about\b/i,
    improved: (t) => t.replace(/\bdiscuss(ed|ing)?\s+about\b/gi, 'discuss$1'),
    explanationZh: 'discuss 是及物动词，后面直接接话题，不需要加介词 about。',
    explanationJa: 'discuss は他動詞なので about は不要で、そのまま目的語を続けます。',
    category: 'grammar',
  },
  {
    ruleId: 'go-to-home',
    regex: /\bgo(ing|es)?\s+to\s+home\b/i,
    improved: (t) => t.replace(/\bgo(ing|es)?\s+to\s+home\b/gi, 'go$1 home'),
    explanationZh: 'home 作地点副词时前面不加 to，直接说 go home。',
    explanationJa: 'home は副詞なので to は不要です。go home と言います。',
    category: 'grammar',
  },
  {
    ruleId: 'yesterday-night',
    regex: /\byesterday night\b/i,
    improved: (t) => t.replace(/\byesterday night\b/gi, 'last night'),
    explanationZh: '英语中“昨晚”习惯说 last night，而不是 yesterday night。',
    explanationJa: '「昨夜」は yesterday night ではなく last night と言うのが自然です。',
    category: 'naturalness',
  },
  {
    ruleId: 'everyday-adverb',
    regex: /\b(work|study|go|exercise|practice|overtime|almost)\b.*\beveryday\b/i,
    improved: (t) => t.replace(/\beveryday\b/gi, 'every day'),
    explanationZh: '作时间状语“每天”时应分开写为 every day；合写的 everyday 是形容词。',
    explanationJa: '「毎日」という副詞は every day（2語）にします。everyday は形容詞です。',
    category: 'grammar',
  },
  {
    ruleId: 'contact-easy',
    regex: /\bcontact friends easy\b/i,
    improved: (t) =>
      t.replace(/\bcontact friends easy\b/gi, 'stay in touch with friends easily'),
    explanationZh: '修饰动词需用副词 easily；用 stay in touch with 比 contact 更自然地道。',
    explanationJa: '動詞を修飾するので副詞 easily にします。stay in touch with がより自然です。',
    category: 'naturalness',
  },
  {
    ruleId: 'depend-on-phone',
    regex: /\bdepend on phone\b/i,
    improved: (t) => t.replace(/\bdepend on phone\b/gi, 'rely heavily on their smartphones'),
    explanationZh: '可数名词 phone 需加限定词或复数；rely heavily on smartphones 是更地道的表达。',
    explanationJa: '可算名詞 phone には冠詞か複数形が必要です。rely on smartphones が自然です。',
    category: 'vocabulary',
  },
  {
    ruleId: 'restaurant-recommend',
    regex: /\brestaurant recommend\b/i,
    improved: (t) => t.replace(/\brestaurant recommend\b/gi, 'restaurant recommendations'),
    explanationZh: '此处需要名词形式 recommendations（如 "any good restaurant recommendations?"）。',
    explanationJa: '名詞形 recommendations を使います（例：any good restaurant recommendations?）。',
    category: 'grammar',
  },
  {
    ruleId: 'if-ai-do',
    regex: /\bif AI do\b/i,
    improved: (t) => t.replace(/\bif AI do\b/gi, 'if AI handles'),
    explanationZh: 'AI 作第三人称单数主语，动词需用三单形式 does / handles。',
    explanationJa: 'AI は三人称単数なので動詞に s を付けて does / handles にします。',
    category: 'grammar',
  },
  {
    ruleId: 'very-tired',
    regex: /\bvery tired\b/i,
    improved: (t) => t.replace(/\bvery tired\b/gi, 'completely exhausted'),
    explanationZh: '用 completely exhausted 替代 very tired，表达更生动地道。',
    explanationJa: 'very tired の代わりに completely exhausted を使うとより自然な表現になります。',
    category: 'vocabulary',
  },
];

export async function analyzeUserTurn(
  userText: string,
  settings: TutorSettings,
  topicTitle: string,
  previousCorrections: CorrectionItem[] = []
): Promise<CorrectionItem | null> {
  const trimmed = userText.trim();
  if (!trimmed || trimmed.split(/\s+/).length < 2) return null;

  const expLang = getExplanationLanguageName(settings);
  const diff = getDifficultyOption(settings.difficulty);

  if (settings.apiKey.trim()) {
    const prevSummary =
      previousCorrections.length > 0
        ? `\nAlready given tips in this session (DO NOT repeat these same points):\n${previousCorrections
            .slice(-5)
            .map((c) => `- ${c.original} -> ${c.improved} (${c.explanation})`)
            .join('\n')}`
        : '';

    const prompt = `You are a strict, accurate English speaking coach evaluating a learner at ${diff.label} (${diff.sublabel}) in topic "${topicTitle}".
Learner utterance: "${trimmed}"${prevSummary}

Rules:
1. Only set hasIssue=true if there is a REAL grammar error, unnatural phrasing, or a genuinely useful upgrade for this exact sentence.
2. If the sentence is already natural and grammatically solid for ${diff.label}, return {"hasIssue": false}. Never invent filler tips.
3. Write "explanation" concisely in ${expLang} (with key English phrases).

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
          explanation:
            parsed.explanation?.trim() ||
            (expLang === 'Japanese' ? 'より自然な英語表現の提案です。' : '更地道的表达建议。'),
          category: parsed.category || 'naturalness',
          timestamp: Date.now(),
          topicTitle,
        };
      }
      return null;
    }
  }

  const isJa = expLang === 'Japanese';
  const alreadyGiven = new Set(previousCorrections.map((c) => c.explanation));
  for (const rule of LOCAL_CORRECTION_RULES) {
    if (rule.regex.test(trimmed)) {
      const exp = isJa ? rule.explanationJa : rule.explanationZh;
      if (alreadyGiven.has(exp)) continue;
      const improved = rule.improved(trimmed);
      if (improved.toLowerCase() === trimmed.toLowerCase()) continue;
      return {
        id: `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        original: trimmed,
        improved,
        explanation: exp,
        category: rule.category,
        timestamp: Date.now(),
        topicTitle,
      };
    }
  }

  return null;
}

export async function generateAnswerHints(
  lastAssistantText: string,
  settings: TutorSettings,
  topicTitle: string
): Promise<HintSuggestion[]> {
  const isJa = settings.uiLanguage === 'ja';
  const diff = getDifficultyOption(settings.difficulty);
  const question = lastAssistantText.trim() || `Start talking about "${topicTitle}".`;

  if (settings.apiKey.trim()) {
    const prompt = `You are a kind English tutor helping a learner (${diff.label} / ${diff.sublabel}) who doesn't know how to reply to the teacher's last message.
Topic: "${topicTitle}"
Teacher just said: "${question}"

Generate 3 helpful, natural English reply options that strictly match the learner's level (${diff.promptGuide}).
For EIKEN_JR or EIKEN_5 or A1, keep sentences VERY short and easy (4-8 simple words) so an elementary school student can repeat them aloud immediately!
Translate each option naturally into ${isJa ? 'Japanese' : 'Chinese'}.

Return STRICT JSON array:
[
  {"english": "...", "translation": "...", "note": "short optional speaking tip in ${isJa ? 'Japanese' : 'Chinese'}"}
]`;

    const parsed = await callGeminiJson<HintSuggestion[]>(
      settings.apiKey,
      settings.evalModel,
      prompt,
      0.5
    );
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.english) {
      return parsed.slice(0, 3);
    }
  }

  // Smart level-aware local fallback hints
  const isKidsOrBeginner =
    settings.difficulty === 'EIKEN_JR' ||
    settings.difficulty === 'EIKEN_5' ||
    settings.difficulty === 'A1';
  const qLower = question.toLowerCase();

  if (qLower.includes('weekend') || qLower.includes('like to do')) {
    return isKidsOrBeginner
      ? [
          {
            english: 'I like playing games on Saturday.',
            translation: isJa ? '土曜日にゲームをするのが好きです。' : '我喜欢周六玩游戏。',
          },
          {
            english: 'I play soccer with my friends.',
            translation: isJa ? '友だちとサッカーをします。' : '我和朋友一起踢足球。',
          },
          {
            english: 'I like eating ice cream with my family.',
            translation: isJa ? '家族とアイスクリームを食べるのが好きです。' : '我喜欢和家人一起吃冰淇淋。',
          },
        ]
      : [
          {
            english: 'I usually relax at home and watch a good movie on weekends.',
            translation: isJa ? '週末はたいてい家でゆっくり映画を見ます。' : '周末我通常在家放松看部好电影。',
          },
          {
            english: 'I like going to a cafe or taking a walk in the park.',
            translation: isJa ? 'カフェに行ったり公園を散歩したりするのが好きです。' : '我喜欢去咖啡馆或者在公园散步。',
          },
          {
            english: 'Actually, this weekend I want to catch up on sleep and study English.',
            translation: isJa ? '実は今週末はゆっくり寝て英語を勉強したいです。' : '其实这个周末我想补个觉再学学英语。',
          },
        ];
  }

  if (qLower.includes('smartphone') || qLower.includes('technology')) {
    return isKidsOrBeginner
      ? [
          {
            english: 'Yes, smartphones are very useful.',
            translation: isJa ? 'はい、スマホはとても便利です。' : '是的，智能手机非常有用。',
          },
          {
            english: 'I can study English on my phone.',
            translation: isJa ? 'スマホで英語を勉強できます。' : '我可以用手机学英语。',
          },
          {
            english: 'No, because people use phones too much.',
            translation: isJa ? 'いいえ、みんなスマホを使いすぎるからです。' : '不是，因为大家用手机太多了。',
          },
        ]
      : [
          {
            english: 'Yes, because students can quickly look up new words and learn online.',
            translation: isJa ? 'はい、生徒が新しい単語をすぐ調べてオンラインで学べるからです。' : '是的，因为学生可以快速查生词并在网上学习。',
          },
          {
            english: "I think it's helpful, as long as we set a time limit every day.",
            translation: isJa ? '毎日の時間制限を決めれば、とても役立つと思います。' : '只要每天设定使用时长，我觉得很有帮助。',
          },
          {
            english: 'On the other hand, too much screen time can make it hard to focus.',
            translation: isJa ? '一方で、画面を見すぎると集中しにくくなります。' : '另一方面，看屏幕太久会让人难以专注。',
          },
        ];
  }

  if (qLower.includes('name') || qLower.includes('hotel') || qLower.includes('flight')) {
    return [
      {
        english: 'Hi, my name is Ken. I have a reservation.',
        translation: isJa ? 'こんにちは、ケンです。予約しています。' : '你好，我叫 Ken，我有预订。',
      },
      {
        english: 'Can I check in now, please?',
        translation: isJa ? '今チェックインできますか？' : '请问我现在可以办理入住吗？',
      },
      {
        english: 'Could I have a quiet room, please?',
        translation: isJa ? '静かな部屋をお願いできますか？' : '可以给我一间安静的房间吗？',
      },
    ];
  }

  return isKidsOrBeginner
    ? [
        {
          english: 'Yes, I think so! It is very fun.',
          translation: isJa ? 'はい、そう思います！とても楽しいです。' : '是的，我也觉得！非常有趣。',
        },
        {
          english: 'I like it very much. How about you?',
          translation: isJa ? 'とても好きです。あなたはどうですか？' : '我非常喜欢。你呢？',
        },
        {
          english: 'Could you say that again slowly, please?',
          translation: isJa ? 'もう一度ゆっくり言ってもらえますか？' : '可以请你再慢慢说一遍吗？',
        },
      ]
    : [
        {
          english: "That's an interesting question. I'd say it depends on the situation.",
          translation: isJa ? '面白い質問ですね。状況によると思います。' : '这个问题很有趣，我觉得要看具体情况。',
        },
        {
          english: 'In my opinion, the most important part is keeping a good balance.',
          translation: isJa ? '私の意見では、バランスを保つことが一番大切です。' : '在我看来，最重要的是保持良好的平衡。',
        },
        {
          english: 'Could you give me a quick example so I can think about it?',
          translation: isJa ? '考えられるように、簡単な例を教えてもらえますか？' : '你能举个简单的例子让我思考一下吗？',
        },
      ];
}

export function curateTopCorrections(
  corrections: CorrectionItem[],
  maxItems = 3,
  isJa = false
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
      if (b.count !== a.count) return b.count - a.count;
      return (categoryWeight[b.item.category] ?? 1) - (categoryWeight[a.item.category] ?? 1);
    })
    .slice(0, maxItems)
    .map(({ item, count }) => ({
      ...item,
      frequency: count,
      priorityTag:
        item.priorityTag ||
        (count >= 2
          ? isJa
            ? `頻出ミス · ${count}回`
            : `高频问题 · 出现 ${count} 次`
          : item.category === 'grammar'
          ? isJa
            ? '重要文法チェック'
            : '核心语法纠正'
          : isJa
          ? '実用表現アップ'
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
  const isKids =
    settings.difficulty === 'EIKEN_JR' ||
    settings.difficulty === 'EIKEN_5' ||
    settings.difficulty === 'A1';
  let coreReply = '';

  if (topic.id === 'webpage') {
    const titleRef = settings.webpageTitle || 'this article';
    coreReply = `Good point about "${titleRef}"! What part of the article stood out to you the most?`;
  } else if (isKids) {
    if (lower.includes('soccer') || lower.includes('game') || lower.includes('play')) {
      coreReply = 'Wow, that sounds super fun! Do you play with your friends or your family?';
    } else if (lower.includes('pizza') || lower.includes('ice cream') || lower.includes('food')) {
      coreReply = 'Yummy! I love that too! What is your favorite drink?';
    } else {
      const kidsReplies = [
        'Great job! Tell me more! What color do you like?',
        'Nice! You spoke very well. Do you like animals?',
        'Awesome! What do you like to eat for lunch?',
      ];
      coreReply = kidsReplies[turnIndex % kidsReplies.length];
    }
  } else if (lower.includes('tired') || lower.includes('overtime') || lower.includes('busy')) {
    coreReply =
      "Oof, working overtime all week sounds really draining! What's your favorite way to unwind when you finally get some free time?";
  } else if (lower.includes('project') || lower.includes('payment') || lower.includes('team')) {
    coreReply =
      "Impressive ownership there! What was the trickiest bottleneck your team ran into, and how did you solve it?";
  } else if (lower.includes('room') || lower.includes('check in') || lower.includes('restaurant')) {
    coreReply =
      "Of course! I've assigned you a quiet corner room on the 8th floor. Would you also like a dinner recommendation nearby?";
  } else if (lower.includes('smartphone') || lower.includes('phone')) {
    coreReply =
      "That's a clear point! How many hours a day do you think is healthy for students to use smartphones?";
  } else {
    const fallbacks = [
      "That's a great point! Could you share a concrete example from your own experience?",
      "Totally makes sense! If you could change one thing about it, what would it be?",
      "Interesting take—how do people around you usually feel about that?",
    ];
    coreReply = fallbacks[turnIndex % fallbacks.length];
  }

  const sentences = coreReply.match(/[^.!?]+[.!?]+/g) || [coreReply];
  if (settings.responseLength === 'brief') {
    coreReply = sentences.slice(0, 1).join(' ').trim();
  } else if (settings.responseLength === 'detailed' && !isKids) {
    coreReply =
      coreReply +
      " Exploring the 'why' behind your viewpoint is one of the best ways to build natural fluency.";
  }

  if (settings.feedbackEnabled && correction) {
    const isJa = settings.uiLanguage === 'ja' || settings.feedbackLanguage === 'ja';
    if (settings.feedbackTiming === 'immediate') {
      const tip =
        settings.feedbackLanguage === 'en'
          ? `Quick tip: try "${correction.improved}". `
          : isJa
          ? `💡 ヒント：「${correction.improved}」と言うとより自然です。`
          : `💡 小优化：可以说 "${correction.improved}"。`;
      return `${tip}${coreReply}`;
    }
    if (settings.feedbackTiming === 'periodic' && (turnIndex + 1) % 3 === 0) {
      return isJa
        ? `✨ [3往復まとめ] 特に大事な言い換えは「${correction.improved}」です！では続けましょう：${coreReply}`
        : `✨ [3轮阶段复盘] 刚才最值得注意的一处升级是 "${correction.improved}"。回到话题：${coreReply}`;
    }
  }

  return coreReply;
}

export interface SessionEvaluationResult {
  score: ScoreBreakdown;
  topCorrections: CorrectionItem[];
}

/**
 * Checks whether a token looks like a plausible English word (not gibberish like "asdfghjkl" or "12345").
 */
function isPlausibleEnglishWord(word: string): boolean {
  const w = word.toLowerCase().replace(/^'+|'+$/g, '');
  if (!w) return false;
  if (w === 'i' || w === 'a') return true;
  if (w.length < 2 || w.length > 22) return false;
  // Must contain at least one vowel or y
  if (!/[aeiouy]/.test(w)) return false;
  // Reject 4+ identical consecutive letters or 5+ consecutive consonants
  if (/(.)\1{3,}/.test(w)) return false;
  if (/[bcdfghjklmnpqrstvwxz]{5,}/.test(w)) return false;
  return true;
}

const COMMON_ENGLISH_ANCHORS = new Set([
  'i', 'you', 'we', 'they', 'he', 'she', 'it', 'am', 'is', 'are', 'was', 'were',
  'have', 'has', 'had', 'do', 'does', 'did', 'can', 'will', 'would', 'could', 'should',
  'like', 'love', 'want', 'think', 'know', 'go', 'play', 'eat', 'study', 'work', 'make',
  'get', 'see', 'take', 'good', 'bad', 'yes', 'no', 'not', 'very', 'really', 'because',
  'and', 'but', 'so', 'the', 'a', 'an', 'in', 'on', 'at', 'to', 'for', 'with', 'my', 'your',
  'this', 'that', 'hello', 'hi', 'thanks', 'thank', 'please', 'maybe', 'about', 'from',
  'time', 'day', 'today', 'yesterday', 'tomorrow', 'weekend', 'school', 'friend', 'friends',
]);

export async function evaluateSession(
  messages: TranscriptMessage[],
  corrections: CorrectionItem[],
  settings: TutorSettings,
  topicTitle: string
): Promise<SessionEvaluationResult> {
  const userMsgs = messages.filter((m) => m.role === 'user');
  const diff = getDifficultyOption(settings.difficulty);
  const passThreshold = diff.passThreshold;
  const isJa = settings.uiLanguage === 'ja';
  const reportLang = isJa ? 'Japanese' : 'Chinese';

  const transcriptText = messages
    .filter((m) => m.role !== 'system')
    .map((m) => `${m.role === 'user' ? 'Learner' : 'Tutor'}: ${m.text}`)
    .join('\n');

  // 1. Real Gemini STRICT 0-100 official exam-style evaluation
  if (settings.apiKey.trim() && userMsgs.length > 0) {
    const prompt = `You are a STRICT official English speaking examiner (Japan Eiken & CEFR certified).
Evaluate the Learner's performance strictly from 0 to 100 starting from ZERO. Do NOT inflate scores!

Target Level: ${diff.label} (${diff.sublabel})
Pass Threshold: ${passThreshold} / 100
Topic: ${topicTitle}

Transcript:
${transcriptText}

STRICT 0–100 SCORING RUBRIC (MUST OBEY):
- 0 to 15: Nonsense, gibberish, random characters, non-English only, completely off-topic, or unintelligible noise.
- 16 to 39: Barely responds (only 1-2 isolated words, heavy silence, or fails to answer the tutor's questions).
- 40 to 59: Attempts English sentences relevant to the topic, but has major grammar/comprehension breakdowns below ${diff.label} standard.
- 60 to 74: Communicates clearly and answers questions appropriately at ${diff.label} level, with minor grammar/vocabulary slips.
- 75 to 89: Solid, fluent, accurate, natural responses clearly meeting/exceeding ${diff.label}.
- 90 to 100: Exceptional accuracy, rich vocabulary, effortless fluency.

FEEDBACK RULES:
1. Write summary, strengths, improvements, and topCorrections explanations in ${reportLang}.
2. In "topCorrections", select AT MOST 3 items (0 to 3 total), prioritizing the most frequent mistakes or most useful fixes from the Learner's actual sentences. Never invent errors they did not make.
3. Set "passed": true ONLY if overall >= ${passThreshold}.
4. Set "estimatedCefr" to one of: "EIKEN_JR","EIKEN_5","EIKEN_4","EIKEN_3","EIKEN_PRE2","EIKEN_2","EIKEN_PRE1","EIKEN_1","A1","A2","B1","B2","C1","C2".

Return STRICT JSON:
{
  "overall": 0-100 integer,
  "fluency": 0-100 integer,
  "grammar": 0-100 integer,
  "vocabulary": 0-100 integer,
  "naturalness": 0-100 integer,
  "estimatedCefr": "${settings.difficulty}",
  "passed": boolean,
  "summary": "2-sentence honest ${reportLang} evaluation citing what the learner actually said",
  "strengths": ["specific ${reportLang} bullet (or honest note if none)"],
  "improvements": ["specific ${reportLang} bullet 1", "specific ${reportLang} bullet 2"],
  "topCorrections": [
    {
      "original": "exact learner sentence",
      "improved": "accurate natural English",
      "explanation": "concise ${reportLang} explanation",
      "category": "grammar"|"vocabulary"|"naturalness"|"fluency",
      "frequency": 1,
      "priorityTag": "${isJa ? '頻出ミス | 重要文法 | 実用表現' : '高频错误 | 核心语法 | 最实用升级'}"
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
    >(settings.apiKey, settings.evalModel, prompt, 0.15);

    if (parsed && typeof parsed.overall === 'number') {
      const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
      const overall = clamp(parsed.overall);
      const topCorrections: CorrectionItem[] = Array.isArray(parsed.topCorrections)
        ? parsed.topCorrections
            .filter((c) => c.original && c.improved && c.original.trim() !== c.improved.trim())
            .slice(0, 3)
            .map((c, idx) => ({
              id: `top-corr-${Date.now()}-${idx}`,
              original: c.original.trim(),
              improved: c.improved.trim(),
              explanation: c.explanation?.trim() || '',
              category: c.category || 'naturalness',
              timestamp: Date.now(),
              topicTitle,
              frequency: c.frequency || 1,
              priorityTag: c.priorityTag || (isJa ? '実用表現アップ' : '最实用地道升级'),
            }))
        : curateTopCorrections(corrections, 3, isJa);

      return {
        score: {
          overall,
          fluency: clamp(parsed.fluency ?? overall),
          grammar: clamp(parsed.grammar ?? overall),
          vocabulary: clamp(parsed.vocabulary ?? overall),
          naturalness: clamp(parsed.naturalness ?? overall),
          estimatedCefr: parsed.estimatedCefr || settings.difficulty,
          passed: overall >= passThreshold,
          passThreshold,
          summary: parsed.summary || '',
          strengths:
            Array.isArray(parsed.strengths) && parsed.strengths.length > 0
              ? parsed.strengths.slice(0, 3)
              : [isJa ? '英語で応答しようと挑戦しました。' : '尝试用英语进行互动回应。'],
          improvements:
            Array.isArray(parsed.improvements) && parsed.improvements.length > 0
              ? parsed.improvements.slice(0, 3)
              : [isJa ? '短い文から正確に組み立てる練習を続けましょう。' : '建议从简短完整的英语句子开始练习。'],
        },
        topCorrections,
      };
    }
  }

  // 2. STRICT 0-based local fallback evaluator (zero score inflation!)
  const allDetected: CorrectionItem[] = [...corrections];
  for (const msg of userMsgs) {
    for (const rule of LOCAL_CORRECTION_RULES) {
      if (rule.regex.test(msg.text)) {
        const exp = isJa ? rule.explanationJa : rule.explanationZh;
        const already = allDetected.some(
          (c) => c.original === msg.text && c.explanation === exp
        );
        if (!already) {
          allDetected.push({
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            original: msg.text,
            improved: rule.improved(msg.text),
            explanation: exp,
            category: rule.category,
            timestamp: msg.timestamp,
            topicTitle,
          });
        }
      }
    }
  }
  const topCorrections = curateTopCorrections(allDetected, 3, isJa);

  const rawJoined = userMsgs.map((m) => m.text).join(' ');
  const nonAsciiChars = (rawJoined.match(/[^\x00-\x7F]/g) || []).length;
  const rawTokens = rawJoined.trim().split(/\s+/).filter(Boolean);
  const latinWords = rawJoined.toLowerCase().match(/[a-z']+/g) || [];
  const plausibleWords = latinWords.filter(isPlausibleEnglishWord);
  const anchorHits = plausibleWords.filter((w) => COMMON_ENGLISH_ANCHORS.has(w)).length;
  const uniquePlausible = new Set(plausibleWords);

  const totalChars = Math.max(1, rawJoined.replace(/\s+/g, '').length);
  const asciiRatio = 1 - nonAsciiChars / totalChars;
  const validTokenRatio = rawTokens.length > 0 ? plausibleWords.length / rawTokens.length : 0;
  const anchorRatio = plausibleWords.length > 0 ? anchorHits / plausibleWords.length : 0;
  const avgValidWordsPerTurn = userMsgs.length > 0 ? plausibleWords.length / userMsgs.length : 0;

  // Detect gibberish / non-English / meaningless spam -> STRICT 0-15 score!
  const isGibberishOrNonEnglish =
    plausibleWords.length < 2 ||
    asciiRatio < 0.45 ||
    validTokenRatio < 0.4 ||
    (plausibleWords.length >= 4 && anchorHits === 0 && uniquePlausible.size < 4);

  if (isGibberishOrNonEnglish) {
    const tinyScore = plausibleWords.length === 0 ? 0 : Math.min(12, plausibleWords.length * 4);
    return {
      score: {
        overall: tinyScore,
        fluency: tinyScore,
        grammar: 0,
        vocabulary: tinyScore,
        naturalness: 0,
        estimatedCefr: 'EIKEN_JR',
        passed: false,
        passThreshold,
        summary: isJa
          ? `有効な英語の返答がほとんど確認できなかったため、厳格採点により ${tinyScore} 点（要復習）となりました。答えに迷ったときは「Hint 返答ヒント」を押して短い英文をマネしてみましょう！`
          : `本次未检测到有效的英文对话内容（包含过多非英语、无意义字符或过短片段），按 0 分起步严格评定为 ${tinyScore} 分（未达标）。不知道怎么说时可以点「Hint 回答提示」先听示范跟读！`,
        strengths: [
          isJa ? 'まずは会話セッションを開始できました。次は1文だけでも英語で話してみましょう！' : '已经迈出开口第一步，下次试着完整说出一句简单英文！',
        ],
        improvements: [
          isJa ? '意味の通る英語の単語・短い文（例：I like soccer.）で返答しましょう' : '请使用真实有效的英文句子回应问题（例如：I like soccer.）',
          isJa ? '迷ったら「Hint」ボタンでレベルに合ったお手本を聞いてマネできます' : '卡壳时随时按「Hint 回答提示」听发音并照着说',
        ],
      },
      topCorrections: [],
    };
  }

  // Strict 0-based scoring for real English attempts
  const isBeginnerLevel =
    settings.difficulty === 'EIKEN_JR' ||
    settings.difficulty === 'EIKEN_5' ||
    settings.difficulty === 'A1';
  const targetWordsPerTurn = isBeginnerLevel ? 5 : 10;
  const completenessRatio = Math.min(1, avgValidWordsPerTurn / targetWordsPerTurn);
  const lexicalDiversity = uniquePlausible.size / Math.max(1, plausibleWords.length);
  const grammarPenalty = topCorrections.filter((c) => c.category === 'grammar').length * 12;
  const otherPenalty = topCorrections.filter((c) => c.category !== 'grammar').length * 6;

  // Starts genuinely from 0 and earns points strictly for valid English output
  const fluency = Math.max(
    0,
    Math.min(
      95,
      Math.round(
        completenessRatio * 55 +
          Math.min(25, userMsgs.length * 7) +
          validTokenRatio * 15
      )
    )
  );
  const grammar = Math.max(
    0,
    Math.min(
      96,
      Math.round(
        (anchorRatio >= 0.15 ? 45 : 22) +
          completenessRatio * 42 +
          validTokenRatio * 10 -
          grammarPenalty
      )
    )
  );
  const vocabulary = Math.max(
    0,
    Math.min(
      95,
      Math.round(
        Math.min(48, uniquePlausible.size * (isBeginnerLevel ? 4.5 : 2.8)) +
          lexicalDiversity * 32 +
          validTokenRatio * 15
      )
    )
  );
  const naturalness = Math.max(
    0,
    Math.min(
      95,
      Math.round(
        completenessRatio * 45 +
          (anchorRatio >= 0.2 ? 32 : 16) +
          validTokenRatio * 15 -
          otherPenalty -
          grammarPenalty * 0.4
      )
    )
  );

  const overall = Math.max(
    0,
    Math.min(
      96,
      Math.round(fluency * 0.27 + grammar * 0.28 + vocabulary * 0.22 + naturalness * 0.23)
    )
  );
  const passed = overall >= passThreshold;

  const estimatedCefr: DifficultyLevel =
    overall >= 88
      ? 'C1'
      : overall >= 78
      ? 'B2'
      : overall >= 68
      ? 'B1'
      : overall >= 56
      ? 'A2'
      : overall >= 40
      ? 'EIKEN_5'
      : 'EIKEN_JR';

  return {
    score: {
      overall,
      fluency,
      grammar,
      vocabulary,
      naturalness,
      estimatedCefr,
      passed,
      passThreshold,
      summary: isJa
        ? `「${topicTitle}」（目標：${diff.labelJa}／合格基準 ${passThreshold}点）で ${userMsgs.length} 回発言し、厳格採点は ${overall} 点（${
            passed ? '合格 PASS' : '要復習 REVIEW'
          }）でした。${
            passed
              ? '目標レベルにしっかり届いています！'
              : 'もう少し長い英文や正確な文法を意識すると合格ラインに届きます。'
          }`
        : `本次围绕「${topicTitle}」（目标：${diff.label} / 合格线 ${passThreshold} 分）共回答 ${userMsgs.length} 轮，严格评定为 ${overall} 分（${
            passed ? '合格 PASS' : '未达标 · 需加强'
          }）。${
            passed
              ? '已达到当前级别要求，表现扎实！'
              : '距离当前级别的合格标准还有差距，建议重点练习完整句型与下方精选反馈。'
          }`,
      strengths: [
        isJa
          ? `有効な英単語を ${uniquePlausible.size} 種類使って意思を伝えようとしました`
          : `本次共有效运用了 ${uniquePlausible.size} 个不同英语词汇进行表达`,
        avgValidWordsPerTurn >= targetWordsPerTurn
          ? isJa
            ? `1回あたり平均 ${Math.round(avgValidWordsPerTurn)} 語で十分な発話量があります`
            : `单轮平均输出 ${Math.round(avgValidWordsPerTurn)} 词，表达量充足`
          : isJa
          ? 'まずは短いフレーズで反応できています'
          : '能够用基础短语回应外教提问',
      ],
      improvements: [
        topCorrections.length > 0
          ? isJa
            ? `下の厳選フィードバック（例：${topCorrections[0].improved}）を声に出して復習しましょう`
            : `重点消化下方精选反馈（例如：${topCorrections[0].improved}）`
          : isJa
          ? 'because や for example を使って理由を1文足すとさらに高得点になります'
          : '尝试用 because / for example 多补充一句原因或例子，提升完整度',
        avgValidWordsPerTurn < targetWordsPerTurn
          ? isJa
            ? `1回の返答が少し短め（平均 ${Math.round(avgValidWordsPerTurn)} 語）なので、主語＋動詞の完全な文で答えてみましょう`
            : `目前单轮回答偏短（平均 ${Math.round(avgValidWordsPerTurn)} 词），建议尽量用“主语+动词”的完整句子回答`
          : isJa
          ? '語尾に質問を返すとさらに自然な英会話になります'
          : '可以在回答后反问外教一句，增强真实互动感',
      ],
    },
    topCorrections,
  };
}
