import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Loader2,
  Mic,
  MicOff,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  AiCallReminder,
  ChatMessage,
  InboxMessage,
  PlatformIntegration,
  ScheduleEvent,
  SmartMemory,
  TaskItem,
  UserProfile,
} from '../types/assistant.ts';
import { HoloOrb } from './HoloOrb.tsx';

interface PendingActionDraft {
  id: string;
  tool: string;
  args: Record<string, unknown>;
}

interface AiAssistantCenterProps {
  uid: string;
  profile: UserProfile;
  messages: ChatMessage[];
  inboxMessages: InboxMessage[];
  events: ScheduleEvent[];
  tasks: TaskItem[];
  callReminders: AiCallReminder[];
  memories: SmartMemory[];
  integrations: PlatformIntegration[];
  initialPrompt: string | null;
  onConsumeInitialPrompt: () => void;
  onSaveChatTurn: (role: 'user' | 'assistant', content: string, actionSummary?: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onExecuteProposedAction: (tool: string, args: Record<string, unknown>) => Promise<string>;
  onOpenVoiceAi?: () => void;
}

export const AiAssistantCenter: React.FC<AiAssistantCenterProps> = ({
  profile,
  messages,
  inboxMessages,
  events,
  tasks,
  callReminders,
  memories,
  integrations,
  initialPrompt,
  onConsumeInitialPrompt,
  onSaveChatTurn,
  onClearHistory,
  onExecuteProposedAction,
  onOpenVoiceAi,
}) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [pendingDrafts, setPendingDrafts] = useState<PendingActionDraft[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isId = profile.language === 'id';
  const assistantName = profile.assistantName?.trim() || 'PERSONAL AI ASSISTANT';
  const callName = profile.preferredCallName?.trim() || profile.displayName;

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      onConsumeInitialPrompt();
    }
  }, [initialPrompt, onConsumeInitialPrompt]);

  const playTts = async (text: string, msgId: string) => {
    if (!text.trim()) return;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setSpeakingId(msgId);
    try {
      const resp = await authFetch('/api/ai/tts', {
        method: 'POST',
        body: JSON.stringify({ text, voiceName: profile.voiceName }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || 'Text-to-speech failed');
      }
      const data = (await resp.json()) as { audioBase64: string; mimeType: string };
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setSpeakingId(null);
      audio.onerror = () => setSpeakingId(null);
      await audio.play();
    } catch (err) {
      setSpeakingId(null);
      setErrorText(err instanceof Error ? err.message : 'Unable to play voice audio');
    }
  };

  const stopSpeech = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setSpeakingId(null);
  };

  const handleSend = async (overrideText?: string) => {
    const queryText = (overrideText ?? input).trim();
    if (!queryText || sending) return;

    if (!profile.assistantOnline) {
      setErrorText(
        isId
          ? 'Status AI Assistant sedang Offline. Aktifkan kembali di header untuk mengirim pesan.'
          : 'AI Assistant is currently Offline. Switch to Online in the header to chat.'
      );
      return;
    }

    setErrorText(null);
    setSending(true);
    setInput('');

    try {
      const historyPayload = [...messages]
        .reverse()
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      const contextPayload = {
        userName: profile.displayName,
        assistantName,
        preferredCallName: callName,
        language: profile.language,
        currentTimeIso: new Date().toISOString(),
        memories: memories.slice(0, 20).map((m) => ({
          category: m.category,
          title: m.title,
          content: m.content,
        })),
        unreadMessages: inboxMessages.slice(0, 15).map((m) => ({
          id: m.id,
          platform: m.platform,
          senderName: m.senderName,
          subject: m.subject,
          body: m.body.slice(0, 400),
          priority: m.priority,
          isUnread: m.isUnread,
          needsReply: m.needsReply,
          receivedAt: m.receivedAt,
        })),
        events: events.slice(0, 15).map((e) => ({
          title: e.title,
          startTime: e.startTime,
          endTime: e.endTime,
          location: e.location,
        })),
        tasks: tasks.slice(0, 15).map((t) => ({
          title: t.title,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate,
        })),
        callReminders: callReminders.slice(0, 10).map((c) => ({
          title: c.title,
          scheduledAt: c.scheduledAt,
          status: c.status,
          recurrence: c.recurrence,
        })),
        connectedPlatforms: integrations.map((i) => ({
          platform: i.platform,
          status: i.status,
          allowRead: i.allowRead,
          allowSendWithConfirm: i.allowSendWithConfirm,
        })),
      };

      const resp = await authFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: queryText,
          history: historyPayload,
          context: contextPayload,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Assistant request failed');
      }

      await onSaveChatTurn('user', queryText);

      const actionsLog: string[] = [];
      const newPendingDrafts: PendingActionDraft[] = [];

      if (Array.isArray(data.proposedActions)) {
        for (const act of data.proposedActions) {
          if (act.requiresConfirmation) {
            newPendingDrafts.push({
              id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              tool: act.tool,
              args: act.args || {},
            });
          } else {
            const summary = await onExecuteProposedAction(act.tool, act.args || {});
            if (summary) actionsLog.push(summary);
          }
        }
      }

      if (newPendingDrafts.length > 0) {
        setPendingDrafts((prev) => [...prev, ...newPendingDrafts]);
      }

      const replyText = String(data.reply || '');
      await onSaveChatTurn('assistant', replyText, actionsLog.join(' · '));

      if (autoSpeak && replyText) {
        void playTts(replyText, `latest_${Date.now()}`);
      }
    } catch (err) {
      setInput(queryText);
      setErrorText(err instanceof Error ? err.message : 'Failed to communicate with AI Assistant');
    } finally {
      setSending(false);
    }
  };

  const toggleRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    setErrorText(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 200) return;

        setTranscribing(true);
        try {
          const buffer = await blob.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          let binary = '';
          for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          const base64 = btoa(binary);

          const resp = await authFetch('/api/ai/transcribe', {
            method: 'POST',
            body: JSON.stringify({ audioBase64: base64, mimeType }),
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || 'Voice transcription failed');
          if (data.text) {
            setInput(data.text);
            void handleSend(data.text);
          }
        } catch (err) {
          setErrorText(err instanceof Error ? err.message : 'Could not transcribe voice audio');
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorText(
        isId
          ? 'Izin mikrofon diperlukan untuk menggunakan Voice Assistant.'
          : 'Microphone permission is required for Voice Assistant.'
      );
    }
  };

  const confirmDraft = async (draft: PendingActionDraft) => {
    try {
      const summary = await onExecuteProposedAction(draft.tool, { ...draft.args, confirmed: true });
      setPendingDrafts((prev) => prev.filter((d) => d.id !== draft.id));
      await onSaveChatTurn('assistant', `${isId ? 'Tindakan dikonfirmasi:' : 'Confirmed action:'} ${summary}`);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Failed to execute confirmed action');
    }
  };

  const orderedMessages = [...messages].reverse();

  const orbState: 'idle' | 'listening' | 'thinking' | 'speaking' | 'offline' = !profile.assistantOnline
    ? 'offline'
    : recording
      ? 'listening'
      : transcribing || sending
        ? 'thinking'
        : speakingId
          ? 'speaking'
          : 'idle';

  return (
    <div className="flex flex-col h-[calc(100vh-7.5rem)] holo-panel-bright rounded-2xl overflow-hidden">
      {/* Holographic Assistant Toolbar */}
      <div className="px-6 py-4 border-b border-[#38BDF8]/15 bg-[#060B18]/65 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3.5">
          <HoloOrb size="sm" state={orbState} />
          <div>
            <h2 className="text-base font-semibold text-[#F0F6FC]">
              {assistantName}
            </h2>
            <p className="text-xs text-[#94A3B8]">
              {isId
                ? `Chat & Teks · Memanggil Anda ${callName}`
                : `Text Chat · Addressing you as ${callName}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onOpenVoiceAi && (
            <button
              type="button"
              onClick={onOpenVoiceAi}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium holo-btn-primary whitespace-nowrap shrink-0 cursor-pointer"
            >
              <AudioLines className="w-3.5 h-3.5" />
              <span>{isId ? 'Mode Voice AI Penuh' : 'Hands-Free Voice'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              autoSpeak
                ? 'bg-[#38BDF8]/15 border-[#38BDF8]/55 text-[#7DD3FC]'
                : 'holo-subsurface text-[#94A3B8] hover:text-[#F0F6FC]'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{isId ? 'Suara Otomatis' : 'Auto Speak'}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium holo-subsurface text-[#94A3B8] hover:text-[#F87171] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isId ? 'Hapus Riwayat' : 'Clear'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        {orderedMessages.length === 0 && (
          <div className="max-w-2xl mx-auto py-10 text-center space-y-5">
            <div className="flex justify-center">
              <HoloOrb size="lg" state={orbState} />
            </div>
            <h3 className="text-xl font-semibold holo-text-prism">
              {isId ? `Halo ${callName}, ada yang bisa ${assistantName} bantu?` : `Hello ${callName}, how can ${assistantName} assist you today?`}
            </h3>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              {isId
                ? 'Tanyakan pesan belum terbaca, minta ringkasan agenda, jadwalkan meeting dengan perintah alami, atau aktifkan panggilan pengingat.'
                : 'Ask about unread messages, request a daily brief, schedule meetings naturally, or create voice call reminders.'}
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              {[
                'Apakah ada pesan WhatsApp yang belum saya baca?',
                'Tolong rangkum semua pesan penting hari ini.',
                'Besok jam 10 pagi buatkan jadwal meeting dengan Budi.',
                'Ingatkan saya jam 3 sore untuk meeting.',
              ].map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => void handleSend(example)}
                  className="px-3.5 py-2 rounded-lg holo-subsurface hover:border-[#38BDF8]/55 text-xs text-[#E2E8F0] transition-colors cursor-pointer"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}

        {orderedMessages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-3xl rounded-xl px-4 py-3.5 space-y-2 ${
                m.role === 'user'
                  ? 'bg-[#38BDF8]/15 border border-[#38BDF8]/40 text-[#F0F6FC]'
                  : 'bg-[#070E1E]/85 border border-[#38BDF8]/20 text-[#E2E8F0]'
              }`}
            >
              <div className="flex items-center justify-between gap-4 text-xs text-[#94A3B8]">
                <span className="font-medium text-[#7DD3FC]">
                  {m.role === 'user' ? callName : assistantName}
                </span>
                {m.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() =>
                      speakingId === m.id ? stopSpeech() : void playTts(m.content, m.id)
                    }
                    className="inline-flex items-center gap-1 text-xs text-[#94A3B8] hover:text-[#38BDF8] cursor-pointer"
                    aria-label="Listen to response"
                  >
                    {speakingId === m.id ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5 text-[#38BDF8]" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{isId ? 'Dengarkan' : 'Speak'}</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <div className="text-sm leading-relaxed whitespace-pre-wrap">{m.content}</div>
              {m.actionSummary && (
                <div className="pt-2 border-t border-[#38BDF8]/15 text-xs text-[#5EEAD4]">
                  {m.actionSummary}
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Sensitive Action Confirmation Cards */}
        {pendingDrafts.map((draft) => (
          <div
            key={draft.id}
            className="max-w-xl holo-panel-bright rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#38BDF8]">
                {isId ? 'Konfirmasi Diperlukan Sebelum Mengirim' : 'Confirmation Required Before Sending'}
              </span>
              <span className="text-[#94A3B8]">{String(draft.args.platform || '')}</span>
            </div>
            <p className="text-xs text-[#94A3B8]">
              {isId ? 'Penerima:' : 'Recipient:'}{' '}
              <span className="text-[#F0F6FC] font-medium">{String(draft.args.recipientName || '')}</span>
            </p>
            <div className="p-3 holo-subsurface rounded-lg text-sm text-[#E2E8F0] whitespace-pre-wrap">
              {String(draft.args.replyText || '')}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void confirmDraft(draft)}
                className="inline-flex items-center gap-1.5 px-3 py-2 holo-btn-primary text-xs rounded-lg cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isId ? 'Setujui & Simpan/Kirim' : 'Confirm & Proceed'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingDrafts((prev) => prev.filter((d) => d.id !== draft.id))}
                className="inline-flex items-center gap-1.5 px-3 py-2 holo-subsurface text-xs text-[#94A3B8] hover:text-[#F0F6FC] rounded-lg cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{isId ? 'Batalkan' : 'Cancel'}</span>
              </button>
            </div>
          </div>
        ))}

        {(sending || transcribing) && (
          <div className="flex items-center gap-2 text-xs text-[#7DD3FC]">
            <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
            <span>
              {transcribing
                ? isId
                  ? 'Mentranskripsi suara Anda...'
                  : 'Transcribing voice input...'
                : isId
                  ? 'Asisten sedang berpikir...'
                  : 'Assistant is preparing response...'}
            </span>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Error Banner */}
      {errorText && (
        <div className="mx-6 mb-2 px-4 py-2.5 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 text-xs text-[#FCA5A5] flex items-center justify-between gap-2">
          <span>{errorText}</span>
          <button type="button" onClick={() => setErrorText(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Holographic Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="p-4 border-t border-[#38BDF8]/15 bg-[#060B18]/80 flex items-center gap-3"
      >
        <button
          type="button"
          onClick={() => void toggleRecording()}
          disabled={sending || transcribing}
          className={`p-3 rounded-lg border transition-colors shrink-0 cursor-pointer ${
            recording
              ? 'bg-[#DC2626]/20 border-[#DC2626] text-[#F87171]'
              : 'holo-subsurface text-[#94A3B8] hover:text-[#38BDF8] hover:border-[#38BDF8]/55'
          }`}
          title={isId ? 'Rekam perintah suara' : 'Voice microphone input'}
        >
          {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            recording
              ? isId
                ? 'Sedang merekam... klik mikrofon lagi untuk mengirim'
                : 'Recording... click mic again to send'
              : isId
                ? 'Tulis perintah atau pertanyaan dalam Bahasa Indonesia / English...'
                : 'Ask anything or give a secretary command (ID / EN)...'
          }
          className="flex-1 holo-subsurface focus:border-[#38BDF8] rounded-lg px-4 py-2.5 text-sm text-[#F0F6FC] placeholder-[#64748B] outline-none"
        />

        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="inline-flex items-center gap-2 px-4 py-2.5 holo-btn-primary text-sm rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">{isId ? 'Kirim' : 'Send'}</span>
        </button>
      </form>
    </div>
  );
};
