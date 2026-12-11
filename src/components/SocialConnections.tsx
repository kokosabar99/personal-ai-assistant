import { apiUrl } from '../lib/mobileNetwork.ts';
import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Link2,
  PlugZap,
  RefreshCw,
  Search,
  Shield,
  Unplug,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  PlatformGroup,
  PlatformId,
  PlatformIntegration,
  ServerIntegrationStatus,
  UserProfile,
} from '../types/assistant.ts';
import { PLATFORM_META, PlatformIcon } from './PlatformLogos.tsx';

interface SocialConnectionsProps {
  uid: string;
  profile: UserProfile;
  integrations: PlatformIntegration[];
  serverStatus: ServerIntegrationStatus | null;
  hasGoogleToken: boolean;
  onConnectGmailOAuth: () => Promise<void>;
  onSaveIntegration: (
    platform: PlatformId,
    patch: Omit<PlatformIntegration, 'id' | 'ownerId' | 'platform' | 'updatedAt'>
  ) => Promise<void>;
  onSyncGmail: () => Promise<void>;
  onSyncTelegram: () => Promise<void>;
}

export const SocialConnections: React.FC<SocialConnectionsProps> = ({
  uid,
  profile,
  integrations,
  serverStatus,
  hasGoogleToken,
  onConnectGmailOAuth,
  onSaveIntegration,
  onSyncGmail,
  onSyncTelegram,
}) => {
  const isId = profile.language === 'id';
  const [configuringPlatform, setConfiguringPlatform] = useState<PlatformId | null>(null);
  const [accountLabelInput, setAccountLabelInput] = useState('');
  const [webhookEndpointInput, setWebhookEndpointInput] = useState('');
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [testWebhookStatus, setTestWebhookStatus] = useState<string | null>(null);
  const [busyPlatform, setBusyPlatform] = useState<PlatformId | null>(null);
  const [groupFilter, setGroupFilter] = useState<'all' | PlatformGroup>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const groupTabs: Array<{ id: 'all' | PlatformGroup; label: string }> = [
    { id: 'all', label: isId ? `Semua (${integrations.length})` : `All (${integrations.length})` },
    { id: 'social', label: isId ? 'Media Sosial' : 'Social Media' },
    { id: 'messaging', label: 'Messaging' },
    { id: 'workplace', label: isId ? 'Kerja & Komunitas' : 'Workplace' },
    { id: 'email_api', label: 'Email & API' },
  ];

  const filteredIntegrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return integrations.filter((item) => {
      const meta = PLATFORM_META[item.platform];
      if (!meta) return false;
      if (groupFilter !== 'all' && meta.group !== groupFilter) return false;
      if (q) {
        const hay = `${meta.name} ${meta.category} ${item.accountLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [integrations, groupFilter, searchQuery]);

  const activeCount = integrations.filter((i) => {
    if (i.platform === 'gmail') return hasGoogleToken && i.status === 'connected';
    return i.status === 'connected' || i.status === 'configured';
  }).length;

  const openConfigModal = (item: PlatformIntegration) => {
    setConfiguringPlatform(item.platform);
    setAccountLabelInput(item.accountLabel || '');
    setWebhookEndpointInput(item.webhookEndpoint || serverStatus?.webhookUrl || '');
  };

  const handleTogglePermission = async (
    item: PlatformIntegration,
    key: 'allowRead' | 'allowSummarize' | 'allowDraftReply' | 'allowSendWithConfirm'
  ) => {
    await onSaveIntegration(item.platform, {
      status: item.status,
      accountLabel: item.accountLabel,
      allowRead: key === 'allowRead' ? !item.allowRead : item.allowRead,
      allowSummarize: key === 'allowSummarize' ? !item.allowSummarize : item.allowSummarize,
      allowDraftReply: key === 'allowDraftReply' ? !item.allowDraftReply : item.allowDraftReply,
      allowSendWithConfirm:
        key === 'allowSendWithConfirm' ? !item.allowSendWithConfirm : item.allowSendWithConfirm,
      webhookEndpoint: item.webhookEndpoint || '',
    });
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configuringPlatform) return;
    const current = integrations.find((i) => i.platform === configuringPlatform);
    if (!current) return;

    const channelInfo = serverStatus?.channels[configuringPlatform];
    const nextStatus =
      configuringPlatform === 'custom_api' || channelInfo?.serverConfigured ? 'connected' : 'configured';

    await onSaveIntegration(configuringPlatform, {
      status: nextStatus,
      accountLabel: accountLabelInput.trim() || PLATFORM_META[configuringPlatform].name,
      allowRead: current.allowRead,
      allowSummarize: current.allowSummarize,
      allowDraftReply: current.allowDraftReply,
      allowSendWithConfirm: current.allowSendWithConfirm,
      webhookEndpoint: webhookEndpointInput.trim(),
    });
    setConfiguringPlatform(null);
  };

  const handleDisconnect = async (item: PlatformIntegration) => {
    setBusyPlatform(item.platform);
    try {
      await onSaveIntegration(item.platform, {
        status: 'disconnected',
        accountLabel: '',
        allowRead: false,
        allowSummarize: false,
        allowDraftReply: true,
        allowSendWithConfirm: true,
        webhookEndpoint: '',
      });
    } finally {
      setBusyPlatform(null);
    }
  };

  let webhookUrl = '';
  try {
    webhookUrl = apiUrl(serverStatus?.webhookUrl?.startsWith('/api/') ? serverStatus.webhookUrl : '/api/webhooks/inbound', serverStatus?.webhookUrl);
  } catch {
    // The native app can be installed before its backend is configured.
  }

  const handleCopyWebhook = async () => {
    await navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  const handleTestWebhookDelivery = async () => {
    setTestWebhookStatus(null);
    try {
      const resp = await authFetch('/api/webhooks/inbound', {
        method: 'POST',
        body: JSON.stringify({
          targetUid: uid,
          platform: 'custom_api',
          senderName: 'Webhook Integration Test',
          senderHandle: 'api@webhook.local',
          subject: 'Official Webhook Pipeline Verified',
          body: 'This message arrived via the real-time Express + WebSocket inbound webhook endpoint.',
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || 'Webhook test failed');
      }
      setTestWebhookStatus(
        isId
          ? 'Payload webhook berhasil dikirim dan diterima via WebSocket ke Unified Inbox Anda.'
          : 'Webhook payload delivered via WebSocket into your Unified Inbox.'
      );
    } catch (err) {
      setTestWebhookStatus(err instanceof Error ? err.message : 'Webhook test failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Explanation & Official API Webhook Banner */}
      <div className="holo-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3 text-xs text-[#7DD3FC]">
              <span>{integrations.length} {isId ? 'Platform Tersedia' : 'Supported Platforms'}</span>
              <span aria-hidden="true">·</span>
              <span>{activeCount} {isId ? 'Aktif / Terkonfigurasi' : 'Active / Configured'}</span>
            </div>
            <h2 className="text-lg font-semibold holo-text-prism">
              {isId ? 'Koneksi Media Sosial & Komunikasi Resmi' : 'Social Media & Communication Connections'}
            </h2>
            <p className="text-sm text-[#94A3B8] max-w-3xl">
              {isId
                ? 'Hubungkan WhatsApp, Facebook Messenger, TikTok, Instagram, Facebook Page, X, YouTube, Threads, LinkedIn, Telegram, LINE, WeChat, Slack, Discord, Teams, Gmail, dan Outlook melalui OAuth, Bot API, atau Webhook resmi.'
                : 'Connect WhatsApp, Facebook Messenger, TikTok, Instagram, Facebook Page, X, YouTube, Threads, LinkedIn, Telegram, LINE, WeChat, Slack, Discord, Teams, Gmail, and Outlook via official OAuth, Bot APIs, or verified webhooks.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleTestWebhookDelivery()}
              className="inline-flex items-center gap-2 px-3.5 py-2 holo-subsurface hover:border-[#38BDF8]/50 rounded-xl text-xs font-medium text-[#F0F6FC] cursor-pointer transition-colors"
            >
              <PlugZap className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>{isId ? 'Uji Webhook Masuk' : 'Test Inbound Webhook'}</span>
            </button>
          </div>
        </div>

        <div className="p-3.5 holo-subsurface rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[#94A3B8]">
              {isId
                ? 'Endpoint Webhook Resmi (WhatsApp, Messenger, TikTok, Instagram, LINE, WeChat, Slack, Custom API):'
                : 'Official Inbound Webhook Endpoint:'}
            </p>
            <p className="text-xs font-mono text-[#7DD3FC] truncate mt-0.5">
              {webhookUrl || (isId ? 'Atur URL backend di Pengaturan.' : 'Set the backend URL in Settings.')}
            </p>
          </div>
          <button
            type="button"
            disabled={!webhookUrl}
            onClick={() => void handleCopyWebhook()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 holo-panel rounded-lg text-xs text-[#F0F6FC] hover:border-[#38BDF8]/50 shrink-0 cursor-pointer"
          >
            {copiedWebhook ? <Check className="w-3.5 h-3.5 text-[#2DD4BF]" /> : <Copy className="w-3.5 h-3.5 text-[#38BDF8]" />}
            <span>{copiedWebhook ? 'Copied' : 'Copy URL'}</span>
          </button>
        </div>

        {testWebhookStatus && (
          <p className="text-xs text-[#7DD3FC]">{testWebhookStatus}</p>
        )}

        {/* Category Filter Tabs & Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 holo-subsurface rounded-xl">
            {groupTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  groupFilter === tab.id
                    ? 'bg-[#38BDF8] text-[#040711] font-semibold'
                    : 'text-[#94A3B8] hover:text-[#F0F6FC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isId ? 'Cari platform (TikTok, Messenger...)' : 'Filter platforms...'}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl pl-8 pr-3 py-2 text-xs text-[#F0F6FC] placeholder-[#64748B] outline-none"
            />
          </div>
        </div>
      </div>

      {/* Platform Cards Grid */}
      {filteredIntegrations.length === 0 ? (
        <div className="holo-panel rounded-2xl p-10 text-center text-sm text-[#94A3B8]">
          {isId ? 'Tidak ada platform yang sesuai filter pencarian.' : 'No platforms match your current filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5">
          {filteredIntegrations.map((item) => {
            const meta = PLATFORM_META[item.platform];
            const serverInfo = serverStatus?.channels[item.platform];
            const isGmail = item.platform === 'gmail';
            const isTelegram = item.platform === 'telegram';
            const effectiveConnected = isGmail
              ? hasGoogleToken && item.status === 'connected'
              : item.status === 'connected';

            return (
              <div
                key={item.id}
                className="holo-panel rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl holo-subsurface flex items-center justify-center shrink-0">
                        <PlatformIcon platform={item.platform} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-[#F0F6FC] truncate">{meta.name}</h3>
                        <p className="text-xs text-[#94A3B8] truncate">
                          {serverInfo?.authMethod || meta.category}
                          {item.accountLabel ? ` · ${item.accountLabel}` : ''}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                        effectiveConnected
                          ? 'text-[#5EEAD4]'
                          : item.status === 'configured'
                            ? 'text-[#7DD3FC]'
                            : 'text-[#64748B]'
                      }`}
                    >
                      {effectiveConnected
                        ? 'Connected'
                        : item.status === 'configured'
                          ? 'Configured'
                          : 'Disconnected'}
                    </span>
                  </div>

                  {/* Official API Limitation Disclosure */}
                  {serverInfo?.limitationNote && (
                    <div className="flex items-start gap-2 text-xs text-[#94A3B8] holo-subsurface rounded-xl p-3">
                      <AlertCircle className="w-3.5 h-3.5 text-[#38BDF8] mt-0.5 shrink-0" />
                      <span>{serverInfo.limitationNote}</span>
                    </div>
                  )}

                  {/* Granular Permission Controls */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#94A3B8]">
                      <Shield className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>{isId ? 'Izin Akses Platform' : 'Platform Access Permissions'}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {(
                        [
                          ['allowRead', isId ? 'Baca Pesan Masuk' : 'Read Incoming'],
                          ['allowSummarize', isId ? 'Rangkum AI' : 'AI Summarize'],
                          ['allowDraftReply', isId ? 'Buat Draf Balasan' : 'Draft Replies'],
                          ['allowSendWithConfirm', isId ? 'Konfirmasi Kirim' : 'Confirm Send'],
                        ] as const
                      ).map(([permKey, label]) => (
                        <label
                          key={permKey}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl holo-subsurface cursor-pointer hover:border-[#38BDF8]/35 transition-colors"
                        >
                          <span className="text-[#E2E8F0] truncate">{label}</span>
                          <input
                            type="checkbox"
                            checked={item[permKey]}
                            onChange={() => void handleTogglePermission(item, permKey)}
                            className="accent-[#38BDF8] cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#38BDF8]/15">
                  <div className="flex items-center gap-2">
                    {isGmail ? (
                      <button
                        type="button"
                        onClick={() => void (hasGoogleToken ? onSyncGmail() : onConnectGmailOAuth())}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 holo-btn-primary text-xs rounded-xl cursor-pointer"
                      >
                        {hasGoogleToken ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>{isId ? 'Sinkron Gmail' : 'Sync Gmail'}</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3.5 h-3.5" />
                            <span>Connect Account</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openConfigModal(item)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 holo-btn-primary text-xs rounded-xl cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>
                            {item.status === 'disconnected'
                              ? 'Connect Account'
                              : isId
                                ? 'Konfigurasi'
                                : 'Configure'}
                          </span>
                        </button>

                        {isTelegram && serverInfo?.serverConfigured && (
                          <button
                            type="button"
                            onClick={() => void onSyncTelegram()}
                            className="inline-flex items-center gap-1.5 px-3 py-2 holo-subsurface text-xs text-[#F0F6FC] rounded-xl hover:border-[#38BDF8]/50 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />
                            <span>Sync Bot</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {item.status !== 'disconnected' && (
                    <button
                      type="button"
                      disabled={busyPlatform === item.platform}
                      onClick={() => void handleDisconnect(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 holo-subsurface text-xs text-[#94A3B8] hover:text-[#F87171] rounded-xl cursor-pointer"
                    >
                      <Unplug className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Official API Configuration Modal (Never asks for social passwords!) */}
      {configuringPlatform && (
        <div className="fixed inset-0 z-50 bg-[#040711]/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleConnectSubmit(e)}
            className="max-w-lg w-full holo-panel-bright rounded-2xl p-6 space-y-5"
          >
            <div className="flex items-center gap-3">
              <PlatformIcon platform={configuringPlatform} className="w-6 h-6" />
              <div>
                <h3 className="text-base font-semibold text-[#F0F6FC]">
                  {PLATFORM_META[configuringPlatform].name} — Official API Setup
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  {serverStatus?.channels[configuringPlatform]?.authMethod ||
                    PLATFORM_META[configuringPlatform].category}
                </p>
              </div>
            </div>

            <div className="p-3.5 holo-subsurface rounded-xl text-xs text-[#94A3B8] space-y-1">
              <p className="font-medium text-[#7DD3FC]">
                {isId ? 'Keamanan Token' : 'Credential Security'}
              </p>
              <p>
                {isId
                  ? 'Aplikasi ini tidak pernah menyimpan kata sandi akun media sosial. Token Bot/API server dikonfigurasi melalui Settings > Secrets (server environment).'
                  : 'This app never stores social media passwords. Server API tokens are managed exclusively through Settings > Secrets.'}
              </p>
              <p className="text-[#F0F6FC] pt-1">
                Server Secret Status:{' '}
                {serverStatus?.channels[configuringPlatform]?.serverConfigured
                  ? 'Configured in Server Env'
                  : 'Not yet set in Server Secrets (Webhook ready)'}
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  {isId ? 'Label Akun / Workspace (mis. @akun_anda atau Bisnis)' : 'Account / Business Label'}
                </label>
                <input
                  type="text"
                  required
                  value={accountLabelInput}
                  onChange={(e) => setAccountLabelInput(e.target.value)}
                  placeholder={`e.g. Official ${PLATFORM_META[configuringPlatform].name}`}
                  className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  {isId ? 'Callback / Webhook Endpoint' : 'Callback / Webhook Endpoint'}
                </label>
                <input
                  type="text"
                  value={webhookEndpointInput}
                  onChange={(e) => setWebhookEndpointInput(e.target.value)}
                  className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-xs font-mono text-[#F0F6FC] outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfiguringPlatform(null)}
                className="px-4 py-2 holo-subsurface text-xs text-[#94A3B8] hover:text-[#F0F6FC] rounded-xl cursor-pointer"
              >
                {isId ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-4 py-2 holo-btn-primary text-xs rounded-xl cursor-pointer"
              >
                {isId ? 'Simpan Konfigurasi' : 'Save Configuration'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
