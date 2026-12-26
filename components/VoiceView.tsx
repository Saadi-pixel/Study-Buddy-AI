import React, { useState, useRef, useEffect, useCallback } from 'react';
import { encode, decode } from '../geminiService';
import { getTextDir, hasUrduScript, stripDevanagari } from '../utils/language';

const TARGET_INPUT_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES_40MS = 640; // 40ms @ 16kHz
const OUTPUT_SAMPLE_RATE = 24000;

const PCM_CAPTURE_WORKLET_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetRate = ${TARGET_INPUT_SAMPLE_RATE};
    this.chunkSize = ${CHUNK_SAMPLES_40MS};
    this.chunk = new Int16Array(this.chunkSize);
    this.offset = 0;
    this.ratio = sampleRate / this.targetRate;
    this.resamplePos = 0;
  }

  flushSample(value) {
    const clamped = value < -1 ? -1 : value > 1 ? 1 : value;
    this.chunk[this.offset++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    if (this.offset >= this.chunkSize) {
      const out = this.chunk;
      this.port.postMessage(out.buffer, [out.buffer]);
      this.chunk = new Int16Array(this.chunkSize);
      this.offset = 0;
    }
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;
    const channel = input[0];

    if (sampleRate === this.targetRate) {
      for (let i = 0; i < channel.length; i++) {
        this.flushSample(channel[i]);
      }
      return true;
    }

    // Simple linear resampling if hardware AudioContext ignores 16kHz
    let pos = this.resamplePos;
    while (pos < channel.length) {
      const idx = Math.floor(pos);
      const nextIdx = idx + 1 < channel.length ? idx + 1 : idx;
      const frac = pos - idx;
      const sample = channel[idx] + (channel[nextIdx] - channel[idx]) * frac;
      this.flushSample(sample);
      pos += this.ratio;
    }
    this.resamplePos = pos - channel.length;
    return true;
  }
}

registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
`;

function decodePcm24kToBuffer(base64: string, ctx: AudioContext): AudioBuffer {
  const bytes = decode(base64);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const dataInt16 = new Int16Array(bytes.buffer, bytes.byteOffset, sampleCount);
  const audioBuffer = ctx.createBuffer(1, sampleCount, OUTPUT_SAMPLE_RATE);
  const channelData = audioBuffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    channelData[i] = dataInt16[i] / 32768.0;
  }
  return audioBuffer;
}

type VoiceError = {
  kind: 'mic' | 'connection';
  message: string;
};

const VoiceView: React.FC = () => {
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<VoiceError | null>(null);
  const [transcriptions, setTranscriptions] = useState<{ role: 'user' | 'buddy'; text: string }[]>([]);
  const [isBuddySpeaking, setIsBuddySpeaking] = useState(false);
  const [currentSpeech, setCurrentSpeech] = useState('');

  const sessionRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextInRef = useRef<AudioContext | null>(null);
  const audioContextOutRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);
  const workletUrlRef = useRef<string | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isCleaningUpRef = useRef(false);
  const isStartingRef = useRef(false);
  const sessionTokenRef = useRef(0);

  const currentInputTransRef = useRef('');
  const currentOutputTransRef = useRef('');

  const clearScheduledAudio = useCallback(() => {
    sourcesRef.current.forEach((s) => {
      try {
        s.stop();
      } catch {
        // ignore
      }
    });
    sourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setIsBuddySpeaking(false);
  }, []);

  const scheduleAudioChunk = useCallback((base64: string) => {
    const activeOutputCtx = audioContextOutRef.current;
    if (!activeOutputCtx || activeOutputCtx.state === 'closed' || !base64) return;
    try {
      const buffer = decodePcm24kToBuffer(base64, activeOutputCtx);
      if (buffer.length === 0) return;

      const sourceNode = activeOutputCtx.createBufferSource();
      sourceNode.buffer = buffer;
      sourceNode.connect(activeOutputCtx.destination);
      sourceNode.addEventListener('ended', () => {
        sourcesRef.current.delete(sourceNode);
        if (sourcesRef.current.size === 0) setIsBuddySpeaking(false);
      });

      const now = activeOutputCtx.currentTime;
      const startAt =
        nextStartTimeRef.current < now ? now + 0.015 : nextStartTimeRef.current;
      sourceNode.start(startAt);
      nextStartTimeRef.current = startAt + buffer.duration;
      sourcesRef.current.add(sourceNode);
      setIsBuddySpeaking(true);
    } catch (audioErr) {
      console.error('Audio playback decode failed:', audioErr);
    }
  }, []);

  const stopSession = useCallback(async () => {
    // Invalidate any in-flight startSession attempt immediately
    sessionTokenRef.current += 1;
    isStartingRef.current = false;

    if (isCleaningUpRef.current) return;
    isCleaningUpRef.current = true;

    try {
      if (workletNodeRef.current) {
        try {
          workletNodeRef.current.port.onmessage = null;
          workletNodeRef.current.disconnect();
        } catch {
          // ignore
        }
        workletNodeRef.current = null;
      }

      if (muteGainRef.current) {
        try {
          muteGainRef.current.disconnect();
        } catch {
          // ignore
        }
        muteGainRef.current = null;
      }

      if (workletUrlRef.current) {
        URL.revokeObjectURL(workletUrlRef.current);
        workletUrlRef.current = null;
      }

      if (sourceNodeRef.current) {
        try {
          sourceNodeRef.current.disconnect();
        } catch {
          // ignore
        }
        sourceNodeRef.current = null;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      if (sessionRef.current) {
        const ws = sessionRef.current;
        sessionRef.current = null;
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          try {
            ws.close();
          } catch {
            // ignore
          }
        }
      }

      clearScheduledAudio();

      if (audioContextInRef.current) {
        const ctx = audioContextInRef.current;
        audioContextInRef.current = null;
        try {
          await ctx.close();
        } catch {
          // ignore
        }
      }

      if (audioContextOutRef.current) {
        const ctx = audioContextOutRef.current;
        audioContextOutRef.current = null;
        try {
          await ctx.close();
        } catch {
          // ignore
        }
      }

      setIsActive(false);
      setIsConnecting(false);
      setIsBuddySpeaking(false);
      setCurrentSpeech('');
      currentInputTransRef.current = '';
      currentOutputTransRef.current = '';
      nextStartTimeRef.current = 0;
    } finally {
      isCleaningUpRef.current = false;
    }
  }, [clearScheduledAudio]);

  const startSession = async () => {
    if (isActive || isConnecting || isStartingRef.current || isCleaningUpRef.current || sessionRef.current) {
      return;
    }

    const myToken = sessionTokenRef.current + 1;
    sessionTokenRef.current = myToken;
    isStartingRef.current = true;
    const isStale = () => sessionTokenRef.current !== myToken;

    setIsConnecting(true);
    setError(null);
    setTranscriptions([]);
    setCurrentSpeech('Requesting microphone...');

    // Step 1: Request microphone permission separately from server connection
    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('UNSUPPORTED_MIC');
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (isStale()) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
    } catch (err: any) {
      if (isStale()) return;
      console.error('Microphone access failed:', err);
      const errName = err?.name || '';
      const message =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'Microphone permission was denied. Please allow microphone access in your browser settings and try again.'
          : errName === 'NotFoundError'
          ? 'No microphone was found on this device. Please connect a microphone and try again.'
          : 'Could not access your microphone. Please check your device permissions and try again.';
      setError({ kind: 'mic', message });
      await stopSession();
      return;
    }

    // Step 2: Prepare AudioContexts & load AudioWorklet off the main thread
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const inCtx = new AudioCtx({ sampleRate: TARGET_INPUT_SAMPLE_RATE, latencyHint: 'interactive' });
      const outCtx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE, latencyHint: 'interactive' });
      audioContextInRef.current = inCtx;
      audioContextOutRef.current = outCtx;

      if (outCtx.state === 'suspended') {
        await outCtx.resume();
      }
      if (!inCtx.audioWorklet) {
        throw new Error('AUDIO_WORKLET_UNSUPPORTED');
      }
      const blob = new Blob([PCM_CAPTURE_WORKLET_CODE], { type: 'application/javascript' });
      const workletUrl = URL.createObjectURL(blob);
      workletUrlRef.current = workletUrl;
      await inCtx.audioWorklet.addModule(workletUrl);

      if (isStale()) {
        await stopSession();
        return;
      }
    } catch (err) {
      if (isStale()) return;
      console.error('AudioContext/AudioWorklet setup failed:', err);
      setError({
        kind: 'mic',
        message: 'Your browser could not start low-latency audio capture. Please use a modern browser and retry.',
      });
      await stopSession();
      return;
    }

    // Step 3: Connect to secure server-side WebSocket proxy (/api/live)
    setCurrentSpeech('Connecting to live tutor...');
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.host}/api/live`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
      sessionRef.current = ws;
    } catch (err) {
      console.error('WebSocket creation failed:', err);
      setError({
        kind: 'connection',
        message: 'Could not connect to the voice tutor server. Please check your network and retry.',
      });
      await stopSession();
      return;
    }

    let gotConnected = false;

    const startMicStreaming = () => {
      const activeInputCtx = audioContextInRef.current;
      const activeStream = streamRef.current;
      if (!activeInputCtx || !activeStream || !sessionRef.current || isStale()) return;

      if (activeInputCtx.state === 'suspended') {
        activeInputCtx.resume().catch(() => {});
      }

      const source = activeInputCtx.createMediaStreamSource(activeStream);
      const workletNode = new AudioWorkletNode(activeInputCtx, 'pcm-capture-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
      });
      // Mute output path to prevent mic feedback while keeping the audio graph pulling
      const muteGain = activeInputCtx.createGain();
      muteGain.gain.value = 0;

      sourceNodeRef.current = source;
      workletNodeRef.current = workletNode;
      muteGainRef.current = muteGain;

      workletNode.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        const activeWs = sessionRef.current;
        if (!activeWs || activeWs.readyState !== WebSocket.OPEN || isCleaningUpRef.current || isStale()) {
          return;
        }
        const pcmBase64 = encode(new Uint8Array(event.data));
        activeWs.send(JSON.stringify({ audio: pcmBase64 }));
      };

      source.connect(workletNode);
      workletNode.connect(muteGain);
      muteGain.connect(activeInputCtx.destination);
    };

    ws.onmessage = (event) => {
      if (isStale()) return;
      let msg: Record<string, any>;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.error) {
        setError({
          kind: 'connection',
          message: typeof msg.error === 'string' ? msg.error : 'Voice tutor connection failed. Please retry.',
        });
        stopSession();
        return;
      }

      if (msg.status === 'connected' && !gotConnected) {
        gotConnected = true;
        isStartingRef.current = false;
        setIsActive(true);
        setIsConnecting(false);
        setCurrentSpeech("I'm listening...");
        startMicStreaming();
        return;
      }

      if (msg.status === 'closed') {
        stopSession();
        return;
      }

      if (typeof msg.outputTranscript === 'string') {
        const cleanChunk = stripDevanagari(msg.outputTranscript);
        if (cleanChunk) {
          currentOutputTransRef.current += cleanChunk;
          setCurrentSpeech(currentOutputTransRef.current);
        }
      } else if (typeof msg.inputTranscript === 'string') {
        const cleanChunk = stripDevanagari(msg.inputTranscript);
        if (cleanChunk) {
          currentInputTransRef.current += cleanChunk;
          setCurrentSpeech(currentInputTransRef.current);
        }
      }

      if (msg.turnComplete) {
        const userText = stripDevanagari(currentInputTransRef.current).trim();
        const buddyText = stripDevanagari(currentOutputTransRef.current).trim();
        if (userText || buddyText) {
          setTranscriptions((prev) =>
            [
              ...prev,
              ...(userText ? [{ role: 'user' as const, text: userText }] : []),
              ...(buddyText ? [{ role: 'buddy' as const, text: buddyText }] : []),
            ].slice(-10)
          );
        }
        currentInputTransRef.current = '';
        currentOutputTransRef.current = '';
        setCurrentSpeech('');
      }

      // Play every audio part synchronously in order with zero gaps or overlap
      if (Array.isArray(msg.audioChunks)) {
        for (const chunk of msg.audioChunks) {
          if (typeof chunk === 'string') scheduleAudioChunk(chunk);
        }
      } else if (typeof msg.audio === 'string') {
        scheduleAudioChunk(msg.audio);
      }

      if (msg.interrupted) {
        clearScheduledAudio();
        currentOutputTransRef.current = '';
      }
    };

    ws.onerror = () => {
      if (isStale()) return;
      setError({
        kind: 'connection',
        message: 'Could not reach the live tutor connection. Please check your internet connection and retry.',
      });
      stopSession();
    };

    ws.onclose = () => {
      if (isStale() || isCleaningUpRef.current) return;
      if (!gotConnected) {
        setError((prev) =>
          prev ?? {
            kind: 'connection',
            message: 'The live tutor connection closed before starting. Please try again.',
          }
        );
      }
      stopSession();
    };
  };

  useEffect(() => {
    const handlePageExit = () => {
      if (sessionRef.current) {
        try {
          sessionRef.current.close();
        } catch {
          // ignore
        }
        sessionRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (workletUrlRef.current) {
        URL.revokeObjectURL(workletUrlRef.current);
        workletUrlRef.current = null;
      }
    };
    window.addEventListener('beforeunload', handlePageExit);
    window.addEventListener('pagehide', handlePageExit);
    return () => {
      window.removeEventListener('beforeunload', handlePageExit);
      window.removeEventListener('pagehide', handlePageExit);
      stopSession();
    };
  }, [stopSession]);

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-slate-950 overflow-y-auto">
      <header className="h-16 md:h-20 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center shrink-0 z-10 shadow-sm">
        <div className="flex flex-col">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none">
            Live Tutor
          </h2>
          <div className="flex items-center gap-2 mt-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isActive ? 'bg-emerald-500 animate-pulse' : isConnecting ? 'bg-amber-400 animate-pulse' : 'bg-slate-300'
              }`}
            ></span>
            <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
              {isActive ? 'Session Live' : isConnecting ? 'Connecting...' : 'Voice Offline'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isActive && (
            <div className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-900 rounded-xl">
              <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">
                Voice: Kore
              </span>
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 w-full max-w-5xl mx-auto p-5 sm:p-8 flex flex-col items-center justify-center space-y-8 sm:space-y-10">
        {/* Interaction Center */}
        <div className="relative group">
          <div
            className={`absolute -inset-8 sm:-inset-12 rounded-full border-4 border-indigo-100 dark:border-indigo-900/50 transition-all duration-[2000ms] ${
              isActive ? 'scale-110 opacity-40 animate-pulse' : 'scale-75 opacity-0'
            }`}
          ></div>

          <button
            onClick={() => (isActive || isConnecting ? stopSession() : startSession())}
            className={`relative w-48 h-48 sm:w-64 sm:h-64 rounded-full flex flex-col items-center justify-center transition-all duration-500 z-10 shadow-2xl active:scale-95 cursor-pointer ${
              isActive
                ? 'bg-indigo-600 shadow-indigo-200 dark:shadow-none ring-8 ring-indigo-50 dark:ring-indigo-950/60'
                : isConnecting
                ? 'bg-slate-300 dark:bg-slate-700'
                : 'bg-white dark:bg-slate-900 border-4 border-slate-100 dark:border-slate-800'
            }`}
          >
            {isBuddySpeaking ? (
              <div className="flex items-end gap-1.5 h-14 sm:h-16">
                {[38, 68, 45, 82, 58, 76, 42, 64].map((height, i) => (
                  <div
                    key={i}
                    className="w-2 bg-white rounded-full animate-bounce"
                    style={{ height: `${height}%`, animationDuration: `${0.4 + i * 0.08}s` }}
                  ></div>
                ))}
              </div>
            ) : isActive ? (
              <div className="flex flex-col items-center gap-3">
                <div className="w-14 h-1 bg-white/40 rounded-full relative overflow-hidden"></div>
                <span className="text-white text-xs font-black uppercase tracking-[0.2em]">Tap to Stop</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <span className="text-6xl sm:text-7xl mb-1 grayscale">🎙️</span>
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                  {isConnecting ? 'Cancel' : 'Click to start'}
                </span>
              </div>
            )}
          </button>
        </div>

        {/* Live Subtitle & Error Area */}
        <div className="w-full max-w-2xl text-center min-h-[100px] flex flex-col items-center justify-center px-2">
          {error ? (
            <div className="w-full bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 px-5 py-4 rounded-2xl border border-rose-200 dark:border-rose-900/50 space-y-3 text-left sm:text-center">
              <div className="flex items-center sm:justify-center gap-2 font-black text-xs uppercase tracking-wider">
                <span>{error.kind === 'mic' ? '🎤' : '📡'}</span>
                <span>{error.kind === 'mic' ? 'Microphone Error' : 'Connection Error'}</span>
              </div>
              <p className="text-sm font-semibold">{error.message}</p>
              <button
                onClick={startSession}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer transition-colors"
              >
                Retry
              </button>
            </div>
          ) : currentSpeech ? (
            <p
              dir={getTextDir(currentSpeech)}
              className={`text-lg sm:text-2xl font-bold text-slate-800 dark:text-slate-100 leading-tight ${
                hasUrduScript(currentSpeech) ? 'urdu-text-center' : ''
              }`}
            >
              "{stripDevanagari(currentSpeech)}"
            </p>
          ) : isActive ? (
            <p className="text-slate-400 dark:text-slate-500 font-medium italic text-sm sm:text-base">
              Go ahead, ask me something about your studies...
            </p>
          ) : (
            <p className="text-slate-400 dark:text-slate-500 font-medium max-w-xs leading-relaxed text-sm">
              Start a voice session for a natural study conversation. Great for explaining tough concepts!
            </p>
          )}
        </div>

        {/* Transcript History */}
        {transcriptions.length > 0 && (
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-8 shadow-sm">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">
              Recent Exchange
            </h4>
            <div className="space-y-4 max-h-48 overflow-y-auto pr-2">
              {transcriptions.map((t, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-3 ${t.role === 'user' ? 'justify-end' : ''}`}
                >
                  {t.role === 'buddy' && (
                    <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950 flex items-center justify-center text-sm shrink-0">
                      🎓
                    </div>
                  )}
                  <div
                    dir={getTextDir(t.text)}
                    className={`px-4 py-2.5 rounded-2xl text-sm font-semibold ${
                      hasUrduScript(t.text) ? 'urdu-text text-right text-base' : ''
                    } ${
                      t.role === 'user'
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-tr-none'
                        : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 rounded-tl-none'
                    }`}
                  >
                    {stripDevanagari(t.text)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Action Footer */}
      {!isActive && !isConnecting && (
        <div className="p-6 sm:p-10 text-center shrink-0">
          <button
            onClick={startSession}
            className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white px-8 sm:px-12 py-4 sm:py-5 rounded-2xl sm:rounded-[2rem] font-black text-xs sm:text-sm uppercase tracking-[0.15em] shadow-xl transition-all active:scale-95 cursor-pointer"
          >
            Wake up Buddy 🚀
          </button>
        </div>
      )}
    </div>
  );
};

export default VoiceView;
