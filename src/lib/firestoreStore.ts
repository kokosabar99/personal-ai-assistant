import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  FIELD_LIMITS,
  type AiCallReminder,
  type AuditLog,
  type AutomationRule,
  type ChatMessage,
  type InboxMessage,
  type PlatformId,
  type PlatformIntegration,
  type ScheduleEvent,
  type SmartMemory,
  type SmartNotification,
  type TaskItem,
  type UserPrivateInfo,
  type UserProfile,
} from '../types/assistant.ts';

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export const ALL_PLATFORMS: PlatformId[] = [
  'whatsapp',
  'messenger',
  'facebook',
  'instagram',
  'tiktok',
  'x_twitter',
  'threads',
  'youtube',
  'linkedin',
  'telegram',
  'line',
  'wechat',
  'discord',
  'slack',
  'teams',
  'gmail',
  'outlook',
  'custom_api',
];

const DEFAULT_PLATFORMS: PlatformId[] = ALL_PLATFORMS;

export function mergeAllPlatformIntegrations(
  uid: string,
  existing: PlatformIntegration[]
): PlatformIntegration[] {
  const byPlatform = new Map<PlatformId, PlatformIntegration>();
  for (const item of existing) {
    byPlatform.set(item.platform, item);
  }
  return ALL_PLATFORMS.map((platform) => {
    const found = byPlatform.get(platform);
    if (found) return found;
    return {
      id: platform,
      ownerId: uid,
      platform,
      status: 'disconnected',
      accountLabel: '',
      allowRead: false,
      allowSummarize: false,
      allowDraftReply: true,
      allowSendWithConfirm: true,
      webhookEndpoint: '',
    };
  });
}

const inFlightInit = new Map<string, Promise<UserProfile>>();

async function syncGmailIntegration(user: User): Promise<void> {
  const gmailPath = `users/${user.uid}/integrations/gmail`;
  const gmailRef = doc(db, 'users', user.uid, 'integrations', 'gmail');
  try {
    const gmailSnap = await getDoc(gmailRef);
    if (gmailSnap.exists()) {
      if (gmailSnap.data().status !== 'connected') {
        await updateDoc(gmailRef, {
          status: 'connected',
          accountLabel: (user.email || 'Google Account').slice(0, 120),
          allowRead: true,
          allowSummarize: true,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(gmailRef, {
        ownerId: user.uid,
        platform: 'gmail',
        status: 'connected',
        accountLabel: (user.email || 'Google Account').slice(0, 120),
        allowRead: true,
        allowSummarize: true,
        allowDraftReply: true,
        allowSendWithConfirm: true,
        webhookEndpoint: '',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, gmailPath);
  }
}

async function ensureUserInitializedImpl(user: User, hasGoogleToken: boolean): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    const defaultName = (user.displayName || user.email?.split('@')[0] || 'Executive').slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX);
    const profile: Record<string, unknown> = {
      uid: user.uid,
      displayName: defaultName,
      assistantName: 'PERSONAL AI ASSISTANT',
      preferredCallName: defaultName.slice(0, 60),
      photoURL: (user.photoURL || '').slice(0, 500),
      assistantOnline: true,
      language: 'id',
      voiceName: 'Kore',
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '06:30',
      vipContacts: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(userRef, profile);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }

    const privPath = `users/${user.uid}/private/info`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'private', 'info'), {
        uid: user.uid,
        email: (user.email && user.email.length >= 3 ? user.email : 'user@example.com').slice(0, 254),
        phoneNumber: '',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, privPath);
    }

    // Initialize platform records (honestly disconnected unless Google OAuth is active for Gmail)
    const batch = writeBatch(db);
    for (const platform of DEFAULT_PLATFORMS) {
      const isGmailConnected = platform === 'gmail' && hasGoogleToken;
      batch.set(doc(db, 'users', user.uid, 'integrations', platform), {
        ownerId: user.uid,
        platform,
        status: isGmailConnected ? 'connected' : 'disconnected',
        accountLabel: isGmailConnected ? (user.email || 'Google Account').slice(0, 120) : '',
        allowRead: isGmailConnected,
        allowSummarize: isGmailConnected,
        allowDraftReply: true,
        allowSendWithConfirm: true,
        webhookEndpoint: '',
        updatedAt: serverTimestamp(),
      });
    }

    // Initialize core automation templates (user can toggle ON/OFF or edit anytime)
    const defaultAutomations: Array<Omit<AutomationRule, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> = [
      {
        name: 'VIP Contact Priority Alert',
        triggerType: 'vip_message',
        conditionText: 'When a message arrives from any contact in your VIP list',
        actionText: 'Trigger high-priority smart notification immediately',
        scheduleTime: '',
        enabled: true,
        runCount: 0,
      },
      {
        name: 'Urgent Keyword Scanner',
        triggerType: 'urgent_keyword',
        conditionText: 'When incoming email or message contains "urgent", "segera", or "deadline"',
        actionText: 'Flag message as Urgent & summarize action items',
        scheduleTime: '',
        enabled: true,
        runCount: 0,
      },
      {
        name: 'Morning Executive Brief',
        triggerType: 'morning_brief',
        conditionText: 'Daily morning summary of meetings, tasks, and unread messages',
        actionText: 'Prepare morning agenda brief at 07:00',
        scheduleTime: '07:00',
        enabled: true,
        runCount: 0,
      },
      {
        name: 'Evening Activity Report',
        triggerType: 'evening_report',
        conditionText: 'Daily recap of completed tasks, messages, and next-day priorities',
        actionText: 'Generate Daily Report at 21:00',
        scheduleTime: '21:00',
        enabled: true,
        runCount: 0,
      },
      {
        name: 'Pre-Meeting 30m Reminder',
        triggerType: 'meeting_reminder',
        conditionText: 'When a scheduled meeting starts within 30 minutes',
        actionText: 'Send smart reminder and offer AI Call alert',
        scheduleTime: '',
        enabled: true,
        runCount: 0,
      },
      {
        name: 'Unreplied Message Follow-Up',
        triggerType: 'unreplied_followup',
        conditionText: 'When an important message remains unanswered for over 3 hours',
        actionText: 'Notify user and draft suggested reply',
        scheduleTime: '',
        enabled: false,
        runCount: 0,
      },
    ];

    for (const rule of defaultAutomations) {
      const ruleId = generateId('auto');
      batch.set(doc(db, 'users', user.uid, 'automations', ruleId), {
        ownerId: user.uid,
        ...rule,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/integrations`);
    }

    await recordAuditLog(user.uid, 'WORKSPACE_INITIALIZED', 'User Workspace', 'Created encrypted profile and permission defaults');

    try {
      const created = await getDoc(userRef);
      return created.data() as UserProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }
  }

  // Ensure private PII doc exists if a prior initialization was interrupted
  const privRef = doc(db, 'users', user.uid, 'private', 'info');
  try {
    const privSnap = await getDoc(privRef);
    if (!privSnap.exists()) {
      await setDoc(privRef, {
        uid: user.uid,
        email: (user.email && user.email.length >= 3 ? user.email : 'user@example.com').slice(0, 254),
        phoneNumber: '',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/private/info`);
  }

  // If user signed in with Google OAuth token this session, keep Gmail status synced
  if (hasGoogleToken) {
    await syncGmailIntegration(user);
  }

  return snap.data() as UserProfile;
}

export async function ensureUserInitialized(user: User, hasGoogleToken: boolean): Promise<UserProfile> {
  const existingPromise = inFlightInit.get(user.uid);
  if (existingPromise) {
    const prof = await existingPromise;
    if (hasGoogleToken) {
      await syncGmailIntegration(user);
    }
    return prof;
  }

  const promise = ensureUserInitializedImpl(user, hasGoogleToken).finally(() => {
    inFlightInit.delete(user.uid);
  });
  inFlightInit.set(user.uid, promise);
  return promise;
}

export async function updateUserProfile(uid: string, patch: Partial<UserProfile>): Promise<void> {
  const ref = doc(db, 'users', uid);
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
      clean.displayName = patch.displayName.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX);
    }
    if (typeof patch.assistantName === 'string' && patch.assistantName.trim()) {
      clean.assistantName = patch.assistantName.trim().slice(0, 60);
    }
    if (typeof patch.preferredCallName === 'string' && patch.preferredCallName.trim()) {
      clean.preferredCallName = patch.preferredCallName.trim().slice(0, 60);
    }
    if (typeof patch.photoURL === 'string') clean.photoURL = patch.photoURL.slice(0, 500);
    if (typeof patch.assistantOnline === 'boolean') clean.assistantOnline = patch.assistantOnline;
    if (patch.language === 'id' || patch.language === 'en') clean.language = patch.language;
    if (patch.voiceName) clean.voiceName = patch.voiceName;
    if (typeof patch.quietHoursEnabled === 'boolean') clean.quietHoursEnabled = patch.quietHoursEnabled;
    if (typeof patch.quietHoursStart === 'string') clean.quietHoursStart = patch.quietHoursStart;
    if (typeof patch.quietHoursEnd === 'string') clean.quietHoursEnd = patch.quietHoursEnd;
    if (Array.isArray(patch.vipContacts)) {
      clean.vipContacts = patch.vipContacts.map((s) => String(s).trim().slice(0, 120)).filter(Boolean).slice(0, FIELD_LIMITS.VIP_CONTACTS_MAX);
    }
    await updateDoc(ref, clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function getPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as UserPrivateInfo) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updatePrivateInfo(uid: string, phoneNumber: string, email: string): Promise<void> {
  const path = `users/${uid}/private/info`;
  const safeEmail = (email && email.length >= 3 ? email : 'user@example.com').slice(0, 254);
  try {
    const ref = doc(db, 'users', uid, 'private', 'info');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        email: safeEmail,
        phoneNumber: phoneNumber.slice(0, 32),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        email: safeEmail,
        phoneNumber: phoneNumber.slice(0, 32),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function extractSortMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val === 'object') {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

export async function fetchCollectionList<T>(
  uid: string,
  subcollection: string,
  orderField = 'createdAt',
  maxItems = 50
): Promise<T[]> {
  const path = `users/${uid}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'users', uid, subcollection),
      where('ownerId', '==', uid),
      limit(Math.max(maxItems, 100))
    );
    const snap = await getDocs(q);
    const items: Array<Record<string, unknown>> = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Record<string, unknown>),
    }));
    items.sort((a, b) => extractSortMs(b[orderField]) - extractSortMs(a[orderField]));
    return items.slice(0, maxItems) as T[];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addChatMessage(
  uid: string,
  msg: Omit<ChatMessage, 'id' | 'ownerId' | 'createdAt'>
): Promise<string> {
  const id = generateId('msg');
  const path = `users/${uid}/conversations/${id}`;
  const safeContent = msg.content.trim() ? msg.content.slice(0, FIELD_LIMITS.CONTENT_MAX) : '(empty)';
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', id), {
      ownerId: uid,
      role: msg.role,
      content: safeContent,
      language: msg.language,
      actionSummary: (msg.actionSummary || '').slice(0, 500),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearChatHistory(uid: string, ids: string[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const id of ids.slice(0, 100)) {
      batch.delete(doc(db, 'users', uid, 'conversations', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/conversations`);
  }
}

export async function saveIntegration(
  uid: string,
  platform: PlatformId,
  data: Omit<PlatformIntegration, 'id' | 'ownerId' | 'platform' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/integrations/${platform}`;
  try {
    const ref = doc(db, 'users', uid, 'integrations', platform);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        status: data.status,
        accountLabel: data.accountLabel.slice(0, 120),
        allowRead: data.allowRead,
        allowSummarize: data.allowSummarize,
        allowDraftReply: data.allowDraftReply,
        allowSendWithConfirm: data.allowSendWithConfirm,
        webhookEndpoint: (data.webhookEndpoint || '').slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        platform,
        status: data.status,
        accountLabel: data.accountLabel.slice(0, 120),
        allowRead: data.allowRead,
        allowSummarize: data.allowSummarize,
        allowDraftReply: data.allowDraftReply,
        allowSendWithConfirm: data.allowSendWithConfirm,
        webhookEndpoint: (data.webhookEndpoint || '').slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addInboxMessage(
  uid: string,
  msg: Omit<InboxMessage, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = msg.externalId ? msg.externalId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) : generateId('inb');
  const path = `users/${uid}/inboxMessages/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'inboxMessages', id);
    const snap = await getDoc(ref);
    if (snap.exists()) return id;

    await setDoc(ref, {
      ownerId: uid,
      platform: msg.platform,
      senderName: (msg.senderName || 'Unknown Sender').slice(0, 140),
      senderHandle: (msg.senderHandle || '').slice(0, 180),
      subject: (msg.subject || '').slice(0, 240),
      body: (msg.body || '(No content)').slice(0, FIELD_LIMITS.BODY_MAX),
      priority: msg.priority,
      isUnread: msg.isUnread,
      needsReply: msg.needsReply,
      isVip: msg.isVip,
      aiSummary: (msg.aiSummary || '').slice(0, FIELD_LIMITS.SUMMARY_MAX),
      suggestedReply: (msg.suggestedReply || '').slice(0, 3000),
      externalId: (msg.externalId || '').slice(0, 200),
      receivedAt: (msg.receivedAt || new Date().toISOString()).slice(0, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInboxMessageFields(
  uid: string,
  msgId: string,
  fields: Partial<Pick<InboxMessage, 'isUnread' | 'needsReply' | 'priority' | 'isVip' | 'aiSummary' | 'suggestedReply'>>
): Promise<void> {
  const path = `users/${uid}/inboxMessages/${msgId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof fields.isUnread === 'boolean') clean.isUnread = fields.isUnread;
    if (typeof fields.needsReply === 'boolean') clean.needsReply = fields.needsReply;
    if (fields.priority) clean.priority = fields.priority;
    if (typeof fields.isVip === 'boolean') clean.isVip = fields.isVip;
    if (typeof fields.aiSummary === 'string') clean.aiSummary = fields.aiSummary.slice(0, FIELD_LIMITS.SUMMARY_MAX);
    if (typeof fields.suggestedReply === 'string') clean.suggestedReply = fields.suggestedReply.slice(0, 3000);
    await updateDoc(doc(db, 'users', uid, 'inboxMessages', msgId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addNotification(
  uid: string,
  notif: Omit<SmartNotification, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateId('ntf');
  const path = `users/${uid}/notifications/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notifications', id), {
      ownerId: uid,
      title: notif.title.slice(0, 180),
      summary: notif.summary.slice(0, 600),
      priority: notif.priority,
      sourcePlatform: notif.sourcePlatform.slice(0, 40),
      isRead: notif.isRead,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(uid: string, notifId: string, isRead = true): Promise<void> {
  const path = `users/${uid}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), {
      isRead,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addCallReminder(
  uid: string,
  reminder: Omit<AiCallReminder, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateId('call');
  const path = `users/${uid}/callReminders/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'callReminders', id), {
      ownerId: uid,
      title: reminder.title.slice(0, FIELD_LIMITS.TITLE_MAX),
      scheduledAt: reminder.scheduledAt.slice(0, 64),
      recurrence: reminder.recurrence,
      priority: reminder.priority,
      phoneNumber: (reminder.phoneNumber || '').slice(0, 32),
      status: reminder.status,
      transcript: (reminder.transcript || '').slice(0, 4000),
      callSid: (reminder.callSid || '').slice(0, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCallReminderStatus(
  uid: string,
  callId: string,
  fields: Partial<Pick<AiCallReminder, 'status' | 'scheduledAt' | 'transcript' | 'callSid'>>
): Promise<void> {
  const path = `users/${uid}/callReminders/${callId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'callReminders', callId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubcollectionDoc(uid: string, subcollection: string, docId: string): Promise<void> {
  const path = `users/${uid}/${subcollection}/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, subcollection, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addScheduleEvent(
  uid: string,
  evt: Omit<ScheduleEvent, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = evt.googleEventId ? `gcal_${evt.googleEventId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) : generateId('evt');
  const path = `users/${uid}/events/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'events', id);
    const snap = await getDoc(ref);
    if (snap.exists()) return id;
    await setDoc(ref, {
      ownerId: uid,
      title: evt.title.slice(0, FIELD_LIMITS.TITLE_MAX),
      description: (evt.description || '').slice(0, 2000),
      startTime: evt.startTime.slice(0, 64),
      endTime: evt.endTime.slice(0, 64),
      location: (evt.location || '').slice(0, 200),
      attendees: (evt.attendees || []).slice(0, FIELD_LIMITS.ATTENDEES_MAX).map((a) => String(a).slice(0, 140)),
      reminderMinutes: Math.max(0, Math.min(1440, Number(evt.reminderMinutes) || 15)),
      source: evt.source,
      googleEventId: (evt.googleEventId || '').slice(0, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addTaskItem(
  uid: string,
  task: Omit<TaskItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateId('tsk');
  const path = `users/${uid}/tasks/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'tasks', id), {
      ownerId: uid,
      title: task.title.slice(0, FIELD_LIMITS.TITLE_MAX),
      notes: (task.notes || '').slice(0, 3000),
      dueDate: (task.dueDate || '').slice(0, 64),
      priority: task.priority,
      category: task.category,
      status: task.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskStatus(uid: string, taskId: string, status: TaskItem['status']): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addAutomationRule(
  uid: string,
  rule: Omit<AutomationRule, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateId('auto');
  const path = `users/${uid}/automations/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'automations', id), {
      ownerId: uid,
      name: rule.name.slice(0, 180),
      triggerType: rule.triggerType,
      conditionText: rule.conditionText.slice(0, 400),
      actionText: rule.actionText.slice(0, 400),
      scheduleTime: (rule.scheduleTime || '').slice(0, 16),
      enabled: rule.enabled,
      runCount: Math.max(0, Number(rule.runCount) || 0),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAutomationRule(
  uid: string,
  ruleId: string,
  patch: Partial<Pick<AutomationRule, 'enabled' | 'runCount' | 'name' | 'triggerType' | 'conditionText' | 'actionText' | 'scheduleTime'>>
): Promise<void> {
  const path = `users/${uid}/automations/${ruleId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'automations', ruleId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addSmartMemory(
  uid: string,
  mem: Omit<SmartMemory, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateId('mem');
  const path = `users/${uid}/memories/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'memories', id), {
      ownerId: uid,
      category: mem.category,
      title: mem.title.slice(0, 160),
      content: mem.content.slice(0, FIELD_LIMITS.MEMORY_CONTENT_MAX),
      importance: mem.importance,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSmartMemory(
  uid: string,
  memId: string,
  patch: Partial<Pick<SmartMemory, 'category' | 'title' | 'content' | 'importance'>>
): Promise<void> {
  const path = `users/${uid}/memories/${memId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'memories', memId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordAuditLog(uid: string, action: string, target: string, detail = ''): Promise<void> {
  const id = generateId('log');
  const path = `users/${uid}/auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'auditLogs', id), {
      ownerId: uid,
      action: action.slice(0, 120),
      target: target.slice(0, 160),
      detail: detail.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAllUserWorkspaceData(uid: string): Promise<void> {
  const subcollections = [
    'conversations',
    'integrations',
    'inboxMessages',
    'notifications',
    'callReminders',
    'events',
    'tasks',
    'automations',
    'memories',
  ];

  for (const sub of subcollections) {
    const q = query(collection(db, 'users', uid, sub), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }

  await deleteDoc(doc(db, 'users', uid, 'private', 'info')).catch(() => {});
  await deleteDoc(doc(db, 'users', uid)).catch(() => {});
}
