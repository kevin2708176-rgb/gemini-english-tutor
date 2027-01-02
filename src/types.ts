export type UiLanguage = 'zh' | 'ja';

export type DifficultyLevel =
  | 'EIKEN_JR'
  | 'EIKEN_5'
  | 'EIKEN_4'
  | 'EIKEN_3'
  | 'EIKEN_PRE2'
  | 'EIKEN_2'
  | 'EIKEN_PRE1'
  | 'EIKEN_1'
  | 'A1'
  | 'A2'
  | 'B1'
  | 'B2'
  | 'C1'
  | 'C2';

export type ResponseLength = 'brief' | 'balanced' | 'detailed';

export type FeedbackTiming = 'immediate' | 'periodic' | 'end_of_session';

export type FeedbackLanguage = 'bilingual' | 'zh' | 'ja' | 'en';

export type GeminiVoiceName = 'Aoede' | 'Kore' | 'Puck' | 'Charon' | 'Zephyr' | 'Fenrir';

export interface TeacherVoice {
  id: GeminiVoiceName;
  name: string;
  title: string;
  titleJa: string;
  accent: string;
  accentJa: string;
  tone: string;
  description: string;
  descriptionJa: string;
  avatarBg: string;
  accentColor: string;
  sampleLine: string;
  speechPitch: number;
  speechRate: number;
  gender: 'female' | 'male';
}

export interface TopicPreset {
  id: string;
  title: string;
  titleJa: string;
  titleEn: string;
  category: 'daily' | 'work' | 'exam' | 'travel' | 'debate' | 'webpage' | 'custom';
  categoryLabel: string;
  categoryLabelJa: string;
  description: string;
  descriptionJa: string;
  suggestedLevel: DifficultyLevel;
  rolePrompt: string;
  openingLine: string;
  sampleUserReplies: string[];
}

export interface TutorSettings {
  uiLanguage: UiLanguage;
  apiKey: string;
  liveModel: string;
  evalModel: string;
  difficulty: DifficultyLevel;
  responseLength: ResponseLength;
  feedbackEnabled: boolean;
  feedbackTiming: FeedbackTiming;
  feedbackLanguage: FeedbackLanguage;
  voice: GeminiVoiceName;
  selectedTopicId: string;
  customTopicTitle: string;
  customTopicScenario: string;
  webpageUrl: string;
  webpageTitle: string;
  webpageSummary: string;
  autoSaveFeedback: boolean;
  demoVoiceOutput: boolean;
}

export interface CorrectionItem {
  id: string;
  original: string;
  improved: string;
  explanation: string;
  category: 'grammar' | 'vocabulary' | 'naturalness' | 'fluency';
  timestamp: number;
  topicTitle?: string;
  saved?: boolean;
  frequency?: number;
  priorityTag?: string;
}

export interface TranscriptMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: number;
  correction?: CorrectionItem;
  interrupted?: boolean;
}

export interface ScoreBreakdown {
  overall: number;
  fluency: number;
  grammar: number;
  vocabulary: number;
  naturalness: number;
  estimatedCefr: DifficultyLevel;
  passed: boolean;
  passThreshold: number;
  summary: string;
  strengths: string[];
  improvements: string[];
}

export interface HintSuggestion {
  english: string;
  translation: string;
  note?: string;
}

export interface SavedSession {
  id: string;
  createdAt: number;
  durationSec: number;
  topicTitle: string;
  difficulty: DifficultyLevel;
  voice: GeminiVoiceName;
  feedbackTiming: FeedbackTiming;
  mode: 'live' | 'demo';
  messages: TranscriptMessage[];
  corrections: CorrectionItem[];
  score: ScoreBreakdown;
}

export interface GrammarRecord {
  id: string;
  original: string;
  improved: string;
  explanation: string;
  topicTitle: string;
  occurrences: number;
  lastSeenAt: number;
  sessionId: string;
}

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'error';

export type DuplexState = 'idle' | 'listening' | 'speaking' | 'interrupted' | 'thinking';
