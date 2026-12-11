import React from 'react';
import { Globe, Mail, MessageCircle, MessageSquare, Send } from 'lucide-react';
import type { PlatformGroup, PlatformId } from '../types/assistant.ts';

export const PLATFORM_META: Record<
  PlatformId,
  { name: string; category: string; group: PlatformGroup; accent: string }
> = {
  whatsapp: {
    name: 'WhatsApp',
    category: 'Business Cloud API',
    group: 'messaging',
    accent: '#25D366',
  },
  messenger: {
    name: 'Facebook Messenger',
    category: 'Meta Page Messaging API',
    group: 'messaging',
    accent: '#0084FF',
  },
  facebook: {
    name: 'Facebook Page',
    category: 'Meta Graph API',
    group: 'social',
    accent: '#1877F2',
  },
  instagram: {
    name: 'Instagram',
    category: 'Meta Messaging & Comments API',
    group: 'social',
    accent: '#E4405F',
  },
  tiktok: {
    name: 'TikTok',
    category: 'TikTok Business / Creator API',
    group: 'social',
    accent: '#25F4EE',
  },
  x_twitter: {
    name: 'X (Twitter)',
    category: 'X API v2',
    group: 'social',
    accent: '#E2E8F0',
  },
  threads: {
    name: 'Threads',
    category: 'Meta Threads API',
    group: 'social',
    accent: '#F8FAFC',
  },
  youtube: {
    name: 'YouTube',
    category: 'YouTube Data API v3',
    group: 'social',
    accent: '#FF0000',
  },
  linkedin: {
    name: 'LinkedIn',
    category: 'LinkedIn Messaging & Page API',
    group: 'social',
    accent: '#0A66C2',
  },
  telegram: {
    name: 'Telegram',
    category: 'Bot API',
    group: 'messaging',
    accent: '#26A5E4',
  },
  line: {
    name: 'LINE',
    category: 'LINE Messaging API',
    group: 'messaging',
    accent: '#06C755',
  },
  wechat: {
    name: 'WeChat',
    category: 'Official Account API',
    group: 'messaging',
    accent: '#07C160',
  },
  discord: {
    name: 'Discord',
    category: 'Bot / Webhook API',
    group: 'workplace',
    accent: '#5865F2',
  },
  slack: {
    name: 'Slack',
    category: 'Events & Bot API',
    group: 'workplace',
    accent: '#E01E5A',
  },
  teams: {
    name: 'Microsoft Teams',
    category: 'Microsoft Graph Teams API',
    group: 'workplace',
    accent: '#6264A7',
  },
  gmail: {
    name: 'Gmail',
    category: 'Google Workspace API',
    group: 'email_api',
    accent: '#EA4335',
  },
  outlook: {
    name: 'Outlook',
    category: 'Microsoft Graph Mail API',
    group: 'email_api',
    accent: '#0078D4',
  },
  custom_api: {
    name: 'Custom API / Webhook',
    category: 'REST Inbound',
    group: 'email_api',
    accent: '#38BDF8',
  },
};

export const PlatformIcon: React.FC<{ platform: PlatformId; className?: string }> = ({
  platform,
  className = 'w-5 h-5',
}) => {
  switch (platform) {
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#25D366" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
          <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
        </svg>
      );
    case 'messenger':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#0084FF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.42 3.8 7.08V22l3.47-1.9c.88.25 1.8.38 2.73.38 5.52 0 10-4.03 10-9S17.52 2 12 2z" />
          <path d="M7.5 13.5l3.2-3.5 2.5 2.5 3.3-3.5" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#1877F2" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M15 8h-2a2 2 0 0 0-2 2v10" />
          <path d="M9.5 13h5" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#E4405F" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r="1" fill="#E4405F" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.5 3.5v10.2a4.2 4.2 0 1 1-3.3-4.1" stroke="#25F4EE" />
          <path d="M14.5 3.5c.6 2.7 2.5 4.4 5 4.8" stroke="#FE2C55" />
          <path d="M14.5 5.2v8.5a4.2 4.2 0 1 1-3.3-4.1" stroke="#F8FAFC" strokeOpacity="0.85" />
        </svg>
      );
    case 'x_twitter':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#E2E8F0" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 4l16 16" />
          <path d="M20 4L4 20" />
        </svg>
      );
    case 'threads':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#F8FAFC" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12a7 7 0 1 0-2.1 5" />
          <path d="M15.5 12a3.5 3.5 0 1 1-1.4-2.8c.9.7 1.4 1.8 1.4 3.3 0 2.1-1.4 3.5-3.3 3.5" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#FF3B30" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
          <polygon points="10,9.2 15.5,12 10,14.8" fill="#FF3B30" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#0A66C2" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="3.5" />
          <path d="M8 11v5.5" />
          <circle cx="8" cy="7.8" r="0.8" fill="#0A66C2" />
          <path d="M12 16.5v-5.5m0 2a2.5 2.5 0 0 1 5 0v3.5" />
        </svg>
      );
    case 'telegram':
      return <Send className={`${className} text-[#26A5E4]`} />;
    case 'line':
      return <MessageCircle className={`${className} text-[#06C755]`} />;
    case 'wechat':
      return <MessageSquare className={`${className} text-[#07C160]`} />;
    case 'discord':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#5865F2" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8.5 6.5c2.2-.6 4.8-.6 7 0l1.8 1.5c1.3 2.7 1.7 5.6 1.2 8.7a12 12 0 0 1-3.8 1.8l-.9-1.4c-.9.3-1.9.4-2.8.4h-2c-.9 0-1.9-.1-2.8-.4l-.9 1.4a12 12 0 0 1-3.8-1.8c-.5-3.1-.1-6 1.2-8.7l1.8-1.5z" />
          <circle cx="9.2" cy="12" r="1" fill="#5865F2" />
          <circle cx="14.8" cy="12" r="1" fill="#5865F2" />
        </svg>
      );
    case 'slack':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 15a2 2 0 1 1-2-2h2v2zm1 0a2 2 0 1 1 4 0v5a2 2 0 1 1-4 0v-5z" stroke="#E01E5A" />
          <path d="M9 6a2 2 0 1 1 2-2v2H9zm0 1a2 2 0 1 1 0 4H4a2 2 0 1 1 0-4h5z" stroke="#36C5F0" />
          <path d="M18 9a2 2 0 1 1 2 2h-2V9zm-1 0a2 2 0 1 1-4 0V4a2 2 0 1 1 4 0v5z" stroke="#2EB67D" />
          <path d="M15 18a2 2 0 1 1-2 2v-2h2zm0-1a2 2 0 1 1 0-4h5a2 2 0 1 1 0 4h-5z" stroke="#ECB22E" />
        </svg>
      );
    case 'teams':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#818CF8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="16.5" cy="7.5" r="2.2" />
          <path d="M15 11.5h4a1.5 1.5 0 0 1 1.5 1.5v3.2a2.8 2.8 0 0 1-2.8 2.8H16" />
          <rect x="3.5" y="7" width="11" height="11" rx="2.5" fill="#6264A7" fillOpacity="0.22" />
          <path d="M7 10.5h4M9 10.5v5" />
        </svg>
      );
    case 'gmail':
      return <Mail className={`${className} text-[#EA4335]`} />;
    case 'outlook':
      return <Mail className={`${className} text-[#0078D4]`} />;
    default:
      return <Globe className={`${className} text-[#38BDF8]`} />;
  }
};
