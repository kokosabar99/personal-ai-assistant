import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MailCheck,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { InboxMessage, PlatformId, UserProfile } from '../types/assistant.ts';
import { PLATFORM_META, PlatformIcon } from './PlatformLogos.tsx';

interface UnifiedInboxProps {
  profile: UserProfile;
  messages: InboxMessage[];
  hasGoogleToken: boolean;
  onSyncGmail: () => Promise<void>;
  onSyncTelegram: () => Promise<void>;
  onUpdateMessage: (
    msgId: string,
    patch: Partial<Pick<InboxMessage, 'isUnread' | 'needsReply' | 'priority' | 'isVip' | 'aiSummary' | 'suggestedReply'>>
  ) => Promise<void>;
  onSendConfirmedReply: (msg: InboxMessage, replyText: string) => Promise<void>;
}

export const UnifiedInbox: React.FC<UnifiedInboxProps> = ({
  profile,
  messages,
  hasGoogleToken,
  onSyncGmail,
  onSyncTelegram,
  onUpdateMessage,
  onSendConfirmedReply,
}) => {
  const isId = profile.language === 'id';
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'important' | 'needs_reply'>('all');
  const [groupBySender, setGroupBySender] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((m) => {
      if (platformFilter !== 'all' && m.platform !== platformFilter) return false;
      if (statusFilter === 'unread' && !m.isUnread) return false;
      if (
        statusFilter === 'important' &&
        m.priority !== 'important' &&
        m.priority !== 'urgent' &&
        m.priority !== 'action_required'
      ) {
        return false;
      }
      if (statusFilter === 'needs_reply' && !m.needsReply) return false;
      if (q) {
        const hay = `${m.senderName} ${m.senderHandle} ${m.subject} ${m.body}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [messages, platformFilter, statusFilter, searchQuery]);

  const groupedSenders = useMemo(() => {
    const map = new Map<string, InboxMessage[]>();
    for (const m of filteredMessages) {
      const key = `${m.senderName} (${PLATFORM_META[m.platform]?.name || m.platform})`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(m);
    }
    return Array.from(map.entries());
  }, [filteredMessages]);

  const selectedMessage = useMemo(
    () => messages.find((m) => m.id === selectedId) || filteredMessages[0] || null,
    [messages, filteredMessages, selectedId]
  );

  const handleSelectMessage = async (m: InboxMessage) => {
    setSelectedId(m.id);
    setReplyDraft(m.suggestedReply || '');
    setConfirmSendOpen(false);
    setFeedback(null);
    if (m.isUnread) {
      await onUpdateMessage(m.id, { isUnread: false });
    }
  };

  const handleAnalyzeWithAi = async (m: InboxMessage) => {
    setAnalyzingId(m.id);
    setFeedback(null);
    try {
      const resp = await authFetch('/api/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          senderName: m.senderName,
          platform: m.platform,
          subject: m.subject,
          body: m.body,
          vipContacts: profile.vipContacts,
          language: profile.language,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI triage failed');

      await onUpdateMessage(m.id, {
        priority: data.priority,
        needsReply: data.needsReply,
        aiSummary: data.aiSummary,
        suggestedReply: data.suggestedReply,
      });
      setReplyDraft(data.suggestedReply || '');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'AI analysis failed');
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      if (hasGoogleToken) {
        await onSyncGmail();
      }
      await onSyncTelegram().catch(() => {});
      setFeedback(
        hasGoogleToken
          ? isId
            ? 'Sinkronisasi pesan selesai.'
            : 'Inbox sync completed.'
          : isId
            ? 'Hubungkan Gmail di halaman Social Media Connection atau aktifkan webhook untuk menarik pesan baru.'
            : 'Connect Gmail in Social Media Connection or configure a channel webhook to pull messages.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleConfirmSend = async () => {
    if (!selectedMessage || !replyDraft.trim()) return;
    setSending(true);
    setFeedback(null);
    try {
      await onSendConfirmedReply(selectedMessage, replyDraft.trim());
      setConfirmSendOpen(false);
      setFeedback(isId ? 'Balasan berhasil diproses dan dicatat.' : 'Reply confirmed and sent.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to send reply');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5 flex flex-col lg:h-[calc(100vh-7.5rem)]">
      {/* Top Controls */}
      <div className="holo-panel rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isId ? 'Cari nama pengirim atau kata kunci...' : 'Search sender name or keyword...'}
            className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl pl-10 pr-4 py-2 text-sm text-[#F0F6FC] placeholder-[#64748B] outline-none transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as 'all' | PlatformId)}
            className="holo-subsurface rounded-xl px-3 py-2 text-xs text-[#F0F6FC] outline-none"
          >
            <option value="all">{isId ? 'Semua Platform' : 'All Platforms'}</option>
            {(Object.keys(PLATFORM_META) as PlatformId[]).map((p) => (
              <option key={p} value={p}>
                {PLATFORM_META[p].name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 holo-subsurface rounded-xl">
            {(['all', 'unread', 'important', 'needs_reply'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab
                    ? 'bg-[#38BDF8] text-[#040711] font-semibold'
                    : 'text-[#94A3B8] hover:text-[#F0F6FC]'
                }`}
              >
                {tab === 'all'
                  ? isId ? 'Semua' : 'All'
                  : tab === 'unread'
                    ? isId ? 'Belum Dibaca' : 'Unread'
                    : tab === 'important'
                      ? isId ? 'Penting' : 'Important'
                      : isId ? 'Perlu Balas' : 'Needs Reply'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setGroupBySender((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              groupBySender
                ? 'bg-[#38BDF8]/15 border-[#38BDF8]/45 text-[#7DD3FC]'
                : 'holo-subsurface text-[#94A3B8] hover:text-[#F0F6FC]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{isId ? 'Kelompok Pengirim' : 'Group Sender'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSyncAll()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl holo-btn-primary text-xs whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{isId ? 'Sinkronkan' : 'Sync Now'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-3 rounded-xl holo-panel text-xs text-[#BAE6FD] shrink-0">
          {feedback}
        </div>
      )}

      {/* Split Master-Detail Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 min-h-[540px] lg:min-h-0">
        {/* Message List */}
        <div className="lg:col-span-5 holo-panel rounded-2xl overflow-hidden flex flex-col min-h-0">
          <div className="px-5 py-3.5 border-b border-[#38BDF8]/15 bg-[#060B18]/65 flex items-center justify-between text-xs text-[#94A3B8]">
            <span>{filteredMessages.length} {isId ? 'pesan ditemukan' : 'messages'}</span>
            <span className="text-[#7DD3FC]">{messages.filter((m) => m.isUnread).length} {isId ? 'belum dibaca' : 'unread'}</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#38BDF8]/10">
            {filteredMessages.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                {isId
                  ? 'Tidak ada pesan yang cocok atau belum ada saluran yang tersinkron.'
                  : 'No matching messages found or no connected channel has synced messages yet.'}
              </div>
            ) : groupBySender ? (
              groupedSenders.map(([senderKey, items]) => (
                <div key={senderKey} className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#7DD3FC]">
                    <span>{senderKey}</span>
                    <span className="tabular-nums">{items.length}</span>
                  </div>
                  {items.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => void handleSelectMessage(m)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                        selectedMessage?.id === m.id
                          ? 'bg-[#38BDF8]/10 border-[#38BDF8]/45'
                          : 'holo-subsurface hover:border-[#38BDF8]/30'
                      }`}
                    >
                      <p className="text-xs font-medium text-[#F0F6FC] truncate">{m.subject || m.body}</p>
                      <p className="text-xs text-[#64748B] truncate mt-0.5">{m.body}</p>
                    </button>
                  ))}
                </div>
              ))
            ) : (
              filteredMessages.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void handleSelectMessage(m)}
                  className={`w-full text-left p-4 transition-colors flex items-start gap-3 cursor-pointer ${
                    selectedMessage?.id === m.id
                      ? 'bg-[#38BDF8]/10'
                      : 'hover:bg-[#38BDF8]/[0.04]'
                  }`}
                >
                  <div className="mt-1 shrink-0">
                    <PlatformIcon platform={m.platform} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`truncate ${m.isUnread ? 'font-semibold text-[#F0F6FC]' : 'text-[#94A3B8]'}`}>
                        {m.senderName}
                      </span>
                      <span
                        className={`shrink-0 ${
                          m.priority === 'urgent' || m.priority === 'action_required'
                            ? 'text-[#F87171]'
                            : m.priority === 'important'
                              ? 'text-[#38BDF8]'
                              : 'text-[#64748B]'
                        }`}
                      >
                        {m.priority.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#E2E8F0] truncate">{m.subject || '(No Subject)'}</p>
                    <p className="text-xs text-[#64748B] line-clamp-2">{m.body}</p>
                    <div className="flex items-center gap-2 text-xs text-[#64748B]">
                      <span>{PLATFORM_META[m.platform]?.name}</span>
                      {m.isUnread && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#38BDF8]">Unread</span>
                        </>
                      )}
                      {m.isVip && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#2DD4BF]">VIP</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Message Detail & Reply Composer */}
        <div className="lg:col-span-7 holo-panel rounded-2xl p-6 flex flex-col justify-between gap-6 min-h-0">
          {!selectedMessage ? (
            <div className="m-auto text-center space-y-2">
              <MailCheck className="w-8 h-8 text-[#38BDF8]/70 mx-auto" />
              <p className="text-sm text-[#94A3B8]">
                {isId ? 'Pilih pesan untuk membaca detail dan menyusun balasan.' : 'Select a message to inspect details and compose a reply.'}
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-5 overflow-y-auto pr-1">
                <div className="flex items-start justify-between gap-4 border-b border-[#38BDF8]/15 pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                      <PlatformIcon platform={selectedMessage.platform} className="w-4 h-4" />
                      <span>{PLATFORM_META[selectedMessage.platform]?.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedMessage.senderHandle || selectedMessage.senderName}</span>
                    </div>
                    <h3 className="text-lg font-semibold text-[#F0F6FC]">
                      {selectedMessage.subject || selectedMessage.senderName}
                    </h3>
                    <p className="text-xs text-[#64748B] font-mono">{selectedMessage.receivedAt}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleAnalyzeWithAi(selectedMessage)}
                    disabled={analyzingId === selectedMessage.id}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl holo-subsurface hover:border-[#38BDF8]/50 text-xs font-medium text-[#7DD3FC] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {analyzingId === selectedMessage.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{isId ? 'Ringkas & Buat Draf' : 'AI Summarize & Draft'}</span>
                  </button>
                </div>

                {selectedMessage.aiSummary && (
                  <div className="p-4 rounded-xl holo-panel-bright space-y-1">
                    <p className="text-xs font-semibold text-[#7DD3FC]">
                      {isId ? 'Ringkasan AI' : 'AI Summary'}
                    </p>
                    <p className="text-sm text-[#E2E8F0] leading-relaxed">{selectedMessage.aiSummary}</p>
                  </div>
                )}

                <div className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-wrap">
                  {selectedMessage.body}
                </div>
              </div>

              {/* Reply Area with Explicit Confirmation */}
              <div className="space-y-3 pt-4 border-t border-[#38BDF8]/15 shrink-0">
                <label className="block text-xs font-medium text-[#94A3B8]">
                  {isId ? 'Draf Balasan (Memerlukan Persetujuan Sebelum Kirim)' : 'Reply Draft (Requires Confirmation Before Sending)'}
                </label>
                <textarea
                  rows={3}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={isId ? 'Tulis balasan atau klik Ringkas & Buat Draf...' : 'Write your reply or click AI Summarize & Draft...'}
                  className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl p-3 text-sm text-[#F0F6FC] placeholder-[#64748B] outline-none"
                />

                {!confirmSendOpen ? (
                  <div className="flex items-center justify-end gap-3">
                    <button
                      type="button"
                      disabled={!replyDraft.trim()}
                      onClick={() => setConfirmSendOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 holo-btn-primary text-xs rounded-xl disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isId ? 'Tinjau & Kirim Balasan' : 'Review & Send Reply'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl holo-panel-bright flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-[#F0F6FC]">
                      {isId
                        ? `Konfirmasi kirim balasan ke ${selectedMessage.senderName} via ${PLATFORM_META[selectedMessage.platform]?.name}?`
                        : `Confirm sending this reply to ${selectedMessage.senderName} via ${PLATFORM_META[selectedMessage.platform]?.name}?`}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => void handleConfirmSend()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 holo-btn-primary text-xs rounded-lg cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{sending ? (isId ? 'Mengirim...' : 'Sending...') : isId ? 'Ya, Kirim' : 'Confirm Send'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmSendOpen(false)}
                        className="px-3 py-1.5 holo-subsurface text-xs text-[#94A3B8] hover:text-[#F0F6FC] rounded-lg cursor-pointer"
                      >
                        {isId ? 'Batal' : 'Cancel'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
