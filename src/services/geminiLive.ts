import { ConnectionState, DuplexState, TutorSettings, TopicPreset } from '../types';
import { buildSystemInstruction } from './evaluator';

export interface GeminiLiveCallbacks {
  onConnectionChange: (state: ConnectionState, error?: string) => void;
  onDuplexStateChange: (state: DuplexState) => void;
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
  private activeSources: AudioBufferSourceNode[] = [];
  private nextPlaybackTime = 0;
  private muted = false;
  private callbacks: GeminiLiveCallbacks;
  private pendingAssistantText = '';
  private pendingUserText = '';
  private isModelSpeaking = false;
  private outputDecayTimer: number | null = null;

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

    const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    try {
      this.ws = new WebSocket(wsUrl);
    } catch {
      this.callbacks.onConnectionChange('error', 'WebSocket 初始化失败，请检查网络或 API Key。');
      this.cleanupAudio();
      return;
    }

    this.ws.onopen = () => {
      const systemInstruction = buildSystemInstruction(settings, topic);
      const modelPath = settings.liveModel.startsWith('models/')
        ? settings.liveModel
        : `models/${settings.liveModel}`;

      const setupPayload = {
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
        },
      };

      this.ws?.send(JSON.stringify(setupPayload));
    };

    this.ws.onmessage = async (event) => {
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

        if (msg.setupComplete) {
          this.callbacks.onConnectionChange('connected');
          this.callbacks.onDuplexStateChange('listening');
          await this.startAudioCapture();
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
            if (!this.isModelSpeaking) {
              this.callbacks.onDuplexStateChange('listening');
            }
          }, 500);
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
            // Strictly skip internal model reasoning / thoughts so only spoken words appear
            if (part.thought) {
              continue;
            }
            if (part.inlineData?.data && part.inlineData?.mimeType?.startsWith('audio/pcm')) {
              this.enqueuePcmPlayback(part.inlineData.data);
            }
            // Note: For native audio models, spoken words come via serverContent.outputTranscription.
            // We intentionally do NOT append raw modelTurn part.text to avoid leaking internal thoughts.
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

    this.ws.onerror = () => {
      this.callbacks.onConnectionChange(
        'error',
        '连接 Gemini Live API 失败，请确认 API Key 有效、网络可访问 Google API 且所选模型支持 Live 模式。'
      );
    };

    this.ws.onclose = (ev) => {
      this.cleanupAudio();
      if (ev.code !== 1000 && ev.reason) {
        this.callbacks.onConnectionChange('error', `连接已断开 (${ev.code}): ${ev.reason}`);
      } else {
        this.callbacks.onConnectionChange('idle');
      }
      this.callbacks.onDuplexStateChange('idle');
    };
  }

  private async startAudioCapture() {
    if (!this.mediaStream) return;
    this.captureCtx = new AudioContext();
    this.playbackCtx = new AudioContext({ sampleRate: 24000 });
    this.nextPlaybackTime = this.playbackCtx.currentTime;

    this.sourceNode = this.captureCtx.createMediaStreamSource(this.mediaStream);
    this.processor = this.captureCtx.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (event) => {
      if (this.muted || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const inputData = event.inputBuffer.getChannelData(0);

      // Compute RMS level for real-time orb visualization
      let sum = 0;
      for (let i = 0; i < inputData.length; i++) {
        sum += inputData[i] * inputData[i];
      }
      const rms = Math.sqrt(sum / inputData.length);
      const normalized = Math.min(1, rms * 6.5);
      this.callbacks.onInputLevel(normalized);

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
    if (!this.playbackCtx) {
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

    const rms = Math.sqrt(sum / Math.max(1, pcm16.length));
    this.callbacks.onOutputLevel(Math.min(1, rms * 5.2));
    if (this.outputDecayTimer) window.clearTimeout(this.outputDecayTimer);
    this.outputDecayTimer = window.setTimeout(() => {
      this.callbacks.onOutputLevel(0);
    }, 280);

    const audioBuffer = this.playbackCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = this.playbackCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.playbackCtx.destination);

    const now = this.playbackCtx.currentTime;
    const startAt = Math.max(now + 0.02, this.nextPlaybackTime);
    source.start(startAt);
    this.nextPlaybackTime = startAt + audioBuffer.duration;

    this.isModelSpeaking = true;
    this.callbacks.onDuplexStateChange('speaking');

    this.activeSources.push(source);
    source.onended = () => {
      this.activeSources = this.activeSources.filter((s) => s !== source);
      if (this.activeSources.length === 0) {
        this.isModelSpeaking = false;
        this.callbacks.onOutputLevel(0);
        this.callbacks.onDuplexStateChange('listening');
      }
    };
  }

  public stopPlayback() {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    this.activeSources = [];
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

  private cleanupAudio() {
    this.stopPlayback();
    if (this.outputDecayTimer) {
      window.clearTimeout(this.outputDecayTimer);
      this.outputDecayTimer = null;
    }
    if (this.processor) {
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
    if (this.ws) {
      try {
        this.ws.close(1000, 'User ended session');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.cleanupAudio();
    this.pendingAssistantText = '';
    this.pendingUserText = '';
    this.isModelSpeaking = false;
  }
}
