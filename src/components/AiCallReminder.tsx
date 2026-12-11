import React, { useRef, useState } from 'react';
import {
  Clock,
  Loader2,
  Mic,
  MicOff,
  Moon,
  Phone,
  PhoneCall,
  PhoneOff,
  Plus,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  AiCallReminder,
  ServerIntegrationStatus,
  UserProfile,
} from '../types/assistant.ts';
import { HoloOrb } from './HoloOrb.tsx';

interface AiCallReminderProps {
  profile: UserProfile;
  defaultPhoneNumber: string;
  callReminders: AiCallReminder[];
  serverStatus: ServerIntegrationStatus | null;
  activeCall: AiCallReminder | null;
  onSetActiveCall: (call: AiCallReminder | null) => void;
  onCreateCallReminder: (
    data: Omit<AiCallReminder, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateCallReminder: (
    callId: string,
    patch: Partial<Pick<AiCallReminder, 'status' | 'scheduledAt' | 'transcript' | 'callSid'>>
  ) => Promise<void>;
  onDeleteCallReminder: (callId: string) => Promise<void>;
}

export const AiCallReminderView: React.FC<AiCallReminderProps> = ({
  profile,
  defaultPhoneNumber,
  callReminders,
  serverStatus,
  activeCall,
  onSetActiveCall,
  onCreateCallReminder,
  onUpdateCallReminder,
  onDeleteCallReminder,
}) => {
  const isId = profile.language === 'id';
  const [title, setTitle] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [recurrence, setRecurrence] = useState<AiCallReminder['recurrence']>('once');
  const [priority, setPriority] = useState<AiCallReminder['priority']>('important');
  const [phoneNumber, setPhoneNumber] = useState(defaultPhoneNumber || '');
  const [creating, setCreating] = useState(false);

  const [callLines, setCallLines] = useState<Array<{ speaker: 'AI' | 'User'; text: string }>>([]);
  const [replyText, setReplyText] = useState('');
  const [callBusy, setCallBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [callNote, setCallNote] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const playVoice = async (text: string) => {
    try {
      const resp = await authFetch('/api/ai/tts', {
        method: 'POST',
        body: JSON.stringify({ text, voiceName: profile.voiceName }),
      });
      if (!resp.ok) return;
      const data = await resp.json();
      if (data.audioBase64) {
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        await audio.play().catch(() => {});
      }
    } catch {
      // Non-fatal if browser blocks autoplay
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      await onCreateCallReminder({
        title: title.trim(),
        scheduledAt: new Date(scheduledAt).toISOString(),
        recurrence,
        priority,
        phoneNumber: phoneNumber.trim(),
        status: 'scheduled',
        transcript: '',
        callSid: '',
      });
      setTitle('');
    } finally {
      setCreating(false);
    }
  };

  const startSmartCall = async (reminder: AiCallReminder) => {
    onSetActiveCall(reminder);
    setCallNote(null);
    const timeFormatted = new Date(reminder.scheduledAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const greeting = isId
      ? `Halo, saya asisten pribadi Anda. Saya ingin mengingatkan bahwa pukul ${timeFormatted} Anda memiliki jadwal ${reminder.title}. Apakah Anda sudah siap?`
      : `Hello, this is your personal AI assistant calling to remind you that at ${timeFormatted} you have ${reminder.title}. Are you ready?`;

    setCallLines([{ speaker: 'AI', text: greeting }]);
    await onUpdateCallReminder(reminder.id, { status: 'ringing', transcript: `AI: ${greeting}` });

    // Attempt official Twilio telephony call if configured and phone number provided
    if (reminder.phoneNumber && serverStatus?.telephony.twilioConfigured) {
      try {
        const resp = await authFetch('/api/calls/trigger-twilio', {
          method: 'POST',
          body: JSON.stringify({
            toPhoneNumber: reminder.phoneNumber,
            spokenMessage: greeting,
          }),
        });
        const data = await resp.json();
        if (data.initiated && data.callSid) {
          await onUpdateCallReminder(reminder.id, { callSid: data.callSid });
          setCallNote(`Twilio call initiated (SID: ${data.callSid})`);
        }
      } catch (err) {
        setCallNote(err instanceof Error ? err.message : 'Twilio trigger error');
      }
    } else if (!serverStatus?.telephony.twilioConfigured) {
      setCallNote(
        isId
          ? 'Panggilan Suara Web AI aktif (tambahkan kredensial Twilio di Settings > Secrets untuk panggilan seluler PSTN).'
          : 'Interactive Web AI Voice Call active (add Twilio credentials in Settings > Secrets for PSTN mobile dialing).'
      );
    }

    void playVoice(greeting);
  };

  const submitUserVoiceReply = async (spokenText: string) => {
    if (!activeCall || !spokenText.trim() || callBusy) return;
    setCallBusy(true);
    setReplyText('');
    const updatedLines = [...callLines, { speaker: 'User' as const, text: spokenText.trim() }];
    setCallLines(updatedLines);

    try {
      const resp = await authFetch('/api/ai/call-turn', {
        method: 'POST',
        body: JSON.stringify({
          reminderTitle: activeCall.title,
          scheduledAt: activeCall.scheduledAt,
          userResponse: spokenText.trim(),
          language: profile.language,
          voiceName: profile.voiceName,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Call dialogue error');

      const nextLines = [...updatedLines, { speaker: 'AI' as const, text: data.replyText }];
      setCallLines(nextLines);
      const transcriptText = nextLines.map((l) => `${l.speaker}: ${l.text}`).join('\n');

      if (data.audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        await audio.play().catch(() => {});
      }

      if (data.action === 'snooze') {
        const mins = Math.max(5, Math.min(120, Number(data.snoozeMinutes) || 15));
        const snoozedTime = new Date(Date.now() + mins * 60000).toISOString();
        await onUpdateCallReminder(activeCall.id, {
          status: 'snoozed',
          scheduledAt: snoozedTime,
          transcript: transcriptText,
        });
      } else if (data.action === 'complete') {
        await onUpdateCallReminder(activeCall.id, {
          status: 'completed',
          transcript: transcriptText,
        });
      } else {
        await onUpdateCallReminder(activeCall.id, { transcript: transcriptText });
      }
    } catch (err) {
      setCallNote(err instanceof Error ? err.message : 'Failed to process voice reply');
    } finally {
      setCallBusy(false);
    }
  };

  const toggleVoiceMic = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const buffer = await blob.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
        const base64 = btoa(binary);
        const resp = await authFetch('/api/ai/transcribe', {
          method: 'POST',
          body: JSON.stringify({ audioBase64: base64, mimeType }),
        });
        const data = await resp.json();
        if (data.text) {
          void submitUserVoiceReply(data.text);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setCallNote(isId ? 'Izin mikrofon diperlukan untuk berbicara.' : 'Microphone permission required.');
    }
  };

  const endCall = async () => {
    if (activeCall && activeCall.status === 'ringing') {
      await onUpdateCallReminder(activeCall.id, { status: 'completed' });
    }
    onSetActiveCall(null);
    setCallLines([]);
  };

  return (
    <div className="space-y-6">
      {/* SMART AI CALL Hero Banner */}
      <div className="relative rounded-2xl overflow-hidden holo-panel">
        <img
          src="/src/assets/images/holo_command_backdrop_1796944632656.jpg"
          alt="Holographic Smart AI Call Backdrop"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="relative bg-gradient-to-r from-[#040711]/95 via-[#070E22]/88 to-[#0B1733]/78 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#38BDF8]">
              <PhoneCall className="w-4 h-4" />
              <span>SMART AI CALL</span>
            </div>
            <h2 className="text-2xl font-semibold holo-text-prism">
              {isId
                ? 'Panggilan Suara Pengingat Otomatis & Interaktif'
                : 'Proactive AI Voice Call Reminders'}
            </h2>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              {isId
                ? 'Saat jadwal penting tiba, asisten AI dapat menelepon Anda secara natural, membacakan agenda, dan memahami jawaban suara Anda seperti menunda 15 menit.'
                : 'When critical deadlines or meetings arrive, your AI assistant calls you, speaks your agenda naturally, and understands spoken responses like snoozing 15 minutes.'}
            </p>
          </div>

          <div className="holo-panel-bright rounded-2xl p-4 space-y-2 text-xs min-w-[260px]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#94A3B8]">Twilio Telephony</span>
              <span className={serverStatus?.telephony.twilioConfigured ? 'text-[#5EEAD4] font-medium' : 'text-[#7DD3FC] font-medium'}>
                {serverStatus?.telephony.twilioConfigured ? 'Connected' : 'Web Voice Mode'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#94A3B8] flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{isId ? 'Jam Tenang' : 'Quiet Hours'}</span>
              </span>
              <span className="font-mono text-[#F0F6FC]">
                {profile.quietHoursEnabled
                  ? `${profile.quietHoursStart}–${profile.quietHoursEnd}`
                  : 'Off'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Active Call Modal / Stage */}
      {activeCall && (
        <div className="holo-panel-bright rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4">
              <HoloOrb
                size="md"
                state={recording ? 'listening' : callBusy ? 'thinking' : 'speaking'}
              />
              <div>
                <p className="text-xs text-[#38BDF8] font-semibold">
                  {isId ? 'Panggilan AI Sedang Berlangsung' : 'Live Smart AI Call'}
                </p>
                <h3 className="text-lg font-semibold text-[#F0F6FC]">{activeCall.title}</h3>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {recording
                    ? isId ? 'Mendengarkan suara Anda...' : 'Listening to your voice...'
                    : callBusy
                      ? isId ? 'Memproses jawaban...' : 'Processing response...'
                      : isId ? 'Asisten AI siap berbicara' : 'AI Voice Channel Active'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void endCall()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#DC2626] text-white text-xs font-semibold rounded-xl hover:bg-[#EF4444] cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>{isId ? 'Akhiri Panggilan' : 'End Call'}</span>
            </button>
          </div>

          {callNote && (
            <p className="text-xs text-[#94A3B8] holo-subsurface rounded-xl px-3.5 py-2.5">
              {callNote}
            </p>
          )}

          <div className="space-y-3 holo-subsurface rounded-xl p-4 max-h-60 overflow-y-auto">
            {callLines.map((line, i) => (
              <div key={i} className="text-sm leading-relaxed">
                <span className={`font-semibold mr-2 ${line.speaker === 'AI' ? 'text-[#38BDF8]' : 'text-[#2DD4BF]'}`}>
                  {line.speaker === 'AI' ? 'AI Assistant:' : 'Anda:'}
                </span>
                <span className="text-[#E2E8F0]">{line.text}</span>
              </div>
            ))}
            {callBusy && (
              <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38BDF8]" />
                <span>{isId ? 'Memproses respons suara...' : 'Processing response...'}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleVoiceMic()}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                recording
                  ? 'bg-[#DC2626]/20 border-[#DC2626] text-[#F87171]'
                  : 'holo-btn-primary border-transparent'
              }`}
            >
              {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>
                {recording
                  ? isId ? 'Berhenti Bicara' : 'Stop Speaking'
                  : isId ? 'Jawab dengan Suara' : 'Speak Reply'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void submitUserVoiceReply('Belum, ingatkan lagi 15 menit.')}
              className="px-3 py-2 holo-subsurface hover:border-[#38BDF8]/50 rounded-xl text-xs text-[#E2E8F0] cursor-pointer"
            >
              "Belum, ingatkan lagi 15 menit"
            </button>

            <button
              type="button"
              onClick={() => void submitUserVoiceReply('Sudah siap, terima kasih.')}
              className="px-3 py-2 holo-subsurface hover:border-[#38BDF8]/50 rounded-xl text-xs text-[#E2E8F0] cursor-pointer"
            >
              "Sudah siap"
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitUserVoiceReply(replyText);
              }}
              className="flex-1 flex items-center gap-2 min-w-[200px]"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={isId ? 'Atau ketik respons Anda...' : 'Or type your call reply...'}
                className="flex-1 holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3 py-2 text-xs text-[#F0F6FC] placeholder-[#64748B] outline-none"
              />
              <button
                type="submit"
                disabled={!replyText.trim() || callBusy}
                className="px-3.5 py-2 holo-subsurface hover:border-[#38BDF8]/50 rounded-xl text-xs text-[#F0F6FC] cursor-pointer disabled:opacity-40"
              >
                {isId ? 'Kirim' : 'Reply'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Call Reminder + Call History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="lg:col-span-5 holo-panel rounded-2xl p-6 space-y-4 h-fit"
        >
          <h3 className="text-base font-semibold text-[#F0F6FC]">
            {isId ? 'Jadwalkan Pengingat Panggilan AI' : 'Schedule AI Voice Call Reminder'}
          </h3>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">
                {isId ? 'Agenda / Topik Pengingat' : 'Reminder Topic / Agenda'}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isId ? 'Meeting dengan tim produk' : 'Team quarterly sync'}
                className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">
                {isId ? 'Tanggal & Jam Panggilan' : 'Date & Time'}
              </label>
              <input
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] font-mono outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  {isId ? 'Pengulangan' : 'Recurrence'}
                </label>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as AiCallReminder['recurrence'])}
                  className="w-full holo-subsurface rounded-xl px-3 py-2 text-xs text-[#F0F6FC] outline-none"
                >
                  <option value="once">{isId ? 'Sekali' : 'Once'}</option>
                  <option value="daily">{isId ? 'Harian' : 'Daily'}</option>
                  <option value="weekly">{isId ? 'Mingguan' : 'Weekly'}</option>
                  <option value="monthly">{isId ? 'Bulanan' : 'Monthly'}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  {isId ? 'Prioritas' : 'Priority'}
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as AiCallReminder['priority'])}
                  className="w-full holo-subsurface rounded-xl px-3 py-2 text-xs text-[#F0F6FC] outline-none"
                >
                  <option value="normal">{isId ? 'Biasa' : 'Normal'}</option>
                  <option value="important">{isId ? 'Penting' : 'Important'}</option>
                  <option value="urgent">{isId ? 'Mendesak' : 'Urgent'}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">
                {isId ? 'Nomor Telepon (Opsional, format +62...)' : 'Phone Number (Optional, E.164 e.g. +62...)'}
              </label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+6281234567890"
                className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm font-mono text-[#F0F6FC] outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 holo-btn-primary text-sm rounded-xl cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{creating ? (isId ? 'Menyimpan...' : 'Scheduling...') : isId ? 'Buat Pengingat Panggilan' : 'Schedule Call Reminder'}</span>
          </button>
        </form>

        <div className="lg:col-span-7 holo-panel rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-[#38BDF8]/15 flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#F0F6FC]">
              {isId ? 'Daftar & Riwayat Panggilan AI' : 'Scheduled & Past AI Calls'}
            </h3>
            <span className="text-xs font-mono text-[#7DD3FC] tabular-nums">{callReminders.length}</span>
          </div>

          <div className="divide-y divide-[#38BDF8]/10">
            {callReminders.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Phone className="w-7 h-7 text-[#38BDF8]/60 mx-auto" />
                <p className="text-sm text-[#94A3B8]">
                  {isId ? 'Belum ada panggilan pengingat terjadwal.' : 'No AI call reminders scheduled yet.'}
                </p>
              </div>
            ) : (
              callReminders.map((c) => (
                <div key={c.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                        <span className="font-mono text-[#38BDF8]">
                          {new Date(c.scheduledAt).toLocaleString()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{c.recurrence}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            c.status === 'completed'
                              ? 'text-[#5EEAD4]'
                              : c.status === 'snoozed'
                                ? 'text-[#7DD3FC]'
                                : 'text-[#F0F6FC]'
                          }
                        >
                          {c.status}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-[#F0F6FC]">{c.title}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {c.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => void startSmartCall(c)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 holo-btn-primary text-xs rounded-xl cursor-pointer"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          <span>{isId ? 'Panggil Sekarang' : 'Call Now'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeleteCallReminder(c.id)}
                        className="p-1.5 text-[#64748B] hover:text-[#F87171] cursor-pointer"
                        aria-label="Delete call reminder"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {c.transcript && (
                    <div className="p-3 holo-subsurface rounded-xl text-xs text-[#94A3B8] whitespace-pre-wrap">
                      <div className="flex items-center gap-1.5 text-[#38BDF8] mb-1">
                        <Clock className="w-3 h-3" />
                        <span>{isId ? 'Transkrip Panggilan' : 'Call Transcript'}</span>
                      </div>
                      {c.transcript}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
