import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  X,
  MessageSquare,
  PhoneCall,
  Send,
  Copy,
  Check,
  AlertCircle,
  Volume2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

interface VoiceAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  autoStart?: boolean;
}

interface TranscriptEntry {
  id: string;
  speaker: 'user' | 'agent' | 'system';
  text: string;
  time: string;
}

interface VoicePublicConfig {
  enabled: boolean;
  agentName: string;
  voiceName: string;
  greeting: string;
  hotlineNumber: string;
  autoAnswer: boolean;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const buf = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(len / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

const VOICE_CLIENT_ID_KEY = 'tf_voice_client_id';
const VOICE_TRANSCRIPTS_KEY = 'tf_voice_transcripts_v1';

function getOrCreateVoiceClientId(): string {
  if (typeof window === 'undefined') return 'vc-server';
  try {
    let existing = window.localStorage.getItem(VOICE_CLIENT_ID_KEY);
    if (!existing) {
      existing = `vc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      window.localStorage.setItem(VOICE_CLIENT_ID_KEY, existing);
    }
    return existing;
  } catch {
    return `vc-${Date.now()}`;
  }
}

export const VoiceAgentModal: React.FC<VoiceAgentModalProps> = ({
  isOpen,
  onClose,
  autoStart = false,
}) => {
  const { user, profile } = useAuth();
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [config, setConfig] = useState<VoicePublicConfig>({
    enabled: true,
    agentName: 'ট্রাস্ট ফান্ড কাস্টমার কেয়ার (সারা)',
    voiceName: 'Kore',
    greeting: 'আসসালামু আলাইকুম, Trust Fund i-Banking-এ স্বাগতম। আমি কীভাবে আপনাকে সাহায্য করতে পারি?',
    hotlineNumber: '',
    autoAnswer: true,
  });

  const [callState, setCallState] = useState<'idle' | 'connecting' | 'listening' | 'speaking' | 'error'>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [amplitude, setAmplitude] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(true);
  const [mode, setMode] = useState<'voice' | 'text' | 'callback'>('voice');
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  // Text Chat Fallback state
  const [textQuestion, setTextQuestion] = useState('');
  const [askingText, setAskingText] = useState(false);

  // Callback Form state
  const [cbName, setCbName] = useState('');
  const [cbPhone, setCbPhone] = useState('');
  const [cbTopic, setCbTopic] = useState('');
  const [cbSubmitting, setCbSubmitting] = useState(false);
  const [cbSuccess, setCbSuccess] = useState<string | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [needsTapToStartCall, setNeedsTapToStartCall] = useState(false);

  // Refs to prevent stale closures inside Web Audio & WebSocket callbacks
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isMutedRef = useRef<boolean>(false);
  const callActiveRef = useRef<boolean>(false);
  const callAnsweredRef = useRef<boolean>(false);
  const serverReadyRef = useRef<boolean>(false);
  const readyPayloadRef = useRef<any>(null);
  const pendingRingEventsRef = useRef<Array<any>>([]);
  const ringStartedAtRef = useRef<number>(0);
  const ringTimerRef = useRef<number | null>(null);
  const speakingTimerRef = useRef<number | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const autoStartedRef = useRef<boolean>(false);
  const ringIntervalRef = useRef<number | null>(null);
  const ringOscRef = useRef<{ stop: () => void } | null>(null);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isInAppWebView = /FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|; wv\)/i.test(ua);
  const isAndroidDevice = /Android/i.test(ua);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    if (profile?.fullName && !cbName) setCbName(profile.fullName);
    if ((profile?.phone || user?.phone) && !cbPhone) setCbPhone(profile?.phone || user?.phone || '');
  }, [profile, user]);

  // Load public voice configuration on open (always start a fresh customer session)
  useEffect(() => {
    if (!isOpen) return;
    try {
      window.localStorage.removeItem(VOICE_TRANSCRIPTS_KEY);
    } catch {}

    fetch('/api/voice/config')
      .then((r) => r.json())
      .then((data) => {
        if (data && typeof data.enabled === 'boolean') {
          const normalizedName =
            data.agentName === 'ট্রাস্ট ফান্ড ভয়েস ডেস্ক (সারা)'
              ? 'ট্রাস্ট ফান্ড কাস্টমার কেয়ার (সারা)'
              : data.agentName;
          setConfig({ ...data, agentName: normalizedName });
        }
      })
      .catch(() => {});
  }, [isOpen]);

  // Scroll transcript cleanly
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  // Call duration timer
  useEffect(() => {
    if (callState !== 'listening' && callState !== 'speaking') return;
    const id = window.setInterval(() => {
      setDurationSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [callState]);

  const stopPlaybackQueue = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {}
    });
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const stopRingback = useCallback(() => {
    if (ringIntervalRef.current) {
      window.clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (ringOscRef.current) {
      try {
        ringOscRef.current.stop();
      } catch {}
      ringOscRef.current = null;
    }
  }, []);

  const startRingback = useCallback((ctx: AudioContext) => {
    stopRingback();
    const playPulse = () => {
      try {
        if (!callActiveRef.current && ctx.state === 'closed') return;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(440, ctx.currentTime);
        osc2.frequency.setValueAtTime(480, ctx.currentTime);

        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.036, ctx.currentTime + 0.06);
        gain.gain.setValueAtTime(0.036, ctx.currentTime + 0.85);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.0);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start();
        osc2.start();
        osc1.stop(ctx.currentTime + 1.05);
        osc2.stop(ctx.currentTime + 1.05);
        ringOscRef.current = {
          stop: () => {
            try {
              osc1.stop();
              osc2.stop();
              gain.disconnect();
            } catch {}
          },
        };
      } catch {}
    };

    playPulse();
    ringIntervalRef.current = window.setInterval(playPulse, 1450);
  }, [stopRingback]);

  const cleanupCall = useCallback(() => {
    callActiveRef.current = false;
    callAnsweredRef.current = false;
    serverReadyRef.current = false;
    readyPayloadRef.current = null;
    pendingRingEventsRef.current = [];
    if (ringTimerRef.current) {
      window.clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    stopRingback();
    if (speakingTimerRef.current) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    stopPlaybackQueue();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {}
      processorRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      try {
        inputCtxRef.current.close();
      } catch {}
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      try {
        outputCtxRef.current.close();
      } catch {}
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'end' }));
        }
        wsRef.current.close();
      } catch {}
      wsRef.current = null;
    }
    setAmplitude(0);
  }, [stopPlaybackQueue, stopRingback]);

  useEffect(() => {
    if (!isOpen) {
      cleanupCall();
      setCallState('idle');
      setDurationSec(0);
      setTranscripts([]);
      autoStartedRef.current = false;
    }
  }, [isOpen, cleanupCall]);

  const appendTranscript = useCallback((speaker: 'user' | 'agent' | 'system', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const nowTime = new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' });
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker && Date.now() - Number(last.id.split('-')[0]) < 4000) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text} ${clean}`.trim() },
        ];
      }
      return [...prev, { id: `${Date.now()}-${Math.random()}`, speaker, text: clean, time: nowTime }];
    });
  }, []);

  const playPcm24kChunk = useCallback((base64Data: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const samples = pcm16Base64ToFloat32(base64Data);
    if (samples.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, samples.length, 24000);
    audioBuffer.getChannelData(0).set(samples);

    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(ctx.destination);

    const now = ctx.currentTime;
    if (nextStartTimeRef.current < now) {
      nextStartTimeRef.current = now + 0.02;
    }
    const startAt = nextStartTimeRef.current;
    nextStartTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.add(src);
    src.onended = () => {
      activeSourcesRef.current.delete(src);
    };
    src.start(startAt);

    // Visual speaking feedback
    setCallState('speaking');
    setAmplitude(0.75);
    if (speakingTimerRef.current) window.clearTimeout(speakingTimerRef.current);
    speakingTimerRef.current = window.setTimeout(() => {
      if (callActiveRef.current) {
        setCallState('listening');
        setAmplitude(0.15);
      }
    }, Math.max(350, Math.round(audioBuffer.duration * 1000) + 120));
  }, []);

  const startVoiceCall = useCallback(async (isAutoOnLoad = false) => {
    cleanupCall();
    setErrorMsg(null);
    setNeedsTapToStartCall(false);
    setTranscripts([]);
    setDurationSec(0);
    setMode('voice');
    setCallState('connecting');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCallState('error');
      setErrorMsg(
        isBn
          ? 'এই ব্রাউজারে (যেমন Messenger ইন-অ্যাপ ব্রাউজার) মাইক্রোফোন অ্যাক্সেস বন্ধ থাকতে পারে। নিচের লিংক কপি করে Chrome/Safari-তে খুলুন অথবা সরাসরি "টেক্সট চ্যাট" ব্যবহার করুন।'
          : 'Microphone access is unavailable in this browser. Open in Chrome/Safari or use Text Chat below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      const outputCtx = new AudioCtx({ sampleRate: 24000 });
      await inputCtx.resume().catch(() => {});
      await outputCtx.resume().catch(() => {});
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;

      // Ensure suspended audio unlocks immediately if user touches screen during dialing
      const unlockAudio = () => {
        inputCtx.resume().catch(() => {});
        outputCtx.resume().catch(() => {});
      };
      window.addEventListener('pointerdown', unlockAudio, { once: true });

      ringStartedAtRef.current = Date.now();
      startRingback(outputCtx);

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams();
      params.set('clientId', getOrCreateVoiceClientId());
      if (user?.id) params.set('userId', user.id);
      if (profile?.phone || user?.phone) params.set('phone', profile?.phone || user?.phone || '');
      const wsUrl = `${wsProto}//${window.location.host}/ws/voice-agent?${params.toString()}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const handleServerMessage = (msg: any) => {
        if (msg.type === 'audio' && msg.data) {
          stopRingback();
          playPcm24kChunk(msg.data);
        } else if (msg.type === 'interrupted') {
          stopPlaybackQueue();
          if (callActiveRef.current) setCallState('listening');
        } else if (msg.type === 'transcript' && msg.text) {
          appendTranscript(msg.speaker === 'user' ? 'user' : 'agent', msg.text);
        }
      };

      const completeAnswerIfReady = () => {
        if (!callActiveRef.current || callAnsweredRef.current || !serverReadyRef.current) return;
        const RING_DURATION_MS = 2600;
        const elapsed = Date.now() - ringStartedAtRef.current;
        if (elapsed < RING_DURATION_MS) {
          if (ringTimerRef.current) window.clearTimeout(ringTimerRef.current);
          ringTimerRef.current = window.setTimeout(completeAnswerIfReady, RING_DURATION_MS - elapsed);
          return;
        }

        callAnsweredRef.current = true;
        stopRingback();
        setCallState('listening');

        const readyMsg = readyPayloadRef.current;
        if (readyMsg?.agentName) {
          const normalized =
            readyMsg.agentName === 'ট্রাস্ট ফান্ড ভয়েস ডেস্ক (সারা)'
              ? 'ট্রাস্ট ফান্ড কাস্টমার কেয়ার (সারা)'
              : readyMsg.agentName;
          setConfig((prev) => ({ ...prev, agentName: normalized }));
        }

        const queued = pendingRingEventsRef.current.splice(0);
        for (const item of queued) {
          handleServerMessage(item);
        }
      };

      ws.onopen = () => {
        callActiveRef.current = true;
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            serverReadyRef.current = true;
            readyPayloadRef.current = msg;
            completeAnswerIfReady();
          } else if (msg.type === 'error') {
            stopRingback();
            setErrorMsg(msg.error || 'কল কানেকশনে সমস্যা হয়েছে।');
            setCallState('error');
            cleanupCall();
          } else if (msg.type === 'ended') {
            stopRingback();
            cleanupCall();
            setCallState('idle');
          } else if (!callAnsweredRef.current) {
            pendingRingEventsRef.current.push(msg);
          } else {
            handleServerMessage(msg);
          }
        } catch {}
      };

      ws.onerror = () => {
        setErrorMsg(isBn ? 'ভয়েস সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' : 'Failed to connect to voice server.');
        setCallState('error');
        cleanupCall();
      };

      ws.onclose = () => {
        if (callActiveRef.current) {
          cleanupCall();
          setCallState('idle');
        }
      };

      // Start mic PCM streaming at 16kHz (send only once 2.6s ringback finishes and agent answers)
      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (!callActiveRef.current || !callAnsweredRef.current || isMutedRef.current) return;
        const activeWs = wsRef.current;
        if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;

        const inputData = e.inputBuffer.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < inputData.length; i++) {
          sum += inputData[i] * inputData[i];
        }
        const rms = Math.sqrt(sum / inputData.length);
        setAmplitude((prev) => Math.max(prev * 0.65, Math.min(1, rms * 6)));

        const base64 = float32ToPcm16Base64(inputData);
        activeWs.send(JSON.stringify({ type: 'audio', data: base64 }));
      };

      source.connect(processor);
      processor.connect(inputCtx.destination);
    } catch (err: any) {
      cleanupCall();
      const msg = String(err?.name || err?.message || '').toLowerCase();
      if (isAutoOnLoad && (msg.includes('notallowed') || msg.includes('permission') || msg.includes('gesture'))) {
        setCallState('idle');
        setNeedsTapToStartCall(true);
        return;
      }
      setCallState('error');
      if (msg.includes('notallowed') || msg.includes('permission')) {
        setErrorMsg(
          isBn
            ? 'মাইক্রোফোন অনুমতি দেওয়া হয়নি। অনুগ্রহ করে ব্রাউজারের Allow Microphone অপশন চালু করুন অথবা নিচের "টেক্সট চ্যাট" ব্যবহার করুন।'
            : 'Microphone permission denied. Please allow mic access or use Text Chat.'
        );
      } else {
        setErrorMsg(
          isBn
            ? 'মাইক্রোফোন চালু করা যায়নি। Chrome/Safari ব্রাউজার দিয়ে চেষ্টা করুন বা নিচের টেক্সট চ্যাট ব্যবহার করুন।'
            : 'Unable to start microphone. Try Chrome/Safari or use Text Chat.'
        );
      }
    }
  }, [cleanupCall, isBn, playPcm24kChunk, stopPlaybackQueue, appendTranscript, user, profile, startRingback, stopRingback]);

  useEffect(() => {
    if (isOpen && autoStart && !autoStartedRef.current && callState === 'idle') {
      autoStartedRef.current = true;
      startVoiceCall(true);
    }
  }, [isOpen, autoStart, callState, startVoiceCall]);

  const handleEndCall = () => {
    cleanupCall();
    setCallState('idle');
  };

  const handleSendTextQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = textQuestion.trim();
    if (!q || askingText) return;

    setTextQuestion('');
    appendTranscript('user', q);

    // If live voice call is active, send directly to live session too
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'text', text: q }));
      return;
    }

    setAskingText(true);
    try {
      const res = await fetch('/api/voice/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          userId: user?.id,
          phone: profile?.phone || user?.phone || '',
          clientId: getOrCreateVoiceClientId(),
          history: transcripts.slice(-14).map((t) => ({ speaker: t.speaker, text: t.text })),
        }),
      });
      const data = await res.json();
      if (res.ok && data.answer) {
        appendTranscript('agent', data.answer);
      } else {
        appendTranscript('system', data.error || 'উত্তর পেতে সমস্যা হয়েছে।');
      }
    } catch {
      appendTranscript('system', 'নেটওয়ার্ক সমস্যার কারণে উত্তর পাওয়া যায়নি।');
    } finally {
      setAskingText(false);
    }
  };

  const handleSubmitCallback = async (e: React.FormEvent) => {
    e.preventDefault();
    setCbSubmitting(true);
    setCbSuccess(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/voice/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callerName: cbName,
          callerPhone: cbPhone,
          topic: cbTopic || 'ভয়েস সাপোর্ট কলব্যাক অনুরোধ',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'অনুরোধ পাঠানো যায়নি');
      setCbSuccess(data.message || 'কলব্যাক অনুরোধ সফলভাবে জমা হয়েছে।');
      setCbTopic('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'কলব্যাক অনুরোধ পাঠানো যায়নি।');
    } finally {
      setCbSubmitting(false);
    }
  };

  const handleCopyCallLink = () => {
    const shareUrl = `${window.location.origin}/trust-fund-customer-care`;
    navigator.clipboard?.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  if (!isOpen) return null;

  const isCallActive = callState === 'connecting' || callState === 'listening' || callState === 'speaking';

  const statusText =
    callState === 'connecting'
      ? isBn ? 'রিং হচ্ছে — কাস্টমার কেয়ারে কল যাচ্ছে...' : 'Ringing...'
      : callState === 'speaking'
      ? isBn ? 'কাস্টমার কেয়ার কথা বলছেন' : 'Speaking'
      : callState === 'listening'
      ? isBn ? 'কল রিসিভ হয়েছে — কথা বলুন' : 'Connected — Speak now'
      : callState === 'error'
      ? isBn ? 'সংযোগ বিচ্ছিন্ন' : 'Disconnected'
      : isBn ? 'Trust Fund i-Banking Customer Care' : 'Ready to Call';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Trust Fund i-Banking Customer Care"
    >
      <div className="w-full sm:max-w-xl bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Drag handle on mobile */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center bg-slate-950">
          <div className="w-10 h-1.5 rounded-full bg-slate-700" />
        </div>

        {/* Top Voice Console Header */}
        <div className="bg-slate-950 text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-slate-800">
          <div className="min-w-0">
            <p className="text-[11px] text-emerald-400 font-semibold tracking-wide truncate">
              Trust Fund i-Banking Customer Care · {statusText} {isCallActive && `· ${formatTimer(durationSec)}`}
            </p>
            <h2 className="text-base sm:text-lg font-bold text-white truncate">
              {config.agentName}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCallLink}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="সরাসরি কল লিংক কপি করুন"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden xs:inline">{copiedLink ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                cleanupCall();
                onClose();
              }}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mode Switcher Tabs (Functional Segmented Controls) */}
        <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('voice')}
            className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
              mode === 'voice' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PhoneCall className="w-3.5 h-3.5 text-emerald-700" />
            <span>সরাসরি কল</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('text')}
            className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
              mode === 'text' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
            <span>টেক্সট চ্যাট</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('callback')}
            className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
              mode === 'callback' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Phone className="w-3.5 h-3.5 text-emerald-700" />
            <span>কলব্যাক</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Optional Official Hotline Strip if configured by Admin */}
          {config.hotlineNumber && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-emerald-950">অফিশিয়াল হটলাইন নম্বর</p>
                <p className="font-mono text-sm font-black text-emerald-800 tabular-nums">
                  {config.hotlineNumber}
                </p>
              </div>
              <a
                href={`tel:${config.hotlineNumber}`}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>ডায়াল করুন</span>
              </a>
            </div>
          )}

          {/* Facebook / Messenger In-App Browser Guidance */}
          {isInAppWebView && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-2.5">
              <p className="font-bold">
                আপনি Facebook / Messenger ইন-অ্যাপ ব্রাউজার থেকে খুলেছেন
              </p>
              <p className="text-[11px] text-amber-900 leading-relaxed">
                সরাসরি কল করতে সমস্যা হলে Chrome / Safari-তে খুলুন অথবা নিচ থেকে টেক্সট চ্যাট ও কলব্যাক ব্যবহার করুন:
              </p>
              <div className="flex flex-wrap gap-2">
                {isAndroidDevice && (
                  <a
                    href={`intent://${typeof window !== 'undefined' ? window.location.host : ''}/trust-fund-customer-care#Intent;scheme=https;package=com.android.chrome;end`}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Chrome-এ খুলুন</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCopyCallLink}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedLink ? 'লিংক কপি হয়েছে' : 'কল লিংক কপি'}</span>
                </button>
              </div>
            </div>
          )}

          {needsTapToStartCall && callState === 'idle' && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex items-center justify-between gap-3">
              <div>
                <p className="font-bold">ট্রাস্ট ফান্ড আই-ব্যাংকিং কাস্টমার কেয়ার কল প্রস্তুত</p>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  মাইক্রোফোন চালু করে রিং ও সরাসরি কথা শুরু করতে নিচের সবুজ বাটনে ১ বার ট্যাপ করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={() => startVoiceCall(false)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shrink-0 cursor-pointer whitespace-nowrap"
              >
                কল দিন
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="leading-relaxed">{errorMsg}</p>
                <div className="flex flex-wrap gap-2">
                  {isAndroidDevice && (
                    <a
                      href={`intent://${typeof window !== 'undefined' ? window.location.host : ''}/trust-fund-customer-care#Intent;scheme=https;package=com.android.chrome;end`}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold text-[11px] inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Chrome-এ কল করুন</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setMode('text')}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold text-[11px] cursor-pointer"
                  >
                    টেক্সট চ্যাটে প্রশ্ন করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('callback')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold text-[11px] cursor-pointer"
                  >
                    নম্বর দিন, আমরা কল করবো
                  </button>
                </div>
              </div>
            </div>
          )}

          {mode === 'voice' && (
            <>
              {/* Calm Responsive Audio Ring & Agent Presence */}
              <div className="py-5 flex flex-col items-center justify-center text-center space-y-4 bg-slate-50 rounded-2xl border border-slate-200/80 px-4">
                <div className="relative flex items-center justify-center w-32 h-32">
                  {/* Outer amplitude ring driven by real microphone / speaker audio or ringing */}
                  <div
                    className={`absolute inset-0 rounded-full bg-emerald-500/15 transition-transform duration-150 ease-out ${
                      callState === 'connecting' ? 'animate-ping' : ''
                    }`}
                    style={{
                      transform: `scale(${1 + amplitude * 0.35})`,
                      opacity: isCallActive ? 0.35 + amplitude * 0.55 : 0.2,
                    }}
                  />
                  <div
                    className="absolute inset-3 rounded-full border-2 border-emerald-600/30 transition-transform duration-150 ease-out"
                    style={{
                      transform: `scale(${1 + amplitude * 0.2})`,
                    }}
                  />
                  <div
                    className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center shadow-lg transition-colors duration-200 ${
                      callState === 'speaking'
                        ? 'bg-emerald-700 text-white'
                        : callState === 'connecting'
                        ? 'bg-emerald-600 text-white animate-pulse'
                        : isCallActive
                        ? 'bg-slate-900 text-emerald-400'
                        : 'bg-emerald-800 text-white'
                    }`}
                  >
                    {callState === 'connecting' ? (
                      <PhoneCall className="w-8 h-8" />
                    ) : callState === 'speaking' ? (
                      <Volume2 className="w-8 h-8" />
                    ) : (
                      <Mic className="w-8 h-8" />
                    )}
                  </div>
                </div>

                <div className="max-w-sm space-y-1">
                  <p className="text-sm font-bold text-slate-900">
                    {callState === 'connecting'
                      ? 'রিং হচ্ছে — ট্রাস্ট ফান্ড আই-ব্যাংকিং কাস্টমার কেয়ার কল রিসিভ করছে...'
                      : isCallActive
                      ? callState === 'speaking'
                        ? 'কাস্টমার কেয়ার প্রতিনিধি কথা বলছেন...'
                        : 'কল রিসিভ হয়েছে — সরাসরি বাংলায় কথা বলুন'
                      : 'সরাসরি কথা বলতে নিচের "কাস্টমার কেয়ারের সাথে কথা বলো" বাটনে চাপ দিন'}
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    লোন আবেদন, ৪.৫% সুদ, বিকাশ/নগদ/রকেট ফি (৳৩,৩৯০ / ৳৬,৬৯০), সেভিংস বা আপনার কার্ডের অবস্থা জানতে কথা বলুন।
                  </p>
                </div>

                <div className="text-[11px] text-slate-500 flex items-center justify-center gap-2 flex-wrap pt-1">
                  <span>বিকাশ: <strong className="font-mono text-slate-800">01923759961</strong></span>
                  <span aria-hidden="true">·</span>
                  <span>নগদ/রকেট: <strong className="font-mono text-slate-800">01740075787</strong></span>
                </div>
              </div>

              {/* Collapsible Live Transcript */}
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowTranscript((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 transition cursor-pointer"
                >
                  <span>কথোপকথনের লাইভ লেখা (Transcript)</span>
                  {showTranscript ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showTranscript && (
                  <div className="p-3.5 max-h-44 overflow-y-auto space-y-2.5 text-xs">
                    {transcripts.length === 0 ? (
                      <p className="text-slate-400 text-center py-4">
                        কল শুরু হলে এখানে কথোপকথন দেখা যাবে।
                      </p>
                    ) : (
                      transcripts.map((item) => (
                        <div
                          key={item.id}
                          className={`p-2.5 rounded-xl max-w-[90%] ${
                            item.speaker === 'user'
                              ? 'ml-auto bg-emerald-700 text-white'
                              : item.speaker === 'system'
                              ? 'mx-auto bg-amber-50 text-amber-900 border border-amber-200 text-center'
                              : 'mr-auto bg-slate-100 text-slate-900'
                          }`}
                        >
                          <p className="leading-relaxed">{item.text}</p>
                        </div>
                      ))
                    )}
                    <div ref={transcriptEndRef} />
                  </div>
                )}
              </div>
            </>
          )}

          {mode === 'text' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 h-64 overflow-y-auto space-y-2.5 text-xs">
                {transcripts.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 px-4 space-y-1">
                    <p className="font-semibold text-slate-700">{config.greeting}</p>
                    <p className="text-[11px]">আপনার যেকোনো প্রশ্ন নিচে বাংলায় বা ইংরেজিতে লিখুন।</p>
                  </div>
                ) : (
                  transcripts.map((item) => (
                    <div
                      key={item.id}
                      className={`p-2.5 rounded-xl max-w-[90%] ${
                        item.speaker === 'user'
                          ? 'ml-auto bg-emerald-700 text-white'
                          : 'mr-auto bg-white border border-slate-200 text-slate-900'
                      }`}
                    >
                      <p className="leading-relaxed">{item.text}</p>
                    </div>
                  ))
                )}
                {askingText && (
                  <p className="text-[11px] text-slate-400">উত্তর তৈরি হচ্ছে...</p>
                )}
                <div ref={transcriptEndRef} />
              </div>

              <form onSubmit={handleSendTextQuestion} className="flex items-center gap-2">
                <input
                  type="text"
                  value={textQuestion}
                  onChange={(e) => setTextQuestion(e.target.value)}
                  placeholder="এখানে আপনার প্রশ্ন লিখুন..."
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
                />
                <button
                  type="submit"
                  disabled={askingText || !textQuestion.trim()}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  <span>পাঠান</span>
                </button>
              </form>
            </div>
          )}

          {mode === 'callback' && (
            <form onSubmit={handleSubmitCallback} className="space-y-3.5 text-xs">
              {cbSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{cbSuccess}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">আপনার নাম</label>
                <input
                  type="text"
                  value={cbName}
                  onChange={(e) => setCbName(e.target.value)}
                  placeholder="যেমন: আরিফুল ইসলাম"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">মোবাইল নম্বর *</label>
                <input
                  type="tel"
                  required
                  value={cbPhone}
                  onChange={(e) => setCbPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 font-mono text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">কোন বিষয়ে সাহায্য চান?</label>
                <textarea
                  rows={2}
                  value={cbTopic}
                  onChange={(e) => setCbTopic(e.target.value)}
                  placeholder="যেমন: লোন আবেদন যাচাই / পেমেন্ট কনফার্মেশন..."
                  className="w-full p-3 rounded-xl border border-slate-300 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <button
                type="submit"
                disabled={cbSubmitting}
                className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition cursor-pointer disabled:opacity-50"
              >
                {cbSubmitting ? 'পাঠানো হচ্ছে...' : 'সাপোর্ট কলব্যাক অনুরোধ পাঠান'}
              </button>
            </form>
          )}
        </div>

        {/* Bottom Thumb-Zone Call Controls */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          {isCallActive ? (
            <>
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                className={`min-h-[48px] px-4 rounded-2xl border font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap ${
                  isMuted
                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                    : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                }`}
              >
                {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{isMuted ? 'মিউট আছে' : 'মিউট'}</span>
              </button>

              <button
                type="button"
                onClick={handleEndCall}
                className="flex-1 min-h-[48px] px-5 rounded-2xl bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer whitespace-nowrap"
              >
                <PhoneOff className="w-4 h-4" />
                <span>কল শেষ করুন</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => startVoiceCall(false)}
              className="w-full min-h-[48px] px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer whitespace-nowrap"
            >
              <PhoneCall className="w-4 h-4" />
              <span>{callState === 'error' ? 'পুনরায় কল শুরু করুন' : 'কাস্টমার কেয়ারের সাথে কথা বলো'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
