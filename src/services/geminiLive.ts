import { ConnectionState, DuplexState, TutorSettings, TopicPreset } from '../types';
import { buildSystemInstruction } from './evaluator';

export interface GeminiLiveCallbacks {
  onConnectionChange: (state: ConnectionState, error?: string) => void;
  onDuplexStateChange: (state: DuplexState) => void;
  onReconnecting?: (reconnecting: boolean) => void;
  onInputLevel: (level: number) => void;
  onOutputLevel: (level: number) => void;
  onUserTranscript: (text: string, isFinal: boolean) => void;
  onAssistantTranscript: (text: string, isFinal: boolean) => void;
  onInterrupted: () => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Int16Array {
  if (inputSampleRate === 16000) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputSampleRate / 16000;
  const newLength = Math.round(input.length / ratio);
  const result = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i];
      count++;
    }
    const sample = count > 0 ? Math.max(-1, Math.min(1, accum / count)) : 0;
    result[offsetResult] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

export class GeminiLiveClient {
  private ws: WebSocket | null = null;
  private captureCtx: AudioContext | null = null;
  private playbackCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextPlaybackTime = 0;
  private muted = false;
  private callbacks: GeminiLiveCallbacks;
  private pendingAssistantText = '';
  private pendingUserText = '';
  private isModelSpeaking = false;
  private outputDecayTimer: number | null = null;

  // Unlimited-duration session stability state
  private currentSettings: TutorSettings | null = null;
  private currentTopic: TopicPreset | null = null;
  private intentionalDisconnect = false;
  private resumptionHandle: string | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private healthCheckTimer: number | null = null;
  private wakeLock: { release: () => Promise<void> } | null = null;
  private lastInputEmitMs = 0;
  private lastOutputEmitMs = 0;
  private isSetupDone = false;

  constructor(callbacks: GeminiLiveCallbacks) {
    this.callbacks = callbacks;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.callbacks.onInputLevel(0);
    }
  }

  public async connect(settings: TutorSettings, topic: TopicPreset) {
    this.disconnect();
    this.intentionalDisconnect = false;
    this.currentSettings = settings;
    this.currentTopic = topic;
    this.resumptionHandle = null;
    this.reconnectAttempts = 0;

    const apiKey = settings.apiKey.trim();
    if (!apiKey) {
      this.callbacks.onConnectionChange('error', '请先填写 Gemini API Key，或使用演示模式体验。');
      return;
    }

    this.callbacks.onConnectionChange('connecting');

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch {
      this.callbacks.onConnectionChange('error', '无法访问麦克风，请在浏览器中允许麦克风权限。');
      return;
    }

    await this.requestWakeLock();
    await this.ensureAudioPipeline();
    this.startHealthCheck();
    this.openSocket(false);
  }

  private async requestWakeLock() {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock) {
        this.wakeLock = await nav.wakeLock.request('screen');
      }
    } catch {
      // Optional enhancement; ignore if unsupported
    }
  }

  private startHealthCheck() {
    if (this.healthCheckTimer) window.clearInterval(this.healthCheckTimer);
    this.healthCheckTimer = window.setInterval(() => {
      if (this.intentionalDisconnect) return;
      if (this.captureCtx && this.captureCtx.state === 'suspended') {
        this.captureCtx.resume().catch(() => {});
      }
      if (this.playbackCtx && this.playbackCtx.state === 'suspended') {
        this.playbackCtx.resume().catch(() => {});
      }
    }, 8000);
  }

  private openSocket(isReconnect: boolean) {
    if (!this.currentSettings || !this.currentTopic || this.intentionalDisconnect) return;

    const settings = this.currentSettings;
    const topic = this.currentTopic;
    const apiKey = settings.apiKey.trim();

    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close(1000, 'Reconnecting');
      } catch {
        // ignore
      }
      this.ws = null;
    }

    this.isSetupDone = false;
    if (isReconnect) {
      this.callbacks.onReconnecting?.(true);
    }

    const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    try {
      this.ws = new WebSocket(wsUrl);
    } catch {
      this.scheduleReconnect('WebSocket 初始化失败');
      return;
    }

    const socket = this.ws;

    socket.onopen = () => {
      const systemInstruction = buildSystemInstruction(settings, topic);
      const modelPath = settings.liveModel.startsWith('models/')
        ? settings.liveModel
        : `models/${settings.liveModel}`;

      const setupPayload: Record<string, unknown> = {
        setup: {
          model: modelPath,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: settings.voice,
                },
              },
            },
          },
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          // Prevent context-window saturation & lag on long sessions (arbitrary duration)
          contextWindowCompression: {
            slidingWindow: {},
          },
          // Enable seamless server-side session resumption across long connections
          sessionResumption: this.resumptionHandle
            ? { handle: this.resumptionHandle }
            : {},
        },
      };

      socket.send(JSON.stringify(setupPayload));
    };

    socket.onmessage = async (event) => {
      try {
        let rawText: string;
        if (typeof event.data === 'string') {
          rawText = event.data;
        } else if (event.data instanceof Blob) {
          rawText = await event.data.text();
        } else {
          return;
        }

        const msg = JSON.parse(rawText);

        // Save resumption handle for seamless long-session continuity
        if (msg.sessionResumptionUpdate?.newHandle) {
          this.resumptionHandle = msg.sessionResumptionUpdate.newHandle;
        }

        // Server signals upcoming connection rotation (goAway) -> seamlessly reconnect
        if (msg.goAway) {
          this.scheduleReconnect('会话例行续连', true);
          return;
        }

        if (msg.setupComplete) {
          this.isSetupDone = true;
          this.reconnectAttempts = 0;
          this.callbacks.onReconnecting?.(false);
          this.callbacks.onConnectionChange('connected');
          this.callbacks.onDuplexStateChange('listening');
          return;
        }

        const serverContent = msg.serverContent;
        if (!serverContent) return;

        if (serverContent.interrupted) {
          this.stopPlayback();
          this.isModelSpeaking = false;
          this.callbacks.onInterrupted();
          this.callbacks.onDuplexStateChange('interrupted');
          window.setTimeout(() => {
            if (!this.isModelSpeaking && !this.intentionalDisconnect) {
              this.callbacks.onDuplexStateChange('listening');
            }
          }, 450);
          return;
        }

        if (serverContent.inputTranscription?.text) {
          this.pendingUserText += serverContent.inputTranscription.text;
          this.callbacks.onUserTranscript(this.pendingUserText.trim(), false);
        }

        if (serverContent.outputTranscription?.text) {
          if (this.pendingUserText.trim()) {
            this.callbacks.onUserTranscript(this.pendingUserText.trim(), true);
            this.pendingUserText = '';
          }
          this.pendingAssistantText += serverContent.outputTranscription.text;
          this.callbacks.onAssistantTranscript(this.pendingAssistantText.trim(), false);
        }

        const parts = serverContent.modelTurn?.parts;
        if (Array.isArray(parts)) {
          for (const part of parts) {
            if (part.thought) continue;
            if (part.inlineData?.data && part.inlineData?.mimeType?.startsWith('audio/pcm')) {
              this.enqueuePcmPlayback(part.inlineData.data);
            }
          }
        }

        if (serverContent.turnComplete) {
          if (this.pendingUserText.trim()) {
            this.callbacks.onUserTranscript(this.pendingUserText.trim(), true);
            this.pendingUserText = '';
          }
          if (this.pendingAssistantText.trim()) {
            this.callbacks.onAssistantTranscript(this.pendingAssistantText.trim(), true);
            this.pendingAssistantText = '';
          }
          this.isModelSpeaking = false;
          this.callbacks.onDuplexStateChange('listening');
        }
      } catch (err) {
        console.error('Gemini Live message parse error:', err);
      }
    };

    socket.onerror = () => {
      // onclose will handle reconnection cleanly
    };

    socket.onclose = (ev) => {
      if (this.intentionalDisconnect) {
        this.callbacks.onReconnecting?.(false);
        this.callbacks.onConnectionChange('idle');
        this.callbacks.onDuplexStateChange('idle');
        return;
      }

      // If closed before setupComplete with an auth/model error (e.g. 1007/1008), clear handle or report
      if (!this.isSetupDone && this.resumptionHandle) {
        // Stale handle -> clear and immediately retry fresh session
        this.resumptionHandle = null;
        this.scheduleReconnect('刷新会话中', true);
        return;
      }

      if (!this.isSetupDone && this.reconnectAttempts >= 2) {
        this.cleanupAll();
        this.callbacks.onReconnecting?.(false);
        this.callbacks.onConnectionChange(
          'error',
          `连接 Gemini Live API 失败 (${ev.code})${ev.reason ? `: ${ev.reason}` : ''}，请检查 API Key 与网络。`
        );
        this.callbacks.onDuplexStateChange('idle');
        return;
      }

      // Seamless automatic reconnection for long sessions / transient drops
      this.scheduleReconnect(ev.reason || `连接波动 (${ev.code})`);
    };
  }

  private scheduleReconnect(_reason: string, immediate = false) {
    if (this.intentionalDisconnect) return;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.reconnectAttempts += 1;
    if (this.reconnectAttempts > 8) {
      this.cleanupAll();
      this.callbacks.onReconnecting?.(false);
      this.callbacks.onConnectionChange('error', '网络多次中断，请点击重新开始通话。');
      this.callbacks.onDuplexStateChange('idle');
      return;
    }

    this.callbacks.onReconnecting?.(true);
    const delayMs = immediate ? 250 : Math.min(4000, 450 * this.reconnectAttempts);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket(true);
    }, delayMs);
  }

  private async ensureAudioPipeline() {
    if (!this.mediaStream) return;
    if (!this.captureCtx || this.captureCtx.state === 'closed') {
      this.captureCtx = new AudioContext();
    }
    if (!this.playbackCtx || this.playbackCtx.state === 'closed') {
      this.playbackCtx = new AudioContext({ sampleRate: 24000 });
      this.nextPlaybackTime = this.playbackCtx.currentTime;
    }

    if (this.processor && this.sourceNode) return;

    this.sourceNode = this.captureCtx.createMediaStreamSource(this.mediaStream);
    this.processor = this.captureCtx.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (event) => {
      if (
        this.muted ||
        !this.ws ||
        this.ws.readyState !== WebSocket.OPEN ||
        !this.isSetupDone
      ) {
        return;
      }

      // Backpressure guard: skip frame if socket buffer is congested to prevent progressive lag
      if (this.ws.bufferedAmount > 64 * 1024) {
        return;
      }

      const inputData = event.inputBuffer.getChannelData(0);

      // Throttle UI level updates to ~12 FPS to eliminate React re-render lag on long sessions
      const nowMs = performance.now();
      if (nowMs - this.lastInputEmitMs >= 85) {
        this.lastInputEmitMs = nowMs;
        let sum = 0;
        for (let i = 0; i < inputData.length; i += 2) {
          sum += inputData[i] * inputData[i];
        }
        const rms = Math.sqrt(sum / (inputData.length / 2));
        this.callbacks.onInputLevel(Math.min(1, rms * 6.5));
      }

      const pcm16 = downsampleTo16k(inputData, this.captureCtx?.sampleRate ?? 48000);
      const base64 = arrayBufferToBase64(pcm16.buffer as ArrayBuffer);

      this.ws.send(
        JSON.stringify({
          realtimeInput: {
            mediaChunks: [
              {
                mimeType: 'audio/pcm;rate=16000',
                data: base64,
              },
            ],
          },
        })
      );
    };

    this.sourceNode.connect(this.processor);
    this.processor.connect(this.captureCtx.destination);
  }

  private enqueuePcmPlayback(base64Data: string) {
    if (!this.playbackCtx || this.playbackCtx.state === 'closed') {
      this.playbackCtx = new AudioContext({ sampleRate: 24000 });
      this.nextPlaybackTime = this.playbackCtx.currentTime;
    }
    if (this.playbackCtx.state === 'suspended') {
      this.playbackCtx.resume().catch(() => {});
    }

    const pcm16 = base64ToInt16Array(base64Data);
    const float32 = new Float32Array(pcm16.length);
    let sum = 0;
    for (let i = 0; i < pcm16.length; i++) {
      const sample = pcm16[i] / 32768;
      float32[i] = sample;
      sum += sample * sample;
    }

    // Throttle output level UI updates to ~12 FPS
    const nowMs = performance.now();
    if (nowMs - this.lastOutputEmitMs >= 85) {
      this.lastOutputEmitMs = nowMs;
      const rms = Math.sqrt(sum / Math.max(1, pcm16.length));
      this.callbacks.onOutputLevel(Math.min(1, rms * 5.2));
    }

    if (this.outputDecayTimer) window.clearTimeout(this.outputDecayTimer);
    this.outputDecayTimer = window.setTimeout(() => {
      this.callbacks.onOutputLevel(0);
    }, 320);

    const now = this.playbackCtx.currentTime;
    // Prevent runaway audio queue drift over long sessions
    if (this.nextPlaybackTime - now > 12) {
      this.stopPlayback();
    }

    const audioBuffer = this.playbackCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = this.playbackCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.playbackCtx.destination);

    const startAt = Math.max(now + 0.02, this.nextPlaybackTime);
    source.start(startAt);
    this.nextPlaybackTime = startAt + audioBuffer.duration;

    if (!this.isModelSpeaking) {
      this.isModelSpeaking = true;
      this.callbacks.onDuplexStateChange('speaking');
    }

    this.activeSources.add(source);
    source.onended = () => {
      source.disconnect();
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.isModelSpeaking = false;
        this.callbacks.onOutputLevel(0);
        this.callbacks.onDuplexStateChange('listening');
      }
    };
  }

  public stopPlayback() {
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
    if (this.playbackCtx) {
      this.nextPlaybackTime = this.playbackCtx.currentTime;
    }
    this.callbacks.onOutputLevel(0);
  }

  public sendTextMessage(text: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.stopPlayback();
    this.ws.send(
      JSON.stringify({
        clientContent: {
          turns: [
            {
              role: 'user',
              parts: [{ text }],
            },
          ],
          turnComplete: true,
        },
      })
    );
  }

  private cleanupAll() {
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.healthCheckTimer) {
      window.clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }
    if (this.wakeLock) {
      this.wakeLock.release().catch(() => {});
      this.wakeLock = null;
    }
    this.stopPlayback();
    if (this.outputDecayTimer) {
      window.clearTimeout(this.outputDecayTimer);
      this.outputDecayTimer = null;
    }
    if (this.processor) {
      this.processor.onaudioprocess = null;
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.captureCtx) {
      this.captureCtx.close().catch(() => {});
      this.captureCtx = null;
    }
    if (this.playbackCtx) {
      this.playbackCtx.close().catch(() => {});
      this.playbackCtx = null;
    }
    this.callbacks.onInputLevel(0);
    this.callbacks.onOutputLevel(0);
  }

  public disconnect() {
    this.intentionalDisconnect = true;
    this.isSetupDone = false;
    this.resumptionHandle = null;
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close(1000, 'User ended session');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.cleanupAll();
    this.pendingAssistantText = '';
    this.pendingUserText = '';
    this.isModelSpeaking = false;
    this.callbacks.onReconnecting?.(false);
  }
}
