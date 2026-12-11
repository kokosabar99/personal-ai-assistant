import React, { useMemo, useState } from 'react';
import { FileBarChart2, Loader2, Sparkles } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  AiCallReminder,
  InboxMessage,
  ScheduleEvent,
  TaskItem,
  UserProfile,
} from '../types/assistant.ts';

interface DailyReportsViewProps {
  profile: UserProfile;
  messages: InboxMessage[];
  events: ScheduleEvent[];
  tasks: TaskItem[];
  callReminders: AiCallReminder[];
}

export const DailyReportsView: React.FC<DailyReportsViewProps> = ({
  profile,
  messages,
  events,
  tasks,
  callReminders,
}) => {
  const isId = profile.language === 'id';
  const [generating, setGenerating] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);

  const reportData = useMemo(() => {
    const importantMsgs = messages.filter(
      (m) => m.priority === 'important' || m.priority === 'urgent' || m.priority === 'action_required'
    );
    const unreadMsgs = messages.filter((m) => m.isUnread);
    const contacts = Array.from(new Set(messages.map((m) => m.senderName))).slice(0, 12);
    const importantEmails = messages.filter(
      (m) => (m.platform === 'gmail' || m.platform === 'outlook') && m.priority !== 'normal'
    );
    const completedTasks = tasks.filter((t) => t.status === 'completed');
    const pendingTasks = tasks.filter((t) => t.status !== 'completed');
    const upcomingCalls = callReminders.filter((c) => c.status === 'scheduled' || c.status === 'snoozed');

    return {
      totalMessages: messages.length,
      importantCount: importantMsgs.length,
      unreadCount: unreadMsgs.length,
      contacts,
      importantEmails,
      todayEvents: events.slice(0, 10),
      completedTasks,
      pendingTasks,
      upcomingCalls,
    };
  }, [messages, events, tasks, callReminders]);

  const handleGenerateAiReport = async () => {
    setGenerating(true);
    setErrorText(null);
    try {
      const resp = await authFetch('/api/ai/daily-report', {
        method: 'POST',
        body: JSON.stringify({
          userName: profile.displayName,
          language: profile.language,
          stats: {
            totalMessages: reportData.totalMessages,
            importantMessages: reportData.importantCount,
            unreadMessages: reportData.unreadCount,
            contactsReachedOut: reportData.contacts,
            importantEmails: reportData.importantEmails.map((e) => ({
              from: e.senderName,
              subject: e.subject,
            })),
            agendaEvents: reportData.todayEvents.map((e) => ({
              title: e.title,
              startTime: e.startTime,
            })),
            completedTasksCount: reportData.completedTasks.length,
            pendingTasks: reportData.pendingTasks.map((t) => t.title),
            upcomingCallReminders: reportData.upcomingCalls.map((c) => ({
              title: c.title,
              scheduledAt: c.scheduledAt,
            })),
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to generate daily report');
      setSummary(data.executiveSummary);
      setRecommendations(data.recommendations || []);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to generate report');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="holo-panel rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#38BDF8] font-semibold">
            <FileBarChart2 className="w-4 h-4" />
            <span>DAILY REPORT</span>
          </div>
          <h2 className="text-xl font-semibold holo-text-prism mt-1">
            {isId ? 'Laporan Aktivitas & Komunikasi Harian' : 'Daily Activity & Executive Report'}
          </h2>
          <p className="text-xs text-[#94A3B8]">
            {new Date().toLocaleDateString(isId ? 'id-ID' : 'en-US', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleGenerateAiReport()}
          disabled={generating}
          className="inline-flex items-center gap-2 px-4 py-2.5 holo-btn-primary text-sm rounded-xl disabled:opacity-60 cursor-pointer shrink-0"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{isId ? 'Buat Ringkasan & Rekomendasi AI' : 'Generate AI Summary & Advice'}</span>
        </button>
      </div>

      {errorText && (
        <div className="p-3.5 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
          {errorText}
        </div>
      )}

      {summary && (
        <div className="holo-panel-bright rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#7DD3FC]">
            {isId ? 'Kesimpulan & Rekomendasi Asisten AI' : 'AI Executive Summary & Recommendations'}
          </h3>
          <p className="text-sm text-[#E2E8F0] leading-relaxed">{summary}</p>
          {recommendations.length > 0 && (
            <ul className="space-y-2 pt-2 border-t border-[#38BDF8]/15">
              {recommendations.map((rec, idx) => (
                <li key={idx} className="text-sm text-[#94A3B8] flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#38BDF8] mt-0.5">0{idx + 1}.</span>
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="holo-panel rounded-2xl p-5 space-y-1">
          <p className="text-xs text-[#94A3B8]">{isId ? 'Total Pesan Masuk' : 'Incoming Messages'}</p>
          <p className="text-2xl font-semibold tabular-nums text-[#F0F6FC]">{reportData.totalMessages}</p>
          <p className="text-xs text-[#64748B]">{reportData.unreadCount} {isId ? 'belum dibaca' : 'unread'}</p>
        </div>
        <div className="holo-panel rounded-2xl p-5 space-y-1">
          <p className="text-xs text-[#94A3B8]">{isId ? 'Pesan Penting' : 'Important Messages'}</p>
          <p className="text-2xl font-semibold tabular-nums text-[#38BDF8]">{reportData.importantCount}</p>
          <p className="text-xs text-[#64748B]">{reportData.importantEmails.length} {isId ? 'email penting' : 'priority emails'}</p>
        </div>
        <div className="holo-panel rounded-2xl p-5 space-y-1">
          <p className="text-xs text-[#94A3B8]">{isId ? 'Tugas Selesai / Belum' : 'Tasks Done / Pending'}</p>
          <p className="text-2xl font-semibold tabular-nums text-[#F0F6FC]">
            {reportData.completedTasks.length} / {reportData.pendingTasks.length}
          </p>
          <p className="text-xs text-[#64748B]">{isId ? 'dari total tugas' : 'total tracked'}</p>
        </div>
        <div className="holo-panel rounded-2xl p-5 space-y-1">
          <p className="text-xs text-[#94A3B8]">{isId ? 'Pengingat Mendatang' : 'Upcoming Reminders'}</p>
          <p className="text-2xl font-semibold tabular-nums text-[#F0F6FC]">{reportData.upcomingCalls.length}</p>
          <p className="text-xs text-[#64748B]">{reportData.todayEvents.length} {isId ? 'agenda' : 'events'}</p>
        </div>
      </div>

      {/* Detailed Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="holo-panel rounded-2xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-[#F0F6FC]">
            {isId ? 'Kontak yang Menghubungi & Email Penting' : 'Contacts & Important Emails'}
          </h3>
          {reportData.contacts.length === 0 ? (
            <p className="text-xs text-[#64748B]">{isId ? 'Belum ada data kontak masuk.' : 'No incoming contacts recorded yet.'}</p>
          ) : (
            <div className="space-y-2 text-xs text-[#E2E8F0]">
              <p className="text-[#94A3B8]">
                {isId ? 'Pengirim:' : 'Senders:'} {reportData.contacts.join(', ')}
              </p>
              {reportData.importantEmails.map((em) => (
                <div key={em.id} className="p-3 holo-subsurface rounded-xl">
                  <p className="font-medium text-[#F0F6FC]">{em.subject || '(No Subject)'}</p>
                  <p className="text-[#94A3B8]">{em.senderName}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="holo-panel rounded-2xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-[#F0F6FC]">
            {isId ? 'Agenda & Tugas Tertunda' : 'Agenda & Outstanding Tasks'}
          </h3>
          <div className="space-y-2 text-xs">
            {reportData.todayEvents.slice(0, 4).map((ev) => (
              <div key={ev.id} className="p-3 holo-subsurface rounded-xl flex justify-between gap-2">
                <span className="text-[#F0F6FC] font-medium truncate">{ev.title}</span>
                <span className="font-mono text-[#38BDF8] shrink-0">
                  {new Date(ev.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
            {reportData.pendingTasks.slice(0, 4).map((t) => (
              <div key={t.id} className="p-3 holo-subsurface rounded-xl flex justify-between gap-2">
                <span className="text-[#E2E8F0] truncate">{t.title}</span>
                <span className="text-[#7DD3FC] shrink-0">{t.priority}</span>
              </div>
            ))}
            {reportData.todayEvents.length === 0 && reportData.pendingTasks.length === 0 && (
              <p className="text-[#64748B]">{isId ? 'Tidak ada agenda atau tugas tertunda.' : 'No agenda or pending tasks.'}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
