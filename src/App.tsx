import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { websocketUrl } from './lib/mobileNetwork.ts';
import { initializePushNotifications } from './lib/pushNotifications.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AudioLines,
  Bell,
  Brain,
  Calendar,
  CheckSquare,
  FileBarChart2,
  Inbox,
  LayoutDashboard,
  Link2,
  Loader2,
  Menu,
  MessageSquareText,
  PhoneCall,
  Settings,
  X,
  Zap,
} from 'lucide-react';
import {
  authFetch,
  getGoogleAccessToken,
  signInWithGoogleWorkspace,
  signOutAccount,
  subscribeAuth,
} from './lib/firebase.ts';
import {
  addAutomationRule,
  addCallReminder,
  addChatMessage,
  addInboxMessage,
  addNotification,
  addScheduleEvent,
  addSmartMemory,
  addTaskItem,
  clearChatHistory,
  deleteAllUserWorkspaceData,
  deleteSubcollectionDoc,
  ensureUserInitialized,
  fetchCollectionList,
  getPrivateInfo,
  markNotificationRead,
  mergeAllPlatformIntegrations,
  recordAuditLog,
  saveIntegration,
  updateAutomationRule,
  updateCallReminderStatus,
  updateInboxMessageFields,
  updatePrivateInfo,
  updateSmartMemory,
  updateTaskStatus,
  updateUserProfile,
} from './lib/firestoreStore.ts';
import type {
  AiCallReminder,
  AuditLog,
  AutomationRule,
  ChatMessage,
  InboxMessage,
  NavSection,
  PlatformId,
  PlatformIntegration,
  ScheduleEvent,
  ServerIntegrationStatus,
  SmartMemory,
  SmartNotification,
  TaskItem,
  UserPrivateInfo,
  UserProfile,
} from './types/assistant.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { OverviewDashboard } from './components/OverviewDashboard.tsx';
import { AiAssistantCenter } from './components/AiAssistantCenter.tsx';
import { UnifiedInbox } from './components/UnifiedInbox.tsx';
import { SocialConnections } from './components/SocialConnections.tsx';
import { SmartNotifications } from './components/SmartNotifications.tsx';
import { AiCallReminderView } from './components/AiCallReminder.tsx';
import { CalendarSchedule } from './components/CalendarSchedule.tsx';
import { TaskManagement } from './components/TaskManagement.tsx';
import { AutomationCenter } from './components/AutomationCenter.tsx';
import { AiMemoryView } from './components/AiMemoryView.tsx';
import { DailyReportsView } from './components/DailyReportsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { HoloOrb } from './components/HoloOrb.tsx';
import { VoiceAiView } from './components/VoiceAiView.tsx';

function getTimeGreeting(lang: 'id' | 'en'): string {
  const hour = new Date().getHours();
  if (lang === 'id') {
    if (hour < 11) return 'Selamat Pagi';
    if (hour < 15) return 'Selamat Siang';
    if (hour < 18) return 'Selamat Sore';
    return 'Selamat Malam';
  }
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function isWithinQuietHours(profile: UserProfile): boolean {
  if (!profile.quietHoursEnabled) return false;
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const start = profile.quietHoursStart;
  const end = profile.quietHoursEnd;
  if (start <= end) {
    return hhmm >= start && hhmm <= end;
  }
  return hhmm >= start || hhmm <= end;
}

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [initialAiPrompt, setInitialAiPrompt] = useState<string | null>(null);
  const [isSyncingWorkspace, setIsSyncingWorkspace] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [integrations, setIntegrations] = useState<PlatformIntegration[]>([]);
  const [inboxMessages, setInboxMessages] = useState<InboxMessage[]>([]);
  const [notifications, setNotifications] = useState<SmartNotification[]>([]);
  const [callReminders, setCallReminders] = useState<AiCallReminder[]>([]);
  const [activeCall, setActiveCall] = useState<AiCallReminder | null>(null);
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [automations, setAutomations] = useState<AutomationRule[]>([]);
  const [memories, setMemories] = useState<SmartMemory[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [serverStatus, setServerStatus] = useState<ServerIntegrationStatus | null>(null);

  useEffect(() => {
    if (!firebaseUser || !Capacitor.isNativePlatform()) return;

    void initializePushNotifications((payload) => {
      const title = payload.title?.trim();
      const body = payload.body?.trim();
      setBannerMessage(title && body ? `${title} — ${body}` : title || body || (profile?.language === 'id' ? 'Notifikasi masuk baru.' : 'New push notification received.'));
    }).catch((err) => {
      console.error('Push init failed', err);
      setBannerMessage((profile?.language === 'id' ? 'Push notification belum aktif: ' : 'Push notifications are not active yet: ') + (err instanceof Error ? err.message : 'Unknown error'));
    });
  }, [firebaseUser, profile?.language]);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    const listener = NativeApp.addListener('backButton', () => {
      if (mobileMenuOpen) setMobileMenuOpen(false);
      else if (notifDropdownOpen) setNotifDropdownOpen(false);
      else if (activeSection !== 'overview') setActiveSection('overview');
      else void NativeApp.minimizeApp();
    });
    return () => { void listener.then(handle => handle.remove()); };
  }, [activeSection, mobileMenuOpen, notifDropdownOpen]);

  const loadWorkspaceData = useCallback(async (user: User) => {
    const tokenPresent = Boolean(getGoogleAccessToken());
    setHasGoogleToken(tokenPresent);

    const prof = await ensureUserInitialized(user, tokenPresent);
    setProfile(prof);

    const [
      priv,
      convList,
      intList,
      inbList,
      ntfList,
      callList,
      evtList,
      tskList,
      autoList,
      memList,
      logList,
    ] = await Promise.all([
      getPrivateInfo(user.uid),
      fetchCollectionList<ChatMessage>(user.uid, 'conversations', 'createdAt', 50),
      fetchCollectionList<PlatformIntegration>(user.uid, 'integrations', 'updatedAt', 30),
      fetchCollectionList<InboxMessage>(user.uid, 'inboxMessages', 'createdAt', 50),
      fetchCollectionList<SmartNotification>(user.uid, 'notifications', 'createdAt', 50),
      fetchCollectionList<AiCallReminder>(user.uid, 'callReminders', 'createdAt', 30),
      fetchCollectionList<ScheduleEvent>(user.uid, 'events', 'createdAt', 40),
      fetchCollectionList<TaskItem>(user.uid, 'tasks', 'createdAt', 50),
      fetchCollectionList<AutomationRule>(user.uid, 'automations', 'createdAt', 25),
      fetchCollectionList<SmartMemory>(user.uid, 'memories', 'createdAt', 50),
      fetchCollectionList<AuditLog>(user.uid, 'auditLogs', 'createdAt', 30),
    ]);

    setPrivateInfo(priv);
    setChatMessages(convList);
    setIntegrations(mergeAllPlatformIntegrations(user.uid, intList));
    setInboxMessages(inbList);
    setNotifications(ntfList);
    setCallReminders(callList);
    setEvents(evtList);
    setTasks(tskList);
    setAutomations(autoList);
    setMemories(memList);
    setAuditLogs(logList);

    try {
      const statusResp = await authFetch('/api/integrations/status');
      if (statusResp.ok) {
        setServerStatus((await statusResp.json()) as ServerIntegrationStatus);
      }
    } catch {
      // Server status optional if offline
    }
  }, []);

  const signingInViaPopupRef = useRef(false);

  useEffect(() => {
    const unsub = subscribeAuth((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        if (signingInViaPopupRef.current) {
          return;
        }
        void loadWorkspaceData(user).catch((err) => {
          setAuthError(err instanceof Error ? err.message : 'Failed to load workspace');
        });
      } else {
        setProfile(null);
      }
    });
    return unsub;
  }, [loadWorkspaceData]);

  // WebSocket real-time inbound message & notification listener
  useEffect(() => {
    if (!firebaseUser) return;
    let ws: WebSocket | null = null;
    let closedByCleanup = false;

    const connectWs = async () => {
      try {
        const token = await firebaseUser.getIdToken();
        ws = new WebSocket(websocketUrl('/ws'));
        ws.onopen = () => {
          ws?.send(JSON.stringify({ type: 'auth', token }));
        };
        ws.onmessage = async (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload.type === 'inbound_message' && payload.message && profile) {
              const m = payload.message;
              const isVip = profile.vipContacts.some((v) =>
                m.senderName.toLowerCase().includes(v.toLowerCase())
              );
              const urgentWord = /\b(urgent|asap|segera|penting|deadline)\b/i.test(
                `${m.subject} ${m.body}`
              );
              const priority = isVip ? 'urgent' : urgentWord ? 'important' : 'normal';

              await addInboxMessage(firebaseUser.uid, {
                platform: m.platform || 'custom_api',
                senderName: m.senderName,
                senderHandle: m.senderHandle || '',
                subject: m.subject || 'Inbound Message',
                body: m.body,
                priority,
                isUnread: true,
                needsReply: true,
                isVip,
                receivedAt: m.receivedAt || new Date().toISOString(),
              });

              await addNotification(firebaseUser.uid, {
                title: `${isVip ? 'VIP: ' : ''}${m.senderName}`,
                summary: m.subject || m.body.slice(0, 120),
                priority,
                sourcePlatform: m.platform || 'custom_api',
                isRead: false,
              });

              const [inb, ntf] = await Promise.all([
                fetchCollectionList<InboxMessage>(firebaseUser.uid, 'inboxMessages', 'createdAt', 50),
                fetchCollectionList<SmartNotification>(firebaseUser.uid, 'notifications', 'createdAt', 50),
              ]);
              setInboxMessages(inb);
              setNotifications(ntf);
            }
          } catch {
            // Ignore malformed socket frames
          }
        };
      } catch {
        // Non-fatal
      }
    };

    void connectWs();
    return () => {
      closedByCleanup = true;
      if (ws && !closedByCleanup) ws.close();
      ws?.close();
    };
  }, [firebaseUser, profile]);

  // Background check for due AI Call Reminders (respects Quiet Hours unless urgent)
  useEffect(() => {
    if (!firebaseUser || !profile || !profile.assistantOnline) return;
    const timer = setInterval(() => {
      if (activeCall) return;
      const nowMs = Date.now();
      const due = callReminders.find((c) => {
        if (c.status !== 'scheduled' && c.status !== 'snoozed') return false;
        const t = new Date(c.scheduledAt).getTime();
        if (Number.isNaN(t)) return false;
        if (t <= nowMs && nowMs - t < 5 * 60 * 1000) {
          if (isWithinQuietHours(profile) && c.priority !== 'urgent') return false;
          return true;
        }
        return false;
      });
      if (due) {
        setActiveCall(due);
        setActiveSection('calls');
      }
    }, 20000);
    return () => clearInterval(timer);
  }, [firebaseUser, profile, callReminders, activeCall]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    signingInViaPopupRef.current = true;
    try {
      const { user } = await signInWithGoogleWorkspace();
      await loadWorkspaceData(user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      signingInViaPopupRef.current = false;
    }
  };

  const handleSyncGmail = async () => {
    if (!firebaseUser) return;
    if (!getGoogleAccessToken()) {
      await handleGoogleSignIn();
    }
    const resp = await authFetch('/api/workspace/gmail/sync', { method: 'POST' });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || 'Gmail sync failed');

    for (const m of data.messages || []) {
      const isVip = (profile?.vipContacts || []).some(
        (v) =>
          m.senderName.toLowerCase().includes(v.toLowerCase()) ||
          m.senderHandle.toLowerCase().includes(v.toLowerCase())
      );
      const urgent = /\b(urgent|asap|segera|invoice|deadline)\b/i.test(`${m.subject} ${m.body}`);
      const priority = isVip ? 'urgent' : urgent ? 'important' : 'normal';
      await addInboxMessage(firebaseUser.uid, {
        ...m,
        priority,
        needsReply: m.isUnread,
        isVip,
      });
    }

    await recordAuditLog(firebaseUser.uid, 'GMAIL_SYNCED', 'Gmail API', `Synced ${(data.messages || []).length} inbox messages`);
    setInboxMessages(await fetchCollectionList<InboxMessage>(firebaseUser.uid, 'inboxMessages', 'createdAt', 50));
    setAuditLogs(await fetchCollectionList<AuditLog>(firebaseUser.uid, 'auditLogs', 'createdAt', 30));
  };

  const handleSyncGoogleCalendar = async () => {
    if (!firebaseUser) return;
    if (!getGoogleAccessToken()) {
      await handleGoogleSignIn();
    }
    const resp = await authFetch('/api/workspace/calendar/sync', { method: 'POST' });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || 'Calendar sync failed');

    for (const evt of data.events || []) {
      await addScheduleEvent(firebaseUser.uid, {
        ...evt,
        reminderMinutes: 30,
        source: 'google_calendar',
      });
    }
    await recordAuditLog(firebaseUser.uid, 'CALENDAR_SYNCED', 'Google Calendar', `Synced ${(data.events || []).length} events`);
    setEvents(await fetchCollectionList<ScheduleEvent>(firebaseUser.uid, 'events', 'createdAt', 40));
  };

  const handleSyncWorkspace = async () => {
    setIsSyncingWorkspace(true);
    setBannerMessage(null);
    try {
      if (!getGoogleAccessToken()) {
        await handleGoogleSignIn();
      }
      await Promise.all([handleSyncGmail(), handleSyncGoogleCalendar()]);
      setBannerMessage('Gmail & Google Calendar synced.');
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Workspace sync encountered an issue.');
    } finally {
      setIsSyncingWorkspace(false);
    }
  };

  const handleSyncTelegram = async () => {
    if (!firebaseUser) return;
    const resp = await authFetch('/api/integrations/telegram/sync', { method: 'POST' });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || 'Telegram sync unavailable');

    for (const m of data.messages || []) {
      await addInboxMessage(firebaseUser.uid, {
        ...m,
        priority: 'normal',
        needsReply: true,
        isVip: false,
      });
    }
    setInboxMessages(await fetchCollectionList<InboxMessage>(firebaseUser.uid, 'inboxMessages', 'createdAt', 50));
  };

  const handleExecuteAssistantAction = async (
    tool: string,
    args: Record<string, unknown>
  ): Promise<string> => {
    if (!firebaseUser) return '';

    if (tool === 'create_schedule_event') {
      const title = String(args.title || 'Meeting');
      const startTime = String(args.startTime || new Date(Date.now() + 3600000).toISOString());
      const endTime = String(args.endTime || new Date(new Date(startTime).getTime() + 3600000).toISOString());
      await addScheduleEvent(firebaseUser.uid, {
        title,
        description: '',
        startTime,
        endTime,
        location: String(args.location || ''),
        attendees: Array.isArray(args.attendees) ? args.attendees.map(String) : [],
        reminderMinutes: Number(args.reminderMinutes) || 30,
        source: 'local',
        googleEventId: '',
      });
      await addNotification(firebaseUser.uid, {
        title: `Agenda Created: ${title}`,
        summary: `Scheduled for ${new Date(startTime).toLocaleString()}`,
        priority: 'important',
        sourcePlatform: 'calendar',
        isRead: false,
      });
      setEvents(await fetchCollectionList<ScheduleEvent>(firebaseUser.uid, 'events', 'createdAt', 40));
      setNotifications(await fetchCollectionList<SmartNotification>(firebaseUser.uid, 'notifications', 'createdAt', 50));
      return `Agenda saved: ${title}`;
    }

    if (tool === 'create_task') {
      const title = String(args.title || 'New Task');
      await addTaskItem(firebaseUser.uid, {
        title,
        notes: String(args.notes || ''),
        dueDate: String(args.dueDate || ''),
        priority: (args.priority as TaskItem['priority']) || 'medium',
        category: (args.category as TaskItem['category']) || 'task',
        status: 'pending',
      });
      setTasks(await fetchCollectionList<TaskItem>(firebaseUser.uid, 'tasks', 'createdAt', 50));
      return `Task saved: ${title}`;
    }

    if (tool === 'create_call_reminder') {
      const title = String(args.title || 'Reminder');
      const scheduledAt = String(args.scheduledAt || new Date(Date.now() + 3600000).toISOString());
      await addCallReminder(firebaseUser.uid, {
        title,
        scheduledAt,
        recurrence: (args.recurrence as AiCallReminder['recurrence']) || 'once',
        priority: (args.priority as AiCallReminder['priority']) || 'important',
        phoneNumber: privateInfo?.phoneNumber || '',
        status: 'scheduled',
        transcript: '',
        callSid: '',
      });
      setCallReminders(await fetchCollectionList<AiCallReminder>(firebaseUser.uid, 'callReminders', 'createdAt', 30));
      return `Smart AI Call scheduled: ${title}`;
    }

    if (tool === 'save_smart_memory') {
      const title = String(args.title || 'Preference');
      await addSmartMemory(firebaseUser.uid, {
        category: (args.category as SmartMemory['category']) || 'preference',
        title,
        content: String(args.content || ''),
        importance: (args.importance as SmartMemory['importance']) || 'normal',
      });
      setMemories(await fetchCollectionList<SmartMemory>(firebaseUser.uid, 'memories', 'createdAt', 50));
      return `Memory stored: ${title}`;
    }

    if (tool === 'draft_message_reply' && args.confirmed === true) {
      const msgId = String(args.messageId || '');
      const platform = String(args.platform || '');
      const recipient = String(args.recipientName || '');
      const replyText = String(args.replyText || '');

      if (platform === 'gmail' && getGoogleAccessToken() && recipient.includes('@')) {
        const resp = await authFetch('/api/workspace/gmail/send', {
          method: 'POST',
          body: JSON.stringify({
            to: recipient,
            subject: 'Re: Follow-up',
            body: replyText,
            confirmed: true,
          }),
        });
        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          throw new Error(err.error || 'Gmail send failed');
        }
      }

      if (msgId) {
        await updateInboxMessageFields(firebaseUser.uid, msgId, {
          needsReply: false,
          suggestedReply: replyText,
        });
        setInboxMessages(await fetchCollectionList<InboxMessage>(firebaseUser.uid, 'inboxMessages', 'createdAt', 50));
      }

      await recordAuditLog(firebaseUser.uid, 'REPLY_CONFIRMED', `${platform} -> ${recipient}`, replyText.slice(0, 120));
      setAuditLogs(await fetchCollectionList<AuditLog>(firebaseUser.uid, 'auditLogs', 'createdAt', 30));
      return `Reply confirmed for ${recipient}`;
    }

    return '';
  };

  if (!authReady) {
    return (
      <div className="min-h-screen holo-canvas holo-grid text-[#F0F6FC] flex flex-col items-center justify-center gap-4">
        <HoloOrb size="md" state="thinking" />
        <Loader2 className="w-5 h-5 animate-spin text-[#38BDF8]" />
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginScreen onSignIn={handleGoogleSignIn} errorMessage={authError} />;
  }

  if (!profile) {
    return (
      <div className="min-h-screen holo-canvas holo-grid text-[#F0F6FC] flex flex-col items-center justify-center gap-4">
        <HoloOrb size="md" state="thinking" />
        <div className="flex items-center gap-2.5 text-sm text-[#94A3B8]">
          <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
          <span>Synchronizing holographic workspace...</span>
        </div>
      </div>
    );
  }

  const isId = profile.language === 'id';
  const assistantName = profile.assistantName?.trim() || 'PERSONAL AI ASSISTANT';
  const callName = profile.preferredCallName?.trim() || profile.displayName;
  const unreadNotifs = notifications.filter((n) => !n.isRead);

  const navItems: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
    { id: 'voice', label: 'Voice AI Live', icon: AudioLines },
    { id: 'assistant', label: 'AI Chat Center', icon: MessageSquareText },
    { id: 'inbox', label: 'Unified Inbox', icon: Inbox, badge: inboxMessages.filter((m) => m.isUnread).length },
    { id: 'connections', label: 'Social Media Connection', icon: Link2 },
    { id: 'notifications', label: 'Smart Notifications', icon: Bell, badge: unreadNotifs.length },
    { id: 'calls', label: 'AI Call Reminder', icon: PhoneCall },
    { id: 'calendar', label: 'Calendar & Schedule', icon: Calendar },
    { id: 'tasks', label: 'Task Management', icon: CheckSquare },
    { id: 'automations', label: 'Automation Center', icon: Zap },
    { id: 'memory', label: 'AI Memory', icon: Brain },
    { id: 'reports', label: 'Daily Reports', icon: FileBarChart2 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const activeNavTitle = navItems.find((n) => n.id === activeSection)?.label || 'Overview Dashboard';

  return (
    <div className="mobile-app-shell w-full overflow-hidden holo-canvas relative text-[#F0F6FC] flex">
      {/* Subtle full-screen architectural grid overlay */}
      <div className="pointer-events-none absolute inset-0 holo-grid opacity-70" aria-hidden="true" />

      {/* Desktop Holographic Glass Sidebar */}
      <aside className="relative z-10 hidden lg:flex w-64 xl:w-72 shrink-0 flex-col border-r border-[#38BDF8]/15 bg-[#060B18]/80 backdrop-blur-2xl">
        <div className="px-5 py-4 border-b border-[#38BDF8]/15 flex items-center gap-3.5">
          <HoloOrb size="sm" state={profile.assistantOnline ? 'idle' : 'offline'} />
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide holo-text-prism truncate uppercase">
              {assistantName}
            </p>
            <p className="text-[11px] text-[#7DD3FC] truncate">
              {isId ? `Asisten ${callName}` : `${callName}'s AI`}
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[#38BDF8]/15 text-[#7DD3FC] border border-[#38BDF8]/40 shadow-[0_0_18px_-6px_rgba(56,189,248,0.45)]'
                    : 'text-[#94A3B8] hover:text-[#F0F6FC] hover:bg-[#0F172A]/70 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#38BDF8]' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="font-mono text-[11px] text-[#38BDF8] tabular-nums shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#38BDF8]/15 flex items-center justify-between gap-2 text-xs">
          <span className="text-[#94A3B8]">{isId ? 'Bahasa' : 'Language'}</span>
          <div className="flex items-center gap-1 p-0.5 bg-[#040711]/80 border border-[#38BDF8]/20 rounded-md">
            {(['id', 'en'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => {
                  void updateUserProfile(firebaseUser.uid, { language: lang }).then(() =>
                    setProfile((p) => (p ? { ...p, language: lang } : p))
                  );
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase cursor-pointer transition-colors ${
                  profile.language === lang ? 'bg-[#38BDF8] text-[#040711]' : 'text-[#94A3B8] hover:text-[#F0F6FC]'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="mobile-drawer fixed inset-0 z-50 lg:hidden bg-[#02050D]/80 backdrop-blur-sm flex">
          <div className="w-72 bg-[#060B18]/95 border-r border-[#38BDF8]/20 flex flex-col h-full backdrop-blur-xl">
            <div className="p-4 border-b border-[#38BDF8]/15 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <HoloOrb size="sm" state={profile.assistantOnline ? 'idle' : 'offline'} />
                <span className="text-sm font-semibold holo-text-prism truncate">{assistantName}</span>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="text-[#94A3B8]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium ${
                      active ? 'bg-[#38BDF8]/15 text-[#7DD3FC] border border-[#38BDF8]/35' : 'text-[#94A3B8]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="font-mono text-xs text-[#38BDF8]">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area — Full Width Command Viewport */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 h-full">
        {/* Header Dashboard */}
        <header className="mobile-header h-16 px-3 sm:px-6 lg:px-8 border-b border-[#38BDF8]/15 bg-[#060B18]/75 backdrop-blur-xl flex items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#38BDF8]/25 text-[#94A3B8]"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-[#7DD3FC] truncate">
                {getTimeGreeting(profile.language)}, {callName}
              </p>
              <h1 className="text-sm sm:text-base font-semibold text-[#F0F6FC] truncate">
                {activeNavTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !profile.assistantOnline;
                void updateUserProfile(firebaseUser.uid, { assistantOnline: next }).then(() =>
                  setProfile((p) => (p ? { ...p, assistantOnline: next } : p))
                );
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                profile.assistantOnline
                  ? 'bg-[#2DD4BF]/10 border-[#2DD4BF]/40 text-[#5EEAD4]'
                  : 'bg-[#0F172A]/80 border-[#334155] text-[#94A3B8]'
              }`}
            >
              AI: {profile.assistantOnline ? 'Online' : 'Offline'}
            </button>

            {/* Notifications Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifDropdownOpen((v) => !v)}
                className="p-2 rounded-lg bg-[#0B1224]/80 border border-[#38BDF8]/20 hover:border-[#38BDF8]/55 text-[#E2E8F0] relative cursor-pointer transition-colors"
                aria-label="Recent notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#38BDF8] text-[#040711] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifs.length > 9 ? '9+' : unreadNotifs.length}
                  </span>
                )}
              </button>

              {notifDropdownOpen && (
                <div className="fixed top-[calc(4rem+env(safe-area-inset-top))] right-2 w-[min(20rem,calc(100vw-1rem))] sm:absolute sm:top-auto sm:right-0 mt-2 holo-panel-bright rounded-xl p-4 z-40 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#F0F6FC]">
                      {isId ? 'Notifikasi Terbaru' : 'Latest Alerts'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifDropdownOpen(false);
                        setActiveSection('notifications');
                      }}
                      className="text-[#38BDF8] hover:underline cursor-pointer"
                    >
                      {isId ? 'Buka Semua' : 'Open Center'}
                    </button>
                  </div>
                  <div className="divide-y divide-[#38BDF8]/15 max-h-60 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-[#94A3B8] py-3">
                        {isId ? 'Belum ada notifikasi.' : 'No notifications yet.'}
                      </p>
                    ) : (
                      notifications.slice(0, 5).map((n) => (
                        <div key={n.id} className="py-2.5 space-y-0.5 text-xs">
                          <p className="font-medium text-[#F0F6FC] truncate">{n.title}</p>
                          <p className="text-[#94A3B8] line-clamp-2">{n.summary}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveSection('settings')}
              className="p-2 rounded-lg bg-[#0B1224]/80 border border-[#38BDF8]/20 hover:border-[#38BDF8]/55 text-[#E2E8F0] cursor-pointer transition-colors"
              aria-label="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>

            <img
              src={profile.photoURL || '/src/assets/images/executive_user_avatar_1796943235209.jpg'}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src =
                  '/src/assets/images/executive_user_avatar_1796943235209.jpg';
              }}
              className="hidden sm:block w-8 h-8 rounded-full object-cover border border-[#38BDF8]/60 shrink-0 shadow-[0_0_12px_rgba(56,189,248,0.35)]"
            />
          </div>
        </header>

        {/* Full-Width Main Viewport */}
        <main className="mobile-main flex-1 min-h-0 overflow-y-auto p-3 sm:p-6 lg:p-8 w-full space-y-6">
          {bannerMessage && (
            <div className="px-4 py-3 rounded-lg holo-panel-bright text-xs text-[#F0F6FC] flex items-center justify-between gap-3">
              <span>{bannerMessage}</span>
              <button type="button" onClick={() => setBannerMessage(null)} className="cursor-pointer text-[#94A3B8] hover:text-[#F0F6FC]">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeSection === 'overview' && (
            <OverviewDashboard
              profile={profile}
              messages={inboxMessages}
              notifications={notifications}
              callReminders={callReminders}
              events={events}
              tasks={tasks}
              integrations={integrations}
              hasGoogleToken={hasGoogleToken}
              isSyncingWorkspace={isSyncingWorkspace}
              onSyncWorkspace={() => void handleSyncWorkspace()}
              onNavigate={setActiveSection}
              onLaunchQuickPrompt={(prompt) => {
                setInitialAiPrompt(prompt);
                setActiveSection('assistant');
              }}
            />
          )}

          {activeSection === 'voice' && (
            <VoiceAiView
              profile={profile}
              inboxMessages={inboxMessages}
              events={events}
              tasks={tasks}
              callReminders={callReminders}
              memories={memories}
              integrations={integrations}
              onSaveChatTurn={async (role, content, actionSummary) => {
                await addChatMessage(firebaseUser.uid, {
                  role,
                  content,
                  language: profile.language,
                  actionSummary,
                });
                setChatMessages(
                  await fetchCollectionList<ChatMessage>(firebaseUser.uid, 'conversations', 'createdAt', 50)
                );
              }}
              onExecuteProposedAction={handleExecuteAssistantAction}
              onUpdateIdentity={async (nextAiName, nextCallName) => {
                await updateUserProfile(firebaseUser.uid, {
                  assistantName: nextAiName,
                  preferredCallName: nextCallName,
                });
                setProfile((p) =>
                  p ? { ...p, assistantName: nextAiName, preferredCallName: nextCallName } : p
                );
                await recordAuditLog(
                  firebaseUser.uid,
                  'IDENTITY_UPDATED',
                  `${nextAiName} / ${nextCallName}`,
                  'Updated custom AI name and user call name'
                );
              }}
              onOpenTextChat={() => setActiveSection('assistant')}
            />
          )}

          {activeSection === 'assistant' && (
            <AiAssistantCenter
              uid={firebaseUser.uid}
              profile={profile}
              messages={chatMessages}
              inboxMessages={inboxMessages}
              events={events}
              tasks={tasks}
              callReminders={callReminders}
              memories={memories}
              integrations={integrations}
              initialPrompt={initialAiPrompt}
              onConsumeInitialPrompt={() => setInitialAiPrompt(null)}
              onSaveChatTurn={async (role, content, actionSummary) => {
                await addChatMessage(firebaseUser.uid, {
                  role,
                  content,
                  language: profile.language,
                  actionSummary,
                });
                setChatMessages(
                  await fetchCollectionList<ChatMessage>(firebaseUser.uid, 'conversations', 'createdAt', 50)
                );
              }}
              onClearHistory={async () => {
                await clearChatHistory(
                  firebaseUser.uid,
                  chatMessages.map((m) => m.id)
                );
                setChatMessages([]);
              }}
              onExecuteProposedAction={handleExecuteAssistantAction}
              onOpenVoiceAi={() => setActiveSection('voice')}
            />
          )}

          {activeSection === 'inbox' && (
            <UnifiedInbox
              profile={profile}
              messages={inboxMessages}
              hasGoogleToken={hasGoogleToken}
              onSyncGmail={handleSyncGmail}
              onSyncTelegram={handleSyncTelegram}
              onUpdateMessage={async (msgId, patch) => {
                await updateInboxMessageFields(firebaseUser.uid, msgId, patch);
                setInboxMessages(
                  await fetchCollectionList<InboxMessage>(firebaseUser.uid, 'inboxMessages', 'createdAt', 50)
                );
              }}
              onSendConfirmedReply={async (msg, replyText) => {
                if (msg.platform === 'gmail') {
                  if (!getGoogleAccessToken()) {
                    await handleGoogleSignIn();
                  }
                  const resp = await authFetch('/api/workspace/gmail/send', {
                    method: 'POST',
                    body: JSON.stringify({
                      to: msg.senderHandle || msg.senderName,
                      subject: msg.subject.startsWith('Re:') ? msg.subject : `Re: ${msg.subject}`,
                      body: replyText,
                      confirmed: true,
                    }),
                  });
                  if (!resp.ok) {
                    const err = await resp.json().catch(() => ({}));
                    throw new Error(err.error || 'Gmail send failed');
                  }
                }
                await updateInboxMessageFields(firebaseUser.uid, msg.id, {
                  needsReply: false,
                  suggestedReply: replyText,
                });
                await recordAuditLog(
                  firebaseUser.uid,
                  'MESSAGE_REPLIED',
                  `${msg.platform} (${msg.senderName})`,
                  replyText.slice(0, 120)
                );
                setInboxMessages(
                  await fetchCollectionList<InboxMessage>(firebaseUser.uid, 'inboxMessages', 'createdAt', 50)
                );
                setAuditLogs(
                  await fetchCollectionList<AuditLog>(firebaseUser.uid, 'auditLogs', 'createdAt', 30)
                );
              }}
            />
          )}

          {activeSection === 'connections' && (
            <SocialConnections
              uid={firebaseUser.uid}
              profile={profile}
              integrations={integrations}
              serverStatus={serverStatus}
              hasGoogleToken={hasGoogleToken}
              onConnectGmailOAuth={handleGoogleSignIn}
              onSaveIntegration={async (platform: PlatformId, patch) => {
                await saveIntegration(firebaseUser.uid, platform, patch);
                await recordAuditLog(
                  firebaseUser.uid,
                  'INTEGRATION_UPDATED',
                  platform,
                  `Status: ${patch.status}`
                );
                setIntegrations(
                  mergeAllPlatformIntegrations(
                    firebaseUser.uid,
                    await fetchCollectionList<PlatformIntegration>(firebaseUser.uid, 'integrations', 'updatedAt', 30)
                  )
                );
                setAuditLogs(
                  await fetchCollectionList<AuditLog>(firebaseUser.uid, 'auditLogs', 'createdAt', 30)
                );
              }}
              onSyncGmail={handleSyncGmail}
              onSyncTelegram={handleSyncTelegram}
            />
          )}

          {activeSection === 'notifications' && (
            <SmartNotifications
              profile={profile}
              notifications={notifications}
              onMarkRead={async (id) => {
                await markNotificationRead(firebaseUser.uid, id, true);
                setNotifications(
                  await fetchCollectionList<SmartNotification>(firebaseUser.uid, 'notifications', 'createdAt', 50)
                );
              }}
              onMarkAllRead={async () => {
                await Promise.all(
                  unreadNotifs.map((n) => markNotificationRead(firebaseUser.uid, n.id, true))
                );
                setNotifications(
                  await fetchCollectionList<SmartNotification>(firebaseUser.uid, 'notifications', 'createdAt', 50)
                );
              }}
              onDeleteNotification={async (id) => {
                await deleteSubcollectionDoc(firebaseUser.uid, 'notifications', id);
                setNotifications(
                  await fetchCollectionList<SmartNotification>(firebaseUser.uid, 'notifications', 'createdAt', 50)
                );
              }}
              onUpdateVipContacts={async (contacts) => {
                await updateUserProfile(firebaseUser.uid, { vipContacts: contacts });
                setProfile((p) => (p ? { ...p, vipContacts: contacts } : p));
              }}
            />
          )}

          {activeSection === 'calls' && (
            <AiCallReminderView
              profile={profile}
              defaultPhoneNumber={privateInfo?.phoneNumber || ''}
              callReminders={callReminders}
              serverStatus={serverStatus}
              activeCall={activeCall}
              onSetActiveCall={setActiveCall}
              onCreateCallReminder={async (data) => {
                await addCallReminder(firebaseUser.uid, data);
                setCallReminders(
                  await fetchCollectionList<AiCallReminder>(firebaseUser.uid, 'callReminders', 'createdAt', 30)
                );
              }}
              onUpdateCallReminder={async (callId, patch) => {
                await updateCallReminderStatus(firebaseUser.uid, callId, patch);
                setCallReminders(
                  await fetchCollectionList<AiCallReminder>(firebaseUser.uid, 'callReminders', 'createdAt', 30)
                );
              }}
              onDeleteCallReminder={async (callId) => {
                await deleteSubcollectionDoc(firebaseUser.uid, 'callReminders', callId);
                setCallReminders(
                  await fetchCollectionList<AiCallReminder>(firebaseUser.uid, 'callReminders', 'createdAt', 30)
                );
              }}
            />
          )}

          {activeSection === 'calendar' && (
            <CalendarSchedule
              profile={profile}
              events={events}
              hasGoogleToken={hasGoogleToken}
              onSyncGoogleCalendar={handleSyncGoogleCalendar}
              onCreateEvent={async (evt, pushToGoogle) => {
                let googleEventId = '';
                if (pushToGoogle && getGoogleAccessToken()) {
                  const resp = await authFetch('/api/workspace/calendar/create', {
                    method: 'POST',
                    body: JSON.stringify({ ...evt, confirmed: true }),
                  });
                  if (resp.ok) {
                    const data = await resp.json();
                    googleEventId = data.googleEventId || '';
                  }
                }
                await addScheduleEvent(firebaseUser.uid, { ...evt, googleEventId });
                setEvents(
                  await fetchCollectionList<ScheduleEvent>(firebaseUser.uid, 'events', 'createdAt', 40)
                );
              }}
              onDeleteEvent={async (id) => {
                await deleteSubcollectionDoc(firebaseUser.uid, 'events', id);
                setEvents(
                  await fetchCollectionList<ScheduleEvent>(firebaseUser.uid, 'events', 'createdAt', 40)
                );
              }}
            />
          )}

          {activeSection === 'tasks' && (
            <TaskManagement
              profile={profile}
              tasks={tasks}
              onCreateTask={async (t) => {
                await addTaskItem(firebaseUser.uid, t);
                setTasks(await fetchCollectionList<TaskItem>(firebaseUser.uid, 'tasks', 'createdAt', 50));
              }}
              onUpdateStatus={async (id, status) => {
                await updateTaskStatus(firebaseUser.uid, id, status);
                setTasks(await fetchCollectionList<TaskItem>(firebaseUser.uid, 'tasks', 'createdAt', 50));
              }}
              onDeleteTask={async (id) => {
                await deleteSubcollectionDoc(firebaseUser.uid, 'tasks', id);
                setTasks(await fetchCollectionList<TaskItem>(firebaseUser.uid, 'tasks', 'createdAt', 50));
              }}
            />
          )}

          {activeSection === 'automations' && (
            <AutomationCenter
              profile={profile}
              automations={automations}
              onCreateAutomation={async (rule) => {
                await addAutomationRule(firebaseUser.uid, rule);
                setAutomations(
                  await fetchCollectionList<AutomationRule>(firebaseUser.uid, 'automations', 'createdAt', 25)
                );
              }}
              onUpdateAutomation={async (id, patch) => {
                await updateAutomationRule(firebaseUser.uid, id, patch);
                setAutomations(
                  await fetchCollectionList<AutomationRule>(firebaseUser.uid, 'automations', 'createdAt', 25)
                );
              }}
              onRunAutomationNow={async (rule) => {
                await addNotification(firebaseUser.uid, {
                  title: `Automation: ${rule.name}`,
                  summary: `${rule.actionText} (${inboxMessages.filter((m) => m.isUnread).length} unread, ${events.length} events, ${tasks.filter((t) => t.status !== 'completed').length} pending tasks)`,
                  priority: rule.triggerType === 'vip_message' || rule.triggerType === 'urgent_keyword' ? 'important' : 'normal',
                  sourcePlatform: 'automation',
                  isRead: false,
                });
                await updateAutomationRule(firebaseUser.uid, rule.id, {
                  runCount: rule.runCount + 1,
                });
                setAutomations(
                  await fetchCollectionList<AutomationRule>(firebaseUser.uid, 'automations', 'createdAt', 25)
                );
                setNotifications(
                  await fetchCollectionList<SmartNotification>(firebaseUser.uid, 'notifications', 'createdAt', 50)
                );
                setBannerMessage(`Automation "${rule.name}" executed and logged to Smart Notifications.`);
              }}
              onDeleteAutomation={async (id) => {
                await deleteSubcollectionDoc(firebaseUser.uid, 'automations', id);
                setAutomations(
                  await fetchCollectionList<AutomationRule>(firebaseUser.uid, 'automations', 'createdAt', 25)
                );
              }}
            />
          )}

          {activeSection === 'memory' && (
            <AiMemoryView
              profile={profile}
              memories={memories}
              onCreateMemory={async (m) => {
                await addSmartMemory(firebaseUser.uid, m);
                setMemories(
                  await fetchCollectionList<SmartMemory>(firebaseUser.uid, 'memories', 'createdAt', 50)
                );
              }}
              onUpdateMemory={async (id, patch) => {
                await updateSmartMemory(firebaseUser.uid, id, patch);
                setMemories(
                  await fetchCollectionList<SmartMemory>(firebaseUser.uid, 'memories', 'createdAt', 50)
                );
              }}
              onDeleteMemory={async (id) => {
                await deleteSubcollectionDoc(firebaseUser.uid, 'memories', id);
                setMemories(
                  await fetchCollectionList<SmartMemory>(firebaseUser.uid, 'memories', 'createdAt', 50)
                );
              }}
            />
          )}

          {activeSection === 'reports' && (
            <DailyReportsView
              profile={profile}
              messages={inboxMessages}
              events={events}
              tasks={tasks}
              callReminders={callReminders}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              profile={profile}
              privateInfo={privateInfo}
              auditLogs={auditLogs}
              onSaveProfile={async (patch, phoneNumber) => {
                await updateUserProfile(firebaseUser.uid, patch);
                await updatePrivateInfo(
                  firebaseUser.uid,
                  phoneNumber,
                  privateInfo?.email || firebaseUser.email || ''
                );
                await recordAuditLog(firebaseUser.uid, 'SETTINGS_UPDATED', 'Profile & Preferences', '');
                const updatedProfile = await ensureUserInitialized(firebaseUser, hasGoogleToken);
                setProfile(updatedProfile);
                setPrivateInfo(await getPrivateInfo(firebaseUser.uid));
                setAuditLogs(
                  await fetchCollectionList<AuditLog>(firebaseUser.uid, 'auditLogs', 'createdAt', 30)
                );
              }}
              onSignOut={signOutAccount}
              onDeleteAllData={async () => {
                await deleteAllUserWorkspaceData(firebaseUser.uid);
                await signOutAccount();
              }}
            />
          )}
        </main>
        <nav aria-label={isId ? 'Navigasi utama' : 'Main navigation'} className="mobile-bottom-nav lg:hidden shrink-0 grid grid-cols-5 bg-[#060B18]/95 border-t border-[#38BDF8]/20">
          {([
            ['overview', LayoutDashboard, isId ? 'Beranda' : 'Home'],
            ['assistant', MessageSquareText, 'Chat AI'],
            ['voice', AudioLines, isId ? 'Suara' : 'Voice'],
            ['inbox', Inbox, 'Inbox'],
            ['more', Menu, isId ? 'Lainnya' : 'More'],
          ] as const).map(([id, Icon, label]) => (
            <button key={id} type="button" aria-current={activeSection === id ? 'page' : undefined}
              onClick={() => { setNotifDropdownOpen(false); if (id === 'more') setMobileMenuOpen(true); else setActiveSection(id); }}
              className={`min-h-14 flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${activeSection === id ? 'text-[#7DD3FC] bg-[#38BDF8]/10' : 'text-[#94A3B8]'}`}>
              <Icon className="w-5 h-5" /><span>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
