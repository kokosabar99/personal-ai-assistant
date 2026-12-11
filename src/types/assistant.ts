export type NavSection =
  | 'overview'
  | 'voice'
  | 'assistant'
  | 'inbox'
  | 'connections'
  | 'notifications'
  | 'calls'
  | 'calendar'
  | 'tasks'
  | 'automations'
  | 'memory'
  | 'reports'
  | 'settings';

export type PlatformId =
  | 'whatsapp'
  | 'messenger'
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'x_twitter'
  | 'threads'
  | 'youtube'
  | 'linkedin'
  | 'telegram'
  | 'line'
  | 'wechat'
  | 'discord'
  | 'slack'
  | 'teams'
  | 'gmail'
  | 'outlook'
  | 'custom_api';

export type PlatformGroup = 'social' | 'messaging' | 'workplace' | 'email_api';

export type PriorityLevel = 'normal' | 'important' | 'urgent' | 'action_required';

export const FIELD_LIMITS = {
  DISPLAY_NAME_MAX: 120,
  CONTENT_MAX: 12000,
  BODY_MAX: 8000,
  TITLE_MAX: 200,
  SUMMARY_MAX: 1000,
  MEMORY_CONTENT_MAX: 2000,
  VIP_CONTACTS_MAX: 25,
  ATTENDEES_MAX: 20,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  assistantName?: string;
  preferredCallName?: string;
  photoURL?: string;
  assistantOnline: boolean;
  language: 'id' | 'en';
  voiceName: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  vipContacts: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phoneNumber: string;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  language: 'id' | 'en';
  actionSummary?: string;
  createdAt?: unknown;
}

export interface PlatformIntegration {
  id: string;
  ownerId: string;
  platform: PlatformId;
  status: 'connected' | 'configured' | 'disconnected';
  accountLabel: string;
  allowRead: boolean;
  allowSummarize: boolean;
  allowDraftReply: boolean;
  allowSendWithConfirm: boolean;
  webhookEndpoint?: string;
  updatedAt?: unknown;
}

export interface InboxMessage {
  id: string;
  ownerId: string;
  platform: PlatformId;
  senderName: string;
  senderHandle: string;
  subject: string;
  body: string;
  priority: PriorityLevel;
  isUnread: boolean;
  needsReply: boolean;
  isVip: boolean;
  aiSummary?: string;
  suggestedReply?: string;
  externalId?: string;
  receivedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SmartNotification {
  id: string;
  ownerId: string;
  title: string;
  summary: string;
  priority: PriorityLevel;
  sourcePlatform: string;
  isRead: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiCallReminder {
  id: string;
  ownerId: string;
  title: string;
  scheduledAt: string;
  recurrence: 'once' | 'daily' | 'weekly' | 'monthly';
  priority: 'normal' | 'important' | 'urgent';
  phoneNumber?: string;
  status: 'scheduled' | 'ringing' | 'snoozed' | 'completed' | 'missed';
  transcript?: string;
  callSid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScheduleEvent {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  location?: string;
  attendees?: string[];
  reminderMinutes: number;
  source: 'local' | 'google_calendar';
  googleEventId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TaskItem {
  id: string;
  ownerId: string;
  title: string;
  notes?: string;
  dueDate?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  category: 'task' | 'deadline' | 'note';
  status: 'pending' | 'in_progress' | 'completed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AutomationRule {
  id: string;
  ownerId: string;
  name: string;
  triggerType:
    | 'vip_message'
    | 'urgent_keyword'
    | 'morning_brief'
    | 'evening_report'
    | 'meeting_reminder'
    | 'unreplied_followup';
  conditionText: string;
  actionText: string;
  scheduleTime?: string;
  enabled: boolean;
  runCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SmartMemory {
  id: string;
  ownerId: string;
  category: 'preference' | 'routine' | 'contact' | 'work' | 'note' | 'goal';
  title: string;
  content: string;
  importance: 'normal' | 'high';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  action: string;
  target: string;
  detail?: string;
  createdAt?: unknown;
}

export interface ServerIntegrationStatus {
  webhookUrl: string;
  channels: Record<
    PlatformId,
    {
      authMethod: string;
      serverConfigured: boolean;
      supportsRead: boolean;
      supportsSend: boolean;
      limitationNote: string;
    }
  >;
  telephony: {
    twilioConfigured: boolean;
    webVoiceAvailable: boolean;
  };
}
