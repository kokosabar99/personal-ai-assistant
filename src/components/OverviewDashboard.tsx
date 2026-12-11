import React from 'react';
import {
  ArrowUpRight,
  Calendar,
  CheckSquare,
  Inbox,
  Mic,
  PhoneCall,
  RefreshCw,
} from 'lucide-react';
import type {
  AiCallReminder,
  InboxMessage,
  NavSection,
  PlatformIntegration,
  ScheduleEvent,
  SmartNotification,
  TaskItem,
  UserProfile,
} from '../types/assistant.ts';
import { PLATFORM_META, PlatformIcon } from './PlatformLogos.tsx';
import { HoloOrb } from './HoloOrb.tsx';

interface OverviewDashboardProps {
  profile: UserProfile;
  messages: InboxMessage[];
  notifications: SmartNotification[];
  callReminders: AiCallReminder[];
  events: ScheduleEvent[];
  tasks: TaskItem[];
  integrations: PlatformIntegration[];
  hasGoogleToken: boolean;
  isSyncingWorkspace: boolean;
  onSyncWorkspace: () => void;
  onNavigate: (section: NavSection) => void;
  onLaunchQuickPrompt: (prompt: string) => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  profile,
  messages,
  notifications,
  callReminders,
  events,
  tasks,
  integrations,
  hasGoogleToken,
  isSyncingWorkspace,
  onSyncWorkspace,
  onNavigate,
  onLaunchQuickPrompt,
}) => {
  const isId = profile.language === 'id';
  const callName = profile.preferredCallName?.trim() || profile.displayName;
  const assistantName = profile.assistantName?.trim() || 'PERSONAL AI ASSISTANT';
  const unreadCount = messages.filter((m) => m.isUnread).length;
  const urgentCount = messages.filter((m) => m.priority === 'urgent' || m.priority === 'action_required').length;
  const pendingTasks = tasks.filter((t) => t.status !== 'completed');
  const activeCalls = callReminders.filter((c) => c.status === 'scheduled' || c.status === 'snoozed');
  const connectedCount = integrations.filter((i) => i.status === 'connected' || i.status === 'configured').length;

  const quickPrompts = isId
    ? [
        'Tolong rangkum semua pesan penting hari ini.',
        'Apa agenda saya besok?',
        'Apakah ada email penting yang belum dibalas?',
        'Besok jam 09.00 ingatkan saya untuk meeting dengan tim.',
      ]
    : [
        'Summarize all important messages today.',
        'What is on my schedule tomorrow?',
        'Are there any urgent emails waiting for a reply?',
        'Remind me tomorrow at 09:00 AM for team standup.',
      ];

  return (
    <div className="space-y-6">
      {/* Full-Width Holographic Command Stage */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 relative rounded-2xl overflow-hidden holo-panel-bright flex flex-col justify-between">
          <img
            src="/src/assets/images/holo_command_backdrop_1796944632656.jpg"
            alt="Holographic Executive Desk"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#040814]/92 via-[#060D20]/82 to-[#040814]/75 pointer-events-none"
            aria-hidden="true"
          />

          <div className="relative z-10 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="space-y-4 flex-1 min-w-0">
              <div className="flex items-center gap-3 text-xs text-[#94A3B8] flex-wrap">
                <span className="text-[#38BDF8] font-medium">
                  {isId ? 'Pusat Kendali Eksekutif Holografik' : 'Holographic Executive Command'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{connectedCount}/{integrations.length} {isId ? 'saluran aktif' : 'channels active'}</span>
                <span aria-hidden="true">·</span>
                <span>{notifications.filter((n) => !n.isRead).length} {isId ? 'notifikasi baru' : 'unread alerts'}</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-semibold text-[#F0F6FC] leading-snug">
                {isId
                  ? `Semua ringkasan komunikasi, agenda, dan tugas Anda siap ditindaklanjuti, ${callName}.`
                  : `Your communications, schedule, and priorities are organized and ready, ${callName}.`}
              </h2>

              <p className="text-sm text-[#94A3B8] max-w-2xl leading-relaxed">
                {isId
                  ? `Bicara langsung tanpa tekan tombol berulang kali bersama ${assistantName}, atau kelola email, jadwal kalender, dan panggilan pengingat Anda.`
                  : `Speak hands-free with ${assistantName}, or manage emails, calendar meetings, and voice call reminders.`}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('voice')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 holo-btn-primary text-sm rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  <span>{isId ? 'Bicara Langsung (Voice AI)' : 'Voice AI Live'}</span>
                </button>

                <button
                  type="button"
                  onClick={onSyncWorkspace}
                  disabled={isSyncingWorkspace}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0B1224]/85 border border-[#38BDF8]/25 text-[#F0F6FC] text-sm font-medium rounded-lg hover:border-[#38BDF8]/60 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 text-[#38BDF8] ${isSyncingWorkspace ? 'animate-spin' : ''}`} />
                  <span>
                    {hasGoogleToken
                      ? isId
                        ? 'Sinkronkan Gmail & Kalender'
                        : 'Sync Gmail & Calendar'
                      : isId
                        ? 'Hubungkan Gmail & Kalender'
                        : 'Connect Gmail & Calendar'}
                  </span>
                </button>
              </div>
            </div>

            {/* Interactive Holographic Core Projection */}
            <div className="flex flex-col items-center justify-center gap-3 shrink-0 self-center">
              <button
                type="button"
                onClick={() => onNavigate('voice')}
                className="group focus:outline-none cursor-pointer"
                title={isId ? 'Klik untuk membuka Voice AI Live' : 'Click to open Voice AI Live'}
              >
                <HoloOrb size="lg" state={profile.assistantOnline ? 'idle' : 'offline'} />
              </button>
              <span className="text-xs text-[#7DD3FC]">
                {profile.assistantOnline
                  ? isId ? `${assistantName} Siaga · Klik untuk bicara` : `${assistantName} Ready · Tap to speak`
                  : isId ? `${assistantName} Offline` : `${assistantName} Offline`}
              </span>
            </div>
          </div>
        </div>

        {/* Quick AI Prompts Panel */}
        <div className="xl:col-span-4 holo-panel rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#F0F6FC]">
              {isId ? 'Perintah Cepat Asisten' : 'Quick Assistant Prompts'}
            </h3>
            <p className="text-xs text-[#94A3B8]">
              {isId ? 'Klik untuk langsung menjalankan perintah ke sekretaris AI' : 'Click to run directly in AI Assistant'}
            </p>
          </div>

          <div className="space-y-2.5">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onLaunchQuickPrompt(prompt)}
                className="w-full text-left px-3.5 py-2.5 rounded-lg holo-subsurface hover:border-[#38BDF8]/55 text-xs text-[#E2E8F0] flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="truncate">{prompt}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4-Column Holographic KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('inbox')}
          className="text-left holo-panel hover:border-[#38BDF8]/45 rounded-xl p-5 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>{isId ? 'Pesan Belum Dibaca' : 'Unread Inbox'}</span>
            <Inbox className="w-4 h-4 text-[#38BDF8]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums text-[#F0F6FC]">{unreadCount}</div>
          <p className="text-xs text-[#94A3B8]">
            {urgentCount} {isId ? 'mendesak / perlu tindakan' : 'urgent / action required'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('calendar')}
          className="text-left holo-panel hover:border-[#38BDF8]/45 rounded-xl p-5 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>{isId ? 'Agenda & Meeting' : 'Scheduled Events'}</span>
            <Calendar className="w-4 h-4 text-[#38BDF8]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums text-[#F0F6FC]">{events.length}</div>
          <p className="text-xs text-[#94A3B8] truncate">
            {events[0] ? events[0].title : isId ? 'Belum ada jadwal tercatat' : 'No upcoming events'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="text-left holo-panel hover:border-[#38BDF8]/45 rounded-xl p-5 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>{isId ? 'Tugas Aktif' : 'Pending Tasks'}</span>
            <CheckSquare className="w-4 h-4 text-[#2DD4BF]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums text-[#F0F6FC]">{pendingTasks.length}</div>
          <p className="text-xs text-[#94A3B8]">
            {tasks.filter((t) => t.status === 'completed').length} {isId ? 'selesai' : 'completed'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('calls')}
          className="text-left holo-panel hover:border-[#38BDF8]/45 rounded-xl p-5 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>{isId ? 'Panggilan AI Terjadwal' : 'Smart AI Calls'}</span>
            <PhoneCall className="w-4 h-4 text-[#818CF8]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums text-[#F0F6FC]">{activeCalls.length}</div>
          <p className="text-xs text-[#94A3B8]">
            {profile.quietHoursEnabled
              ? `${isId ? 'Jam Tenang' : 'Quiet'}: ${profile.quietHoursStart}–${profile.quietHoursEnd}`
              : isId
                ? 'Jam tenang nonaktif'
                : 'Quiet hours disabled'}
          </p>
        </button>
      </div>

      {/* Bottom 2-column Live Feed: Priority Inbox + Channel Status */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 holo-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#F0F6FC]">
              {isId ? 'Pesan Masuk Terbaru' : 'Recent Unified Inbox'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('inbox')}
              className="text-xs text-[#38BDF8] hover:underline cursor-pointer"
            >
              {isId ? 'Lihat semua' : 'View all'}
            </button>
          </div>

          {messages.length === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-[#38BDF8]/20 rounded-xl">
              <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
                {isId
                  ? 'Belum ada pesan tersinkron. Hubungkan Gmail atau kirim webhook uji di Social Media Connection.'
                  : 'No messages synced yet. Connect Gmail or configure an official platform webhook in Social Media Connection.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('connections')}
                className="px-4 py-2 holo-subsurface rounded-lg text-xs font-medium text-[#F0F6FC] hover:border-[#38BDF8]/55 cursor-pointer"
              >
                {isId ? 'Kelola Koneksi Media Sosial' : 'Manage Social Connections'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#38BDF8]/10">
              {messages.slice(0, 5).map((m) => (
                <div key={m.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 shrink-0">
                      <PlatformIcon platform={m.platform} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                        <span className="font-medium text-[#F0F6FC] truncate">{m.senderName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{PLATFORM_META[m.platform]?.name || m.platform}</span>
                        {m.isVip && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#38BDF8] font-medium">VIP</span>
                          </>
                        )}
                      </div>
                      <p className="text-sm text-[#E2E8F0] truncate">{m.subject || m.body}</p>
                      {m.aiSummary && (
                        <p className="text-xs text-[#94A3B8] line-clamp-1">{m.aiSummary}</p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                      m.priority === 'urgent' || m.priority === 'action_required'
                        ? 'text-[#F87171]'
                        : m.priority === 'important'
                          ? 'text-[#38BDF8]'
                          : 'text-[#94A3B8]'
                    }`}
                  >
                    {m.priority.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-5 holo-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#F0F6FC]">
              {isId ? 'Status Saluran Komunikasi' : 'Channel Connection Status'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('connections')}
              className="text-xs text-[#38BDF8] hover:underline cursor-pointer"
            >
              {isId ? `Kelola (${integrations.length})` : `Manage (${integrations.length})`}
            </button>
          </div>

          <div className="divide-y divide-[#38BDF8]/10">
            {[...integrations]
              .sort((a, b) => {
                const rank = (s: PlatformIntegration['status']) =>
                  s === 'connected' ? 0 : s === 'configured' ? 1 : 2;
                return rank(a.status) - rank(b.status);
              })
              .slice(0, 6)
              .map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <PlatformIcon platform={item.platform} className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm text-[#F0F6FC] truncate">
                      {PLATFORM_META[item.platform]?.name || item.platform}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">
                      {item.accountLabel || PLATFORM_META[item.platform]?.category}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                    item.status === 'connected'
                      ? 'text-[#5EEAD4]'
                      : item.status === 'configured'
                        ? 'text-[#38BDF8]'
                        : 'text-[#64748B]'
                  }`}
                >
                  {item.status === 'connected'
                    ? 'Connected'
                    : item.status === 'configured'
                      ? 'Configured'
                      : 'Disconnected'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
