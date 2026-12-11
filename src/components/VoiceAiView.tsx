import { websocketUrl } from '../lib/mobileNetwork.ts';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  MessageSquareText,
  Mic,
  MicOff,
  Radio,
  ShieldCheck,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import type {
  AiCallReminder,
  InboxMessage,
  PlatformIntegration,
  ScheduleEvent,
  SmartMemory,
  TaskItem,
  UserProfile,
} from '../types/assistant.ts';
import { HoloOrb } from './HoloOrb.tsx';

interface PendingDraft {
  id: string;
  tool: string;
  args: Record<string, unknown>;
}

interface VoiceAiViewProps {
  profile: UserProfile;
  inboxMessages: InboxMessage[];
  events: ScheduleEvent[];
  tasks: TaskItem[];
  callReminders: AiCallReminder[];
  memories: SmartMemory[];
  integrations: PlatformIntegration[];
  onSaveChatTurn: (role: 'user' | 'assistant', content: string, actionSummary?: string) => Promise<void>;
  onExecuteProposedAction: (tool: string, args: Record<string, unknown>) => Promise<string>;
  onUpdateIdentity: (assistantName: string, preferredCallName: string) => Promise<void>;
  onOpenTextChat: () => void;
}

function float32ToPcm16Base64(samples: Float32Array): string {
  const buf = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const float32 = new Float32Array(bytes.byteLength / 2);
  for (let i = 0; i < float32.length; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export const VoiceAiView: React.FC<VoiceAiViewProps> = ({
  profile,
  inboxMessages,
  events,
  tasks,
  callReminders,
  memories,
  integrations,
  onSaveChatTurn,
  onExecuteProposedAction,
  onUpdateIdentity,
  onOpenTextChat,
}) => {
  const isId = profile.language === 'id';
  const assistantName = profile.assistantName?.trim() || 'PERSONAL AI ASSISTANT';
  const callName = profile.preferredCallName?.trim() || profile.displayName;

  const [sessionState, setSessionState] = useState<
    'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'error'
  >('idle');
  const [micMuted, setMicMuted] = useState(false);
  const [echoGuard, setEchoGuard] = useState(true);
  const [audioLevel, setAudioLevel] = useState(0);
  const [userCaption, setUserCaption] = useState('');
  const [aiCaption, setAiCaption] = useState('');
  const [actionBadge, setActionBadge] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [pendingDrafts, setPendingDrafts] = useState<PendingDraft[]>([]);

  const [editingIdentity, setEditingIdentity] = useState(false);
  const [aiNameDraft, setAiNameDraft] = useState(assistantName);
  const [callNameDraft, setCallNameDraft] = useState(callName);
  const [savingIdentity, setSavingIdentity] = useState(false);

  const attemptRef = useRef(0);
  const connectionTimerRef = useRef<number | undefined>(undefined);
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const micMutedRef = useRef(micMuted);
  micMutedRef.current = micMuted;
  const echoGuardRef = useRef(echoGuard);
  echoGuardRef.current = echoGuard;
  const isAiSpeakingRef = useRef(false);
  const playbackStoppedRef = useRef(false);
  const userTurnBufferRef = useRef('');
  const aiTurnBufferRef = useRef('');
  const actionSummaryBufferRef = useRef<string[]>([]);

  const buildContextPayload = useCallback(
    () => ({
      userName: profile.displayName,
      assistantName: profile.assistantName || 'PERSONAL AI ASSISTANT',
      preferredCallName: profile.preferredCallName || profile.displayName,
      language: profile.language,
      currentTimeIso: new Date().toISOString(),
      memories: memories.slice(0, 20).map((m) => ({
        category: m.category,
        title: m.title,
        content: m.content,
      })),
      unreadMessages: inboxMessages.slice(0, 12).map((m) => ({
        id: m.id,
        platform: m.platform,
        senderName: m.senderName,
        subject: m.subject,
        body: m.body.slice(0, 300),
        priority: m.priority,
        isUnread: m.isUnread,
        needsReply: m.needsReply,
        receivedAt: m.receivedAt,
      })),
      events: events.slice(0, 12).map((e) => ({
        title: e.title,
        startTime: e.startTime,
        endTime: e.endTime,
        location: e.location,
      })),
      tasks: tasks.slice(0, 12).map((t) => ({
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate,
      })),
      callReminders: callReminders.slice(0, 8).map((c) => ({
        title: c.title,
        scheduledAt: c.scheduledAt,
        status: c.status,
        recurrence: c.recurrence,
      })),
      connectedPlatforms: integrations
        .filter((i) => i.status !== 'disconnected')
        .map((i) => ({
          platform: i.platform,
          status: i.status,
          allowRead: i.allowRead,
          allowSendWithConfirm: i.allowSendWithConfirm,
        })),
    }),
    [profile, memories, inboxMessages, events, tasks, callReminders, integrations]
  );

  const stopAllPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    isAiSpeakingRef.current = false;
  }, []);

  const stopSpeaking = () => {
    playbackStoppedRef.current = true;
    stopAllPlayback();
    setAudioLevel(0);
    setSessionState('listening');
  };

  const cleanupVoiceSession = useCallback(() => {
    attemptRef.current += 1;
    window.clearTimeout(connectionTimerRef.current);
    playbackStoppedRef.current = false;
    stopAllPlayback();
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
    setAudioLevel(0);
  }, [stopAllPlayback]);

  const scheduleAudioChunk = useCallback((base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume();
    }

    const samples = base64Pcm16ToFloat32(base64Pcm);
    const buffer = outCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    isAiSpeakingRef.current = true;
    setSessionState('speaking');

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        isAiSpeakingRef.current = false;
        setSessionState((prev) => (prev === 'speaking' ? 'listening' : prev));
      }
    };

    // Subtle visual reactivity for orb while AI speaks
    let sum = 0;
    for (let i = 0; i < samples.length; i += 8) {
      sum += Math.abs(samples[i]);
    }
    const level = Math.min(1, (sum / (samples.length / 8)) * 4.5);
    setAudioLevel(level);
  }, []);

  const startLiveVoice = useCallback(async () => {
    if (!profile.assistantOnline) {
      setErrorText(
        isId
          ? 'Status AI sedang Offline. Aktifkan AI Online di header terlebih dahulu.'
          : 'AI Assistant is Offline. Switch AI Online in the header first.'
      );
      return;
    }

    cleanupVoiceSession();
    setErrorText(null);
    setSessionState('connecting');
    const attempt = attemptRef.current;

    try {
      const voiceUrl = websocketUrl('/ws/live');
      const user = auth.currentUser;
      if (!user) throw new Error('User authentication required');
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      outputCtxRef.current = outputCtx;
      void inputCtx.resume().catch(() => {});
      void outputCtx.resume().catch(() => {});

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (attemptRef.current !== attempt) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;

      const connectionError = isId
        ? 'Voice AI gagal terhubung. Periksa URL backend HTTPS dan status server, lalu coba lagi.'
        : 'Voice AI could not connect. Check the HTTPS backend URL and server status, then try again.';
      const failConnection = (message: string) => {
        if (attemptRef.current !== attempt) return;
        cleanupVoiceSession();
        setErrorText(message);
        setSessionState('error');
      };
      connectionTimerRef.current = window.setTimeout(() => failConnection(connectionError), 45000);
      const token = await user.getIdToken();
      if (attemptRef.current !== attempt) return;
      const ws = new WebSocket(voiceUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'auth',
            token,
            voiceName: profile.voiceName || 'Kore',
            context: buildContextPayload(),
          })
        );
      };

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data as string);

          if (msg.type === 'live_ready') {
            window.clearTimeout(connectionTimerRef.current);
            setSessionState('listening');
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(2048, 1, 1);
            processorRef.current = processor;

            processor.onaudioprocess = (e) => {
              if (micMutedRef.current || ws.readyState !== WebSocket.OPEN) return;
              const channelData = e.inputBuffer.getChannelData(0);

              let sqSum = 0;
              for (let i = 0; i < channelData.length; i += 4) {
                sqSum += channelData[i] * channelData[i];
              }
              const rms = Math.sqrt(sqSum / (channelData.length / 4));

              if (!isAiSpeakingRef.current) {
                setAudioLevel(Math.min(1, rms * 8));
              }

              // Smart echo guard: while AI speaks over loudspeakers, ignore soft echo unless user barges in loudly
              if (echoGuardRef.current && isAiSpeakingRef.current && rms < 0.065) {
                return;
              }

              const base64 = float32ToPcm16Base64(channelData);
              ws.send(JSON.stringify({ type: 'audio', data: base64 }));
            };

            source.connect(processor);
            processor.connect(inputCtx.destination);
            return;
          }

          if (msg.type === 'audio' && typeof msg.data === 'string') {
            if (!playbackStoppedRef.current) scheduleAudioChunk(msg.data);
            return;
          }

          if (msg.type === 'input_transcript' && typeof msg.text === 'string') {
            userTurnBufferRef.current += msg.text;
            setUserCaption(userTurnBufferRef.current.trim());
            setSessionState('thinking');
            return;
          }

          if (msg.type === 'output_transcript' && typeof msg.text === 'string') {
            aiTurnBufferRef.current += msg.text;
            setAiCaption(aiTurnBufferRef.current.trim());
            return;
          }

          if (msg.type === 'interrupted') {
            playbackStoppedRef.current = false;
            stopAllPlayback();
            aiTurnBufferRef.current = '';
            setSessionState('listening');
            return;
          }

          if (msg.type === 'tool_call') {
            const toolName = String(msg.name || '');
            const toolArgs = (msg.args || {}) as Record<string, unknown>;
            if (toolName === 'draft_message_reply') {
              setPendingDrafts((prev) => [
                ...prev,
                {
                  id: `vdraft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  tool: toolName,
                  args: toolArgs,
                },
              ]);
              ws.send(
                JSON.stringify({
                  type: 'tool_result',
                  id: msg.id,
                  name: toolName,
                  result: 'Draft prepared and shown on screen for user confirmation before sending.',
                })
              );
            } else {
              const summary = await onExecuteProposedAction(toolName, toolArgs);
              if (summary) {
                actionSummaryBufferRef.current.push(summary);
                setActionBadge(summary);
              }
              ws.send(
                JSON.stringify({
                  type: 'tool_result',
                  id: msg.id,
                  name: toolName,
                  result: summary || 'Action completed in workspace.',
                })
              );
            }
            return;
          }

          if (msg.type === 'turn_complete') {
            playbackStoppedRef.current = false;
            const uText = userTurnBufferRef.current.trim();
            const aText = aiTurnBufferRef.current.trim();
            const actions = actionSummaryBufferRef.current.join(' · ');
            userTurnBufferRef.current = '';
            aiTurnBufferRef.current = '';
            actionSummaryBufferRef.current = [];

            if (uText) {
              void onSaveChatTurn('user', uText);
            }
            if (aText) {
              void onSaveChatTurn('assistant', aText, actions || undefined);
            }
            if (!isAiSpeakingRef.current) {
              setSessionState('listening');
              setAudioLevel(0);
            }
            return;
          }

          if (msg.type === 'error') {
            failConnection(String(msg.error || connectionError));
          } else if (msg.type === 'live_closed' && attemptRef.current === attempt) {
            cleanupVoiceSession();
            setSessionState('idle');
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => failConnection(connectionError);
      ws.onclose = () => failConnection(connectionError);
    } catch (err) {
      if (attemptRef.current !== attempt) return;
      cleanupVoiceSession();
      const msg = err instanceof Error ? err.message : 'Unable to start hands-free voice';
      setErrorText(
        (err instanceof DOMException && err.name === 'NotAllowedError') || msg.toLowerCase().includes('permission')
          ? isId
            ? 'Izinkan Mikrofon di pengaturan aplikasi Android, lalu tekan Aktifkan Suara lagi.'
            : 'Grant microphone access in the app settings, then activate voice again.'
          : msg
      );
      setSessionState('idle');
    }
  }, [
    profile.assistantOnline,
    profile.voiceName,
    isId,
    cleanupVoiceSession,
    buildContextPayload,
    scheduleAudioChunk,
    stopAllPlayback,
    onExecuteProposedAction,
    onSaveChatTurn,
  ]);

  useEffect(() => cleanupVoiceSession, [cleanupVoiceSession]);

  // Push updated identity/context seamlessly to active live session
  useEffect(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && sessionState !== 'connecting') {
      wsRef.current.send(
        JSON.stringify({
          type: 'context_update',
          context: buildContextPayload(),
        })
      );
    }
  }, [profile.assistantName, profile.preferredCallName, profile.language, buildContextPayload, sessionState]);

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingIdentity(true);
    try {
      await onUpdateIdentity(
        aiNameDraft.trim() || 'PERSONAL AI ASSISTANT',
        callNameDraft.trim() || profile.displayName
      );
      setEditingIdentity(false);
    } finally {
      setSavingIdentity(false);
    }
  };

  const orbState: 'idle' | 'listening' | 'thinking' | 'speaking' | 'offline' = !profile.assistantOnline
    ? 'offline'
    : sessionState === 'speaking'
      ? 'speaking'
      : sessionState === 'thinking' || sessionState === 'connecting'
        ? 'thinking'
        : sessionState === 'listening' && !micMuted
          ? 'listening'
          : 'idle';

  const statusText = !profile.assistantOnline
    ? isId
      ? 'Asisten Offline'
      : 'Assistant Offline'
    : sessionState === 'connecting'
      ? isId
        ? 'Menghubungkan suara real-time...'
        : 'Connecting real-time voice...'
      : sessionState === 'speaking'
        ? isId
          ? `${assistantName} sedang berbicara...`
          : `${assistantName} is speaking...`
        : sessionState === 'thinking'
          ? isId
            ? `${assistantName} memproses perintah...`
            : `${assistantName} is processing...`
          : sessionState === 'listening'
            ? micMuted
              ? isId
                ? 'Mikrofon dijeda — klik ikon mikrofon untuk lanjut'
                : 'Microphone paused — click mic to resume'
              : isId
                ? `Langsung bicara saja, ${callName} — ${assistantName} mendengarkan`
                : `Speak naturally, ${callName} — ${assistantName} is listening`
            : isId
              ? 'Klik bola holografik untuk mulai berbicara langsung'
              : 'Click the holographic orb to start hands-free voice';

  return (
    <div className="relative min-h-[calc(100dvh-7.5rem)] sm:min-h-[540px] holo-panel-bright rounded-2xl overflow-hidden flex flex-col p-4 sm:p-8">
      {/* Deep Cosmic Radial Glow Behind Orb */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(56,189,248,0.14),rgba(99,102,241,0.06)_38%,transparent_68%)]"
        aria-hidden="true"
      />

      {/* Minimal Top Bar: Custom Identity + Switch to Text */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#5EEAD4]">
            <Radio className={`w-3.5 h-3.5 ${sessionState === 'listening' && !micMuted ? 'animate-pulse' : ''}`} />
            <span className="font-semibold tracking-wide uppercase truncate max-w-[200px] sm:max-w-xs">
              {assistantName}
            </span>
          </div>
          <span className="text-xs text-[#64748B]" aria-hidden="true">·</span>
          <span className="text-xs text-[#94A3B8] truncate">
            {isId ? 'Panggilan:' : 'Calling you:'}{' '}
            <span className="text-[#F0F6FC] font-medium">{callName}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setAiNameDraft(assistantName);
              setCallNameDraft(callName);
              setEditingIdentity(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 holo-subsurface hover:border-[#38BDF8]/55 rounded-lg text-[11px] text-[#7DD3FC] cursor-pointer"
          >
            <Edit3 className="w-3 h-3" />
            <span>{isId ? 'Ubah Nama' : 'Rename'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEchoGuard((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
              echoGuard
                ? 'bg-[#2DD4BF]/10 border-[#2DD4BF]/40 text-[#5EEAD4]'
                : 'holo-subsurface text-[#94A3B8]'
            }`}
            title={
              isId
                ? 'Melindungi mikrofon dari suara speaker agar tidak memutus diri sendiri'
                : 'Prevents loudspeaker feedback from interrupting AI speech'
            }
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isId ? 'Anti-Gema' : 'Echo Guard'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenTextChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 holo-subsurface hover:border-[#38BDF8]/55 rounded-lg text-xs text-[#E2E8F0] cursor-pointer"
          >
            <MessageSquareText className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>{isId ? 'Mode Chat Teks' : 'Text Chat'}</span>
          </button>
        </div>
      </div>

      {/* Centerpiece Interactive Holographic Orb */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-start sm:justify-center text-center gap-4 sm:gap-6 pt-4 pb-3">
        <button
          type="button"
          onClick={() => {
            if (sessionState === 'idle' || sessionState === 'error') {
              void startLiveVoice();
            } else if (sessionState === 'speaking') {
              stopSpeaking();
            } else {
              setMicMuted((m) => !m);
            }
          }}
          className="group focus:outline-none cursor-pointer transition-transform active:scale-95"
          title={
            sessionState === 'idle' || sessionState === 'error'
              ? isId
                ? 'Klik untuk aktifkan suara otomatis'
                : 'Click to activate hands-free voice'
              : isId
                ? 'Klik untuk jeda mikrofon atau hentikan suara AI'
                : 'Click to pause mic or interrupt AI'
          }
        >
          <HoloOrb size="xl" state={orbState} audioLevel={audioLevel} className="scale-[0.88] sm:scale-100" />
        </button>

        <div className="space-y-2 max-w-xl px-2 sm:px-4">
          <p className="text-sm sm:text-base font-medium text-[#7DD3FC]">{statusText}</p>

          {actionBadge && (
            <p className="text-xs font-medium text-[#5EEAD4]">
              {actionBadge}
            </p>
          )}

          {(userCaption || aiCaption) && (
            <div className="space-y-1 pt-1">
              {userCaption && (
                <p className="text-xs text-[#94A3B8] italic">
                  &ldquo;{userCaption}&rdquo;
                </p>
              )}
              {aiCaption && (
                <p className="text-xs sm:text-sm text-[#E2E8F0] line-clamp-2">
                  {aiCaption}
                </p>
              )}
            </div>
          )}

          {errorText && (
            <p className="text-xs text-[#FCA5A5] pt-1">{errorText}</p>
          )}
        </div>

        <div className="relative z-10 w-full px-1 pb-1 pt-2 bg-[linear-gradient(180deg,rgba(4,7,17,0),rgba(4,7,17,0.82)_28%,rgba(4,7,17,0.96)_100%)] grid grid-cols-2 gap-2 max-w-sm">
          {sessionState === 'idle' || sessionState === 'error' ? (
            <button
              type="button"
              onClick={() => void startLiveVoice()}
              className="col-span-2 inline-flex min-h-11 items-center justify-center gap-2 px-4 sm:px-5 py-2.5 holo-btn-primary text-xs sm:text-sm rounded-xl cursor-pointer shadow-[0_10px_30px_-14px_rgba(56,189,248,0.65)]"
            >
              <Mic className="w-4 h-4" />
              <span>{isId ? 'Aktifkan Suara Langsung' : 'Activate Hands-Free Voice'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setMicMuted((m) => !m)}
                className={`inline-flex min-h-11 items-center justify-center gap-2 px-2 sm:px-4 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                  micMuted
                    ? 'bg-[#DC2626]/15 border-[#DC2626]/50 text-[#FCA5A5]'
                    : 'holo-subsurface hover:border-[#38BDF8]/55 text-[#F0F6FC]'
                }`}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#2DD4BF]" />}
                <span>
                  {micMuted
                    ? isId
                      ? 'Lanjutkan Mikrofon'
                      : 'Resume Mic'
                    : isId
                      ? 'Jeda Mikrofon'
                      : 'Pause Mic'}
                </span>
              </button>

              <button
                type="button"
                disabled={sessionState !== 'speaking'}
                onClick={stopSpeaking}
                className="inline-flex min-h-11 items-center justify-center gap-2 px-2 sm:px-4 py-2.5 holo-subsurface hover:border-[#818CF8]/60 rounded-xl text-xs font-medium text-[#E2E8F0] cursor-pointer disabled:opacity-40 disabled:cursor-default"
              >
                <VolumeX className="w-4 h-4 text-[#818CF8]" />
                <span>{isId ? 'Stop Bicara' : 'Stop Speaking'}</span>
              </button>
            </>
          )}
        </div>

        {/* Sensitive Draft Confirmation if AI Prepared a Reply */}
        {pendingDrafts.map((draft) => (
          <div
            key={draft.id}
            className="max-w-md w-full holo-panel rounded-xl p-4 text-left space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#38BDF8]">
                {isId ? 'Konfirmasi Draf Balasan' : 'Confirm Reply Draft'}
              </span>
              <span className="text-[#94A3B8]">{String(draft.args.platform || '')}</span>
            </div>
            <p className="text-xs text-[#E2E8F0] line-clamp-3">
              {String(draft.args.replyText || '')}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const summary = await onExecuteProposedAction(draft.tool, { ...draft.args, confirmed: true });
                  setPendingDrafts((prev) => prev.filter((d) => d.id !== draft.id));
                  if (summary) setActionBadge(summary);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 holo-btn-primary text-xs rounded-lg cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isId ? 'Kirim' : 'Confirm'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingDrafts((prev) => prev.filter((d) => d.id !== draft.id))}
                className="inline-flex items-center gap-1 px-3 py-1.5 holo-subsurface text-xs text-[#94A3B8] rounded-lg cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{isId ? 'Batal' : 'Dismiss'}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Quick Inline Rename Modal */}
      {editingIdentity && (
        <div className="fixed inset-0 z-50 bg-[#040711]/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveIdentity(e)}
            className="max-w-md w-full holo-panel-bright rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F0F6FC]">
                {isId ? 'Atur Nama AI & Panggilan Anda' : 'Customize AI & Your Call Name'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingIdentity(false)}
                className="text-[#94A3B8] hover:text-[#F0F6FC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  {isId ? 'Nama Asisten AI' : 'AI Assistant Name'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={aiNameDraft}
                  onChange={(e) => setAiNameDraft(e.target.value)}
                  placeholder="Contoh: Jarvis, Nova, Aura"
                  className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  {isId ? 'AI Memanggil Anda Sebagai' : 'How AI Calls You'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={callNameDraft}
                  onChange={(e) => setCallNameDraft(e.target.value)}
                  placeholder="Contoh: Bos, Pak Faisal, Tuan, Kak..."
                  className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingIdentity(false)}
                className="px-4 py-2 holo-subsurface text-xs text-[#94A3B8] rounded-xl cursor-pointer"
              >
                {isId ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={savingIdentity}
                className="px-4 py-2 holo-btn-primary text-xs rounded-xl cursor-pointer"
              >
                {savingIdentity ? (isId ? 'Menyimpan...' : 'Saving...') : isId ? 'Simpan' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
