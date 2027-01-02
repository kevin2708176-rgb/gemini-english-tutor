import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ConnectionState,
  CorrectionItem,
  DuplexState,
  GeminiVoiceName,
  GrammarRecord,
  HintSuggestion,
  SavedSession,
  TranscriptMessage,
  TutorSettings,
  UiLanguage,
} from './types';
import {
  DIFFICULTY_OPTIONS,
  RESPONSE_LENGTH_OPTIONS,
  TEACHER_VOICES,
  TOPIC_PRESETS,
} from './data/presets';
import { GeminiLiveClient } from './services/geminiLive';
import {
  analyzeUserTurn,
  evaluateSession,
  generateAnswerHints,
  generateDemoReply,
  getDifficultyOption,
} from './services/evaluator';
import { getT } from './i18n/translations';
import {
  deleteGrammarRecord,
  deleteSessionRecord,
  loadGrammarLog,
  loadSavedNotes,
  loadSavedSessions,
  loadSettings,
  recordSessionGrammarErrors,
  saveSessionRecord,
  saveSettings,
  toggleSavedNote,
} from './services/storage';
import { TeacherAvatar } from './components/TeacherAvatar';
import { TopicSceneBackdrop } from './components/TopicSceneBackdrop';
import { SettingsDrawer } from './components/SettingsDrawer';
import { TopicSelectorModal } from './components/TopicSelectorModal';
import { ScoreReportModal } from './components/ScoreReportModal';
import { SavedFeedbackDrawer } from './components/SavedFeedbackDrawer';
import {
  SlidersHorizontal,
  Compass,
  Bookmark,
  BookmarkCheck,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Send,
  Sparkles,
  Volume2,
  Award,
  Archive,
  AlertCircle,
  Loader2,
  Hand,
  Globe,
  Pencil,
  Trash2,
  Check,
  X,
  RefreshCw,
  Lightbulb,
} from 'lucide-react';

const FEEDBACK_TIMING_LABELS: Record<TutorSettings['feedbackTiming'], string> = {
  immediate: '每句实时反馈',
  periodic: '每3轮阶段复盘',
  end_of_session: '结束后集中复盘',
};

export function App() {
  const [settings, setSettings] = useState<TutorSettings>(() => loadSettings());
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [duplexState, setDuplexState] = useState<DuplexState>('idle');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);

  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);

  const [messages, setMessages] = useState<TranscriptMessage[]>([]);
  const [interimUserText, setInterimUserText] = useState('');
  const [interimAssistantText, setInterimAssistantText] = useState('');
  const [sessionCorrections, setSessionCorrections] = useState<CorrectionItem[]>([]);

  const [elapsedSec, setElapsedSec] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isDictating, setIsDictating] = useState(false);

  // Drawers & Modals
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveTab, setArchiveTab] = useState<'sessions' | 'grammar' | 'notes'>('sessions');
  const [activeReport, setActiveReport] = useState<SavedSession | null>(null);
  const [previewingVoice, setPreviewingVoice] = useState<GeminiVoiceName | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);

  // Interactive Hint panel state
  const [hintOpen, setHintOpen] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [hints, setHints] = useState<HintSuggestion[]>([]);
  const [speakingHintIdx, setSpeakingHintIdx] = useState<number | null>(null);

  // Long-press message edit / delete state
  const [actionMsgId, setActionMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const holdTimerRef = useRef<number | null>(null);
  const holdStartPosRef = useRef<{ x: number; y: number } | null>(null);

  // Saved Archives
  const [savedSessions, setSavedSessions] = useState<SavedSession[]>(() => loadSavedSessions());
  const [savedNotes, setSavedNotes] = useState<CorrectionItem[]>(() => loadSavedNotes());
  const [grammarLog, setGrammarLog] = useState<GrammarRecord[]>(() => loadGrammarLog());
  const [lastRecordedGrammarCount, setLastRecordedGrammarCount] = useState(0);

  const liveClientRef = useRef<GeminiLiveClient | null>(null);
  const demoLevelTimerRef = useRef<number | null>(null);
  const demoReplyTimerRef = useRef<number | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const sessionStartRef = useRef<number>(Date.now());
  const activeModeRef = useRef<'live' | 'demo'>('demo');
  const sessionCorrectionsRef = useRef<CorrectionItem[]>([]);

  useEffect(() => {
    sessionCorrectionsRef.current = sessionCorrections;
  }, [sessionCorrections]);

  const isDemoMode = !settings.apiKey.trim();
  const isJa = settings.uiLanguage === 'ja';
  const t = getT(settings.uiLanguage);

  const currentTopic = useMemo(
    () => TOPIC_PRESETS.find((tp) => tp.id === settings.selectedTopicId) ?? TOPIC_PRESETS[0],
    [settings.selectedTopicId]
  );

  const activeTopicTitle =
    currentTopic.id === 'webpage'
      ? settings.webpageTitle.trim() || (isJa ? '指定Web記事ディスカッション' : '指定网页深度探讨')
      : currentTopic.id === 'custom'
      ? settings.customTopicTitle.trim() || (isJa ? 'カスタムテーマ' : '自定义主题')
      : isJa
      ? currentTopic.titleJa
      : currentTopic.title;

  const currentDiffOpt = useMemo(
    () => getDifficultyOption(settings.difficulty),
    [settings.difficulty]
  );

  const currentTeacher = useMemo(
    () => TEACHER_VOICES.find((v) => v.id === settings.voice) ?? TEACHER_VOICES[0],
    [settings.voice]
  );

  const currentLengthOpt = useMemo(
    () =>
      RESPONSE_LENGTH_OPTIONS.find((r) => r.id === settings.responseLength) ??
      RESPONSE_LENGTH_OPTIONS[1],
    [settings.responseLength]
  );

  // Persist settings
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Auto-scroll transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, interimUserText, interimAssistantText]);

  // Session timer
  useEffect(() => {
    if (connectionState !== 'connected') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [connectionState]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      liveClientRef.current?.disconnect();
      if (demoLevelTimerRef.current) window.clearInterval(demoLevelTimerRef.current);
      if (demoReplyTimerRef.current) window.clearTimeout(demoReplyTimerRef.current);
      window.speechSynthesis?.cancel();
    };
  }, []);

  const updateSettings = (patch: Partial<TutorSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleSwitchUiLanguage = (lang: UiLanguage) => {
    setSettings((prev) => ({
      ...prev,
      uiLanguage: lang,
      // Automatically sync feedback language with UI language (user can still customize separately in Settings)
      feedbackLanguage: lang === 'ja' ? 'ja' : 'zh',
    }));
  };

  const handleRequestHints = async () => {
    setHintOpen(true);
    setHintLoading(true);
    try {
      const lastAiMsg = [...messages].reverse().find((m) => m.role === 'assistant')?.text;
      const contextQuestion = lastAiMsg || currentTopic.openingLine;
      const list = await generateAnswerHints(contextQuestion, settings, activeTopicTitle);
      setHints(list);
    } finally {
      setHintLoading(false);
    }
  };

  const handleSpeakHint = (english: string, idx: number) => {
    setSpeakingHintIdx(idx);
    // Speak slightly slower for kids / beginners so they can easily listen & repeat
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(english);
      utter.lang = 'en-US';
      utter.rate =
        settings.difficulty === 'EIKEN_JR' || settings.difficulty === 'EIKEN_5' ? 0.82 : 0.94;
      utter.onend = () => setSpeakingHintIdx(null);
      utter.onerror = () => setSpeakingHintIdx(null);
      window.speechSynthesis.speak(utter);
    } else {
      setSpeakingHintIdx(null);
    }
  };

  const speakWithBrowserTTS = (
    text: string,
    voiceId: GeminiVoiceName,
    onStart?: () => void,
    onEnd?: () => void
  ) => {
    if (!('speechSynthesis' in window)) {
      onEnd?.();
      return;
    }
    window.speechSynthesis.cancel();
    const teacher = TEACHER_VOICES.find((v) => v.id === voiceId) ?? TEACHER_VOICES[0];
    // Strip Chinese feedback prefix for cleaner English TTS if desired, or read full English
    const cleanText = text.replace(/💡[^。]+。/g, '').replace(/✨[^！]+！/g, '').trim() || text;
    const utter = new SpeechSynthesisUtterance(cleanText);
    utter.lang = 'en-US';
    utter.pitch = teacher.speechPitch;
    utter.rate = teacher.speechRate;

    const voices = window.speechSynthesis.getVoices();
    const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    if (enVoices.length > 0) {
      const preferred =
        enVoices.find((v) =>
          teacher.gender === 'female'
            ? /samantha|google us english|aria|zira|victoria/i.test(v.name)
            : /daniel|alex|david|guy|google uk english male/i.test(v.name)
        ) ?? enVoices[0];
      utter.voice = preferred;
    }

    utter.onstart = () => onStart?.();
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
  };

  const handlePreviewVoice = (voiceId: GeminiVoiceName) => {
    const teacher = TEACHER_VOICES.find((v) => v.id === voiceId);
    if (!teacher) return;
    setPreviewingVoice(voiceId);
    speakWithBrowserTTS(
      teacher.sampleLine,
      voiceId,
      undefined,
      () => setPreviewingVoice(null)
    );
  };

  const stopDemoAudioSim = () => {
    if (demoLevelTimerRef.current) {
      window.clearInterval(demoLevelTimerRef.current);
      demoLevelTimerRef.current = null;
    }
    if (demoReplyTimerRef.current) {
      window.clearTimeout(demoReplyTimerRef.current);
      demoReplyTimerRef.current = null;
    }
    window.speechSynthesis?.cancel();
    setOutputLevel(0);
  };

  const simulateTeacherSpeaking = (replyText: string) => {
    stopDemoAudioSim();
    setDuplexState('speaking');

    const startWave = () => {
      if (demoLevelTimerRef.current) window.clearInterval(demoLevelTimerRef.current);
      demoLevelTimerRef.current = window.setInterval(() => {
        setOutputLevel(0.28 + Math.random() * 0.58);
      }, 110);
    };

    const finishSpeaking = () => {
      if (demoLevelTimerRef.current) {
        window.clearInterval(demoLevelTimerRef.current);
        demoLevelTimerRef.current = null;
      }
      setOutputLevel(0);
      setDuplexState('listening');
    };

    startWave();

    if (settings.demoVoiceOutput && 'speechSynthesis' in window) {
      speakWithBrowserTTS(replyText, settings.voice, undefined, finishSpeaking);
      // Safety fallback in case browser TTS doesn't fire onend
      demoReplyTimerRef.current = window.setTimeout(
        finishSpeaking,
        Math.min(12000, Math.max(3200, replyText.length * 68))
      );
    } else {
      demoReplyTimerRef.current = window.setTimeout(
        finishSpeaking,
        Math.min(6000, Math.max(2200, replyText.length * 42))
      );
    }
  };

  const startSession = async (forceDemo = false) => {
    setErrorBanner(null);
    setMessages([]);
    setSessionCorrections([]);
    setInterimUserText('');
    setInterimAssistantText('');
    setElapsedSec(0);
    setIsMuted(false);
    sessionStartRef.current = Date.now();

    const useDemo = forceDemo || !settings.apiKey.trim();
    activeModeRef.current = useDemo ? 'demo' : 'live';

    if (useDemo) {
      setConnectionState('connected');
      setDuplexState('listening');
      const opening =
        currentTopic.id === 'webpage'
          ? settings.webpageTitle
            ? `Hi! I'm ${currentTeacher.name}. I've reviewed "${settings.webpageTitle}". What stood out to you the most in this article?`
            : `Hi! I'm ${currentTeacher.name}. Paste any webpage link or excerpt you'd like to explore, and let's discuss it in English!`
          : currentTopic.id === 'custom'
          ? `Hi! I'm ${currentTeacher.name}. Let's dive into "${activeTopicTitle}". Whenever you're ready, go ahead and start!`
          : currentTopic.openingLine;

      const openingMsg: TranscriptMessage = {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        text: opening,
        timestamp: Date.now(),
      };
      setMessages([openingMsg]);
      simulateTeacherSpeaking(opening);
      return;
    }

    // Real Gemini Live API connection
    const client = new GeminiLiveClient({
      onConnectionChange: (state, err) => {
        setConnectionState(state);
        if (err) setErrorBanner(err);
      },
      onDuplexStateChange: (state) => setDuplexState(state),
      onReconnecting: (flag) => setIsReconnecting(flag),
      onInputLevel: (lvl) => setInputLevel(lvl),
      onOutputLevel: (lvl) => setOutputLevel(lvl),
      onInterrupted: () => {
        setInterimAssistantText('');
      },
      onUserTranscript: async (text, isFinal) => {
        if (!isFinal) {
          setInterimUserText(text);
          return;
        }
        setInterimUserText('');
        if (!text) return;
        const msgId = `user-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          { id: msgId, role: 'user', text, timestamp: Date.now() },
        ]);

        if (settings.feedbackEnabled) {
          const corr = await analyzeUserTurn(
            text,
            settings,
            activeTopicTitle,
            sessionCorrectionsRef.current
          );
          if (corr) {
            setSessionCorrections((prev) => [...prev, corr]);
            setMessages((prev) =>
              prev.map((m) => (m.id === msgId ? { ...m, correction: corr } : m))
            );
          }
        }
      },
      onAssistantTranscript: (text, isFinal) => {
        if (!isFinal) {
          setInterimAssistantText(text);
          return;
        }
        setInterimAssistantText('');
        if (!text) return;
        setMessages((prev) => [
          ...prev,
          { id: `ai-${Date.now()}`, role: 'assistant', text, timestamp: Date.now() },
        ]);
      },
    });

    liveClientRef.current = client;
    await client.connect(settings, currentTopic);
  };

  const handleInterrupt = () => {
    if (activeModeRef.current === 'live') {
      liveClientRef.current?.stopPlayback();
    } else {
      stopDemoAudioSim();
    }
    setDuplexState('interrupted');
    window.setTimeout(() => {
      setDuplexState('listening');
    }, 550);
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    liveClientRef.current?.setMuted(next);
  };

  const handleSendUserUtterance = async (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    setTextInput('');

    // Auto-start demo session if user clicks a prompt while idle
    if (connectionState !== 'connected') {
      await startSession(isDemoMode);
    }

    // Trigger barge-in if assistant was speaking
    if (duplexState === 'speaking') {
      handleInterrupt();
    }

    if (activeModeRef.current === 'live') {
      const msgId = `user-${Date.now()}`;
      setMessages((prev) => [...prev, { id: msgId, role: 'user', text, timestamp: Date.now() }]);
      liveClientRef.current?.sendTextMessage(text);
      if (settings.feedbackEnabled) {
        const corr = await analyzeUserTurn(
          text,
          settings,
          activeTopicTitle,
          sessionCorrectionsRef.current
        );
        if (corr) {
          setSessionCorrections((prev) => [...prev, corr]);
          setMessages((prev) =>
            prev.map((m) => (m.id === msgId ? { ...m, correction: corr } : m))
          );
        }
      }
      return;
    }

    // Demo Mode full interactive loop
    const userTurnCount = messages.filter((m) => m.role === 'user').length;
    const msgId = `user-${Date.now()}`;
    setMessages((prev) => [...prev, { id: msgId, role: 'user', text, timestamp: Date.now() }]);
    setDuplexState('thinking');

    const corr = settings.feedbackEnabled
      ? await analyzeUserTurn(text, settings, activeTopicTitle, sessionCorrectionsRef.current)
      : null;

    if (corr) {
      setSessionCorrections((prev) => [...prev, corr]);
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, correction: corr } : m))
      );
    }

    window.setTimeout(() => {
      const reply = generateDemoReply(text, userTurnCount, settings, currentTopic, corr);
      setMessages((prev) => [
        ...prev,
        { id: `ai-${Date.now()}`, role: 'assistant', text: reply, timestamp: Date.now() },
      ]);
      simulateTeacherSpeaking(reply);
    }, 520);
  };

  const handleBrowserDictation = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognition; webkitSpeechRecognition?: new () => SpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      setErrorBanner('当前浏览器不支持原生语音听写，请直接输入文本或配置 Gemini Live API Key。');
      return;
    }

    if (duplexState === 'speaking') {
      handleInterrupt();
    }

    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;

    setIsDictating(true);
    setInputLevel(0.45);

    rec.onresult = (ev: SpeechRecognitionEvent) => {
      let transcript = '';
      for (let i = 0; i < ev.results.length; i++) {
        transcript += ev.results[i][0].transcript;
      }
      setInterimUserText(transcript);
      if (ev.results[ev.results.length - 1].isFinal) {
        setInterimUserText('');
        setIsDictating(false);
        setInputLevel(0);
        handleSendUserUtterance(transcript);
      }
    };

    rec.onerror = () => {
      setIsDictating(false);
      setInputLevel(0);
      setInterimUserText('');
    };

    rec.onend = () => {
      setIsDictating(false);
      setInputLevel(0);
    };

    rec.start();
  };

  const handleEndAndScore = async () => {
    liveClientRef.current?.disconnect();
    stopDemoAudioSim();
    setConnectionState('idle');
    setDuplexState('idle');

    const userTurns = messages.filter((m) => m.role === 'user');
    if (userTurns.length === 0) {
      return;
    }

    setIsEvaluating(true);
    try {
      const { score, topCorrections } = await evaluateSession(
        messages,
        sessionCorrectionsRef.current,
        settings,
        activeTopicTitle
      );

      const report: SavedSession = {
        id: `session-${Date.now()}`,
        createdAt: Date.now(),
        durationSec: Math.max(10, Math.round((Date.now() - sessionStartRef.current) / 1000)),
        topicTitle: activeTopicTitle,
        difficulty: settings.difficulty,
        voice: settings.voice,
        feedbackTiming: settings.feedbackTiming,
        mode: activeModeRef.current,
        messages,
        corrections: topCorrections,
        score,
      };

      if (settings.autoSaveFeedback) {
        const updated = saveSessionRecord(report);
        setSavedSessions(updated);
      }

      // Automatically summarize and record grammar errors into the Grammar Error Notebook
      const { all: updatedGrammar, addedCount } = recordSessionGrammarErrors(
        topCorrections,
        activeTopicTitle,
        report.id
      );
      setGrammarLog(updatedGrammar);
      setLastRecordedGrammarCount(addedCount);

      setActiveReport(report);
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleDeleteGrammarRecord = (recordId: string) => {
    const updated = deleteGrammarRecord(recordId);
    setGrammarLog(updated);
  };

  // Long-press handlers for user message bubbles (edit or delete mistaken utterances)
  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdStartPosRef.current = null;
  };

  const handleBubblePointerDown = (
    msgId: string,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (editingMsgId === msgId) return;
    clearHoldTimer();
    holdStartPosRef.current = { x: e.clientX, y: e.clientY };
    holdTimerRef.current = window.setTimeout(() => {
      setActionMsgId(msgId);
      holdTimerRef.current = null;
    }, 450);
  };

  const handleBubblePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!holdStartPosRef.current || !holdTimerRef.current) return;
    const dx = Math.abs(e.clientX - holdStartPosRef.current.x);
    const dy = Math.abs(e.clientY - holdStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      clearHoldTimer();
    }
  };

  const handleStartEditMessage = (msg: TranscriptMessage) => {
    setActionMsgId(null);
    setEditingMsgId(msg.id);
    setEditingText(msg.text);
  };

  const handleDeleteMessage = (msgId: string) => {
    const target = messages.find((m) => m.id === msgId);
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
    if (target?.correction) {
      setSessionCorrections((prev) =>
        prev.filter((c) => c.id !== target.correction?.id)
      );
    }
    setActionMsgId(null);
    if (editingMsgId === msgId) {
      setEditingMsgId(null);
      setEditingText('');
    }
  };

  const handleSaveEditedMessage = async (msgId: string) => {
    const nextText = editingText.trim();
    if (!nextText) {
      handleDeleteMessage(msgId);
      return;
    }

    const oldMsg = messages.find((m) => m.id === msgId);
    const oldCorrId = oldMsg?.correction?.id;

    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, text: nextText, correction: undefined } : m))
    );
    if (oldCorrId) {
      setSessionCorrections((prev) => prev.filter((c) => c.id !== oldCorrId));
    }
    setEditingMsgId(null);
    setEditingText('');

    if (settings.feedbackEnabled) {
      const remainingCorrs = sessionCorrectionsRef.current.filter((c) => c.id !== oldCorrId);
      const newCorr = await analyzeUserTurn(nextText, settings, activeTopicTitle, remainingCorrs);
      if (newCorr) {
        setSessionCorrections((prev) => [...prev, newCorr]);
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, correction: newCorr } : m))
        );
      }
    }
  };

  const handleToggleNote = (item: CorrectionItem) => {
    const updated = toggleSavedNote({ ...item, topicTitle: item.topicTitle || activeTopicTitle });
    setSavedNotes(updated);
  };

  const handleSaveSession = (session: SavedSession) => {
    const updated = saveSessionRecord(session);
    setSavedSessions(updated);
  };

  const handleDeleteSession = (id: string) => {
    const updated = deleteSessionRecord(id);
    setSavedSessions(updated);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const userTurnCount = messages.filter((m) => m.role === 'user').length;
  const shouldShowInlineFeedback =
    settings.feedbackEnabled && settings.feedbackTiming !== 'end_of_session';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                  LingoLive
                </h1>
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-600 border border-indigo-100">
                  Gemini Live
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-500">
                {t.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* 1-Click UI Language Switcher: 中文 / 日本語 */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => handleSwitchUiLanguage('zh')}
                className={`rounded-lg px-2 py-1 transition cursor-pointer ${
                  settings.uiLanguage === 'zh'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                中文
              </button>
              <button
                type="button"
                onClick={() => handleSwitchUiLanguage('ja')}
                className={`rounded-lg px-2 py-1 transition cursor-pointer ${
                  settings.uiLanguage === 'ja'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                日本語
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                isDemoMode
                  ? 'border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100/70'
                  : 'border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100/70'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isDemoMode ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              <span>{isDemoMode ? t.demoModePill : t.liveReadyPill}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setArchiveTab('sessions');
                setArchiveOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              <Archive className="h-4 w-4 text-indigo-500" />
              <span className="hidden sm:inline">{t.archiveBtn}</span>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] font-bold text-slate-600">
                {savedSessions.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.settingsBtn}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Quick Config Ribbon — Horizontally scrollable on mobile, wraps cleanly on iPad/Desktop */}
      <div className="border-b border-slate-200/60 bg-white/60">
        <div className="mx-auto flex max-w-6xl flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar px-4 py-2.5 sm:px-6 text-xs">
          <button
            type="button"
            onClick={() => setTopicModalOpen(true)}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/70 px-3 py-1 font-semibold text-indigo-700 hover:bg-indigo-100/70 transition cursor-pointer"
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="max-w-[160px] truncate">{t.topicPrefix}：{activeTopicTitle}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              updateSettings({ selectedTopicId: 'webpage' });
              setTopicModalOpen(true);
            }}
            className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-3 py-1 font-medium transition cursor-pointer ${
              currentTopic.id === 'webpage'
                ? 'border-sky-300 bg-sky-50 text-sky-700 font-semibold'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Globe className="h-3.5 w-3.5 text-sky-500" />
            <span>{t.webpageShortcut}</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="shrink-0 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/60 px-3 py-1 font-medium text-emerald-800 hover:bg-emerald-100/60 transition cursor-pointer"
          >
            <span className="text-emerald-600">{t.difficultyPrefix}</span>
            <span className="font-bold">
              {isJa ? currentDiffOpt.labelJa : currentDiffOpt.label}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            <span className="text-slate-400">{t.lengthPrefix}</span>
            <span className="font-semibold text-slate-800">
              {isJa ? currentLengthOpt.labelJa : currentLengthOpt.label}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            <span className="text-slate-400">{t.feedbackPrefix}</span>
            <span className="font-semibold text-slate-800">
              {settings.feedbackEnabled
                ? t.feedbackTimingLabels[settings.feedbackTiming]
                : t.feedbackOff}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5 text-indigo-500" />
            <span>
              {currentTeacher.name} ({currentTeacher.id})
            </span>
          </button>
        </div>
      </div>

      {/* Error Alert Banner */}
      {errorBanner && (
        <div className="mx-auto mt-3 w-full max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
              <span>{errorBanner}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startSession(true)}
                className="rounded-lg bg-white px-3 py-1 font-semibold text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
              >
                改用演示模式体验
              </button>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="text-rose-400 hover:text-rose-600 cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Workspace — Responsive split for iPad (md:) & Desktop (lg:), bottom-docked on Mobile */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-4 sm:gap-6 px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-6 md:grid-cols-12">
        {/* Left/Center Voice & Avatar Stage */}
        <section className="relative overflow-hidden flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs md:col-span-6 lg:col-span-7">
          {/* Minimalist Topic Scene Illustration fused into stage background */}
          {currentTopic.id !== 'webpage' && (
            <TopicSceneBackdrop topicId={currentTopic.id} />
          )}

          {/* Top Stage Info */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                {currentTopic.categoryLabel}
              </span>
              <h2 className="truncate text-base sm:text-lg font-bold text-slate-900">
                {activeTopicTitle}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 text-xs font-mono text-slate-500">
              {isReconnecting && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2 py-1 font-sans text-[11px] font-semibold text-amber-700">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  <span>无感续连中</span>
                </span>
              )}
              <span className="rounded-lg bg-white/85 border border-slate-200/70 px-2.5 py-1 font-semibold text-slate-700 backdrop-blur-xs">
                {formatTimer(elapsedSec)}
              </span>
              <span className="rounded-lg bg-white/85 border border-slate-200/70 px-2.5 py-1 backdrop-blur-xs">
                {userTurnCount} 轮
              </span>
            </div>
          </div>

          {/* Webpage Preview Card (shown when discussing a webpage) */}
          {currentTopic.id === 'webpage' && (
            <div className="relative z-10 mt-3">
              <TopicSceneBackdrop
                topicId="webpage"
                webpageUrl={settings.webpageUrl}
                webpageTitle={settings.webpageTitle}
                webpageSummary={settings.webpageSummary}
                onEditWebpage={() => setTopicModalOpen(true)}
              />
            </div>
          )}

          {/* Animated Expressive Teacher Avatar */}
          <TeacherAvatar
            teacher={currentTeacher}
            connectionState={connectionState}
            duplexState={duplexState}
            inputLevel={inputLevel}
            outputLevel={outputLevel}
            isDemoMode={activeModeRef.current === 'demo' || isDemoMode}
            isMuted={isMuted}
            onInterrupt={handleInterrupt}
          />

          {/* Primary Call Controls (Desktop & iPad; Mobile uses fixed bottom dock) */}
          <div className="relative z-10 mt-4 hidden md:flex flex-col items-center gap-3">
            {connectionState !== 'connected' ? (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  disabled={connectionState === 'connecting'}
                  onClick={() => startSession(false)}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-105 disabled:opacity-60 cursor-pointer"
                >
                  {connectionState === 'connecting' ? (
                    <>
                      <Loader2 className="h-4.5 w-4.5 animate-spin" />
                      <span>{t.connecting}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      <span>{isDemoMode ? t.startDemo : t.startLive}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleRequestHints}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <span>{t.hintBtn}</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {activeModeRef.current === 'live' ? (
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className={`inline-flex items-center gap-2 rounded-full border px-4 py-3 text-xs font-semibold transition cursor-pointer ${
                      isMuted
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-emerald-600" />}
                    <span>{isMuted ? t.micMuted : t.micOn}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleBrowserDictation}
                    className={`inline-flex items-center gap-2 rounded-full border px-4 py-3 text-xs font-semibold transition cursor-pointer ${
                      isDictating
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-700 animate-pulse'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Mic className="h-4 w-4 text-emerald-600" />
                    <span>{isDictating ? t.dictating : t.holdToSpeak}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRequestHints}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <span>{t.hintBtn}</span>
                </button>

                {duplexState === 'speaking' && (
                  <button
                    type="button"
                    onClick={handleInterrupt}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-700 hover:bg-amber-100 cursor-pointer"
                  >
                    <Hand className="h-4 w-4" />
                    <span>{t.interrupt}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isEvaluating}
                  onClick={handleEndAndScore}
                  className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-5 py-3 text-xs font-bold text-white shadow-md shadow-rose-500/20 transition hover:bg-rose-700 cursor-pointer"
                >
                  {isEvaluating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{t.scoring}</span>
                    </>
                  ) : (
                    <>
                      <PhoneOff className="h-4 w-4" />
                      <span>{userTurnCount > 0 ? t.endAndScore : t.endCall}</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Mini status footer */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-400 pt-1">
              <span>支持随时插话打断 (Barge-in)</span>
              <span>·</span>
              <span>已捕捉 {sessionCorrections.length} 条表达优化</span>
              {userTurnCount > 0 && connectionState === 'idle' && (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={handleEndAndScore}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline cursor-pointer"
                  >
                    <Award className="h-3 w-3" />
                    <span>查看本次评分报告</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Right Live Subtitles & Feedback Panel */}
        <section className="flex h-[460px] md:h-auto md:max-h-[680px] flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs md:col-span-6 lg:col-span-5">
          {/* Panel Header */}
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">悬浮实时字幕与反馈</h3>
              <p className="text-[11px] text-slate-500">
                {settings.feedbackEnabled
                  ? `${FEEDBACK_TIMING_LABELS[settings.feedbackTiming]} · 长按自己说的话可更正或删除`
                  : '沉浸模式 · 长按自己说的话可更正或删除'}
              </p>
            </div>
            {sessionCorrections.length > 0 && (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 border border-amber-200/70">
                {sessionCorrections.length} 条反馈
              </span>
            )}
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center px-4">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500">
                  <Sparkles className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-slate-700">
                  准备开始「{activeTopicTitle}」
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  点击左侧「开始全双工对话」，或直接点击下方示例口语句子体验实时纠错与打分流程。
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const corr = msg.correction;
                const isBookmarked =
                  corr &&
                  savedNotes.some((n) => n.id === corr.id || n.original === corr.original);
                const isEditing = editingMsgId === msg.id;
                const isActionOpen = actionMsgId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    {isEditing ? (
                      <div className="w-[92%] rounded-2xl border border-indigo-300 bg-indigo-50/40 p-2.5 space-y-2">
                        <textarea
                          rows={2}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          autoFocus
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-400 focus:outline-none"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(null);
                              setEditingText('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>取消</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditedMessage(msg.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>保存更正</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        onPointerDown={
                          isUser ? (e) => handleBubblePointerDown(msg.id, e) : undefined
                        }
                        onPointerMove={isUser ? handleBubblePointerMove : undefined}
                        onPointerUp={isUser ? clearHoldTimer : undefined}
                        onPointerCancel={isUser ? clearHoldTimer : undefined}
                        onPointerLeave={isUser ? clearHoldTimer : undefined}
                        onContextMenu={
                          isUser
                            ? (e) => {
                                e.preventDefault();
                                setActionMsgId((prev) => (prev === msg.id ? null : msg.id));
                              }
                            : undefined
                        }
                        title={isUser ? '长按或右键可更正/删除' : undefined}
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed select-none transition ${
                          isUser
                            ? `bg-slate-900 text-white rounded-br-sm cursor-pointer active:scale-[0.98] ${
                                isActionOpen ? 'ring-2 ring-indigo-400 ring-offset-2' : ''
                              }`
                            : 'bg-slate-100 text-slate-800 rounded-bl-sm select-text'
                        }`}
                      >
                        {msg.text}
                      </div>
                    )}

                    {/* Long-Press Action Menu for User Bubble */}
                    {isUser && isActionOpen && !isEditing && (
                      <div className="mt-1.5 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-1 shadow-sm">
                        <button
                          type="button"
                          onClick={() => handleStartEditMessage(msg)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>更正文本</span>
                        </button>
                        <span className="h-3.5 w-px bg-slate-200" />
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>删除</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActionMsgId(null)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                          title="关闭"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Inline Feedback Card */}
                    {isUser && corr && shouldShowInlineFeedback && (
                      <div className="mt-1.5 w-[92%] rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-800">
                            ✨ 地道表达升级 ({corr.category})
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleNote(corr)}
                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                              isBookmarked
                                ? 'bg-amber-200/70 text-amber-900'
                                : 'text-amber-700 hover:bg-amber-100'
                            }`}
                          >
                            {isBookmarked ? (
                              <>
                                <BookmarkCheck className="h-3 w-3" />
                                <span>已保存</span>
                              </>
                            ) : (
                              <>
                                <Bookmark className="h-3 w-3" />
                                <span>保存反馈</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="mt-1 font-semibold text-emerald-800">→ {corr.improved}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                          {corr.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* Interim Streaming Transcripts */}
            {interimUserText && (
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-slate-900/60 px-3.5 py-2 text-sm text-white/90 italic">
                  {interimUserText}...
                </div>
              </div>
            )}
            {interimAssistantText && (
              <div className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-indigo-50 px-3.5 py-2 text-sm text-indigo-900">
                  {interimAssistantText}
                </div>
              </div>
            )}

            {settings.feedbackEnabled &&
              settings.feedbackTiming === 'end_of_session' &&
              sessionCorrections.length > 0 && (
                <div className="rounded-xl bg-slate-50 px-3 py-2 text-center text-[11px] text-slate-500">
                  已默默记录 {sessionCorrections.length} 处优化建议，点击「结束对话并打分」后统一复盘
                </div>
              )}

            <div ref={transcriptEndRef} />
          </div>

          {/* Interactive Hint Drawer Card (when user clicks Hint) */}
          {hintOpen && (
            <div className="border-t border-amber-200 bg-amber-50/85 px-4 py-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Lightbulb className="h-4 w-4 text-amber-600" />
                  <div>
                    <div className="text-xs font-bold text-amber-950">{t.hintTitle}</div>
                    <div className="text-[10px] text-amber-700">{t.hintSubtitle}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={hintLoading}
                    onClick={handleRequestHints}
                    className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                  >
                    {t.hintRefresh}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHintOpen(false)}
                    className="rounded-lg p-1 text-amber-700 hover:bg-amber-100 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {hintLoading ? (
                <div className="flex items-center gap-2 py-3 text-xs text-amber-800">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t.hintLoading}</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {hints.map((h, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-amber-200/80 bg-white p-2.5 shadow-2xs"
                    >
                      <div className="text-xs font-bold text-slate-900">{h.english}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{h.translation}</div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSpeakHint(h.english, idx)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            speakingHintIdx === idx
                              ? 'border-indigo-500 bg-indigo-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
                          }`}
                        >
                          <Volume2 className="h-3 w-3" />
                          <span>{t.hintListen}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHintOpen(false);
                            handleSendUserUtterance(h.english);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-600 cursor-pointer"
                        >
                          <Send className="h-3 w-3" />
                          <span>{t.hintUse}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick Sample Replies */}
          <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t.quickSamplesTitle}
              </span>
              <button
                type="button"
                onClick={handleRequestHints}
                className="inline-flex items-center gap-1 rounded-full bg-amber-100/80 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 hover:bg-amber-200/80 cursor-pointer"
              >
                <Lightbulb className="h-3 w-3" />
                <span>Hint</span>
              </button>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {currentTopic.sampleUserReplies.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendUserUtterance(sample)}
                  className="shrink-0 max-w-[240px] truncate rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                  title={sample}
                >
                  “{sample}”
                </button>
              ))}
            </div>
          </div>

          {/* Text Input Fallback / Interrupt Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendUserUtterance(textInput);
            }}
            className="flex items-center gap-2 border-t border-slate-100 bg-white px-3.5 py-3"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="也可以直接输入英语回复（或发送以打断外教）..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!textInput.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:opacity-40 cursor-pointer"
              title="发送"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      </main>

      {/* Mobile Fixed One-Hand Bottom Voice Dock */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden">
        {connectionState !== 'connected' ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={connectionState === 'connecting'}
              onClick={() => startSession(false)}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-bold text-white shadow-md shadow-indigo-500/20 disabled:opacity-60"
            >
              {connectionState === 'connecting' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>正在连接...</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>{isDemoMode ? '开始全双工演示' : '连接 Gemini Live'}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTopicModalOpen(true)}
              className="rounded-full border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700"
            >
              换主题
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            {activeModeRef.current === 'live' ? (
              <button
                type="button"
                onClick={handleToggleMute}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border py-3 text-xs font-semibold ${
                  isMuted
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-emerald-600" />}
                <span>{isMuted ? '已静音' : '麦克风'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleBrowserDictation}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border py-3 text-xs font-semibold ${
                  isDictating
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <Mic className="h-4 w-4 text-emerald-600" />
                <span>{isDictating ? '听写中...' : '说话'}</span>
              </button>
            )}

            {duplexState === 'speaking' && (
              <button
                type="button"
                onClick={handleInterrupt}
                className="flex items-center justify-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-700"
              >
                <Hand className="h-4 w-4" />
                <span>打断</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRequestHints}
              className="flex items-center justify-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs font-bold text-amber-800"
            >
              <Lightbulb className="h-4 w-4 text-amber-500" />
              <span>Hint</span>
            </button>

            <button
              type="button"
              disabled={isEvaluating}
              onClick={handleEndAndScore}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-rose-600 py-3 text-xs font-bold text-white"
            >
              {isEvaluating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PhoneOff className="h-4 w-4" />
              )}
              <span>{userTurnCount > 0 ? t.endAndScoreShort : t.endShort}</span>
            </button>
          </div>
        )}
      </div>

      {/* Modals & Drawers */}
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={updateSettings}
        onSwitchUiLanguage={handleSwitchUiLanguage}
        onPreviewVoice={handlePreviewVoice}
        previewingVoice={previewingVoice}
      />

      <TopicSelectorModal
        open={topicModalOpen}
        onClose={() => setTopicModalOpen(false)}
        settings={settings}
        onSelectTopic={(topicId) => updateSettings({ selectedTopicId: topicId })}
        onUpdateCustom={updateSettings}
      />

      <ScoreReportModal
        session={activeReport}
        uiLanguage={settings.uiLanguage}
        onClose={() => setActiveReport(null)}
        savedNotes={savedNotes}
        onToggleSaveNote={handleToggleNote}
        isSavedToHistory={
          !!activeReport && savedSessions.some((s) => s.id === activeReport.id)
        }
        onSaveSession={handleSaveSession}
        autoRecordedGrammarCount={lastRecordedGrammarCount}
        onOpenGrammarNotebook={() => {
          setActiveReport(null);
          setArchiveTab('grammar');
          setArchiveOpen(true);
        }}
      />

      <SavedFeedbackDrawer
        open={archiveOpen}
        uiLanguage={settings.uiLanguage}
        onClose={() => setArchiveOpen(false)}
        sessions={savedSessions}
        savedNotes={savedNotes}
        grammarLog={grammarLog}
        initialTab={archiveTab}
        onOpenSession={(s) => {
          setArchiveOpen(false);
          setLastRecordedGrammarCount(0);
          setActiveReport(s);
        }}
        onDeleteSession={handleDeleteSession}
        onDeleteGrammarRecord={handleDeleteGrammarRecord}
        onRemoveNote={handleToggleNote}
      />
    </div>
  );
}

export default App;
