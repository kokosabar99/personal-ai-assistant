import React, { useState } from 'react';
import { Bell, CheckCheck, Plus, Star, Trash2, X } from 'lucide-react';
import type { PriorityLevel, SmartNotification, UserProfile } from '../types/assistant.ts';

interface SmartNotificationsProps {
  profile: UserProfile;
  notifications: SmartNotification[];
  onMarkRead: (notifId: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDeleteNotification: (notifId: string) => Promise<void>;
  onUpdateVipContacts: (contacts: string[]) => Promise<void>;
}

export const SmartNotifications: React.FC<SmartNotificationsProps> = ({
  profile,
  notifications,
  onMarkRead,
  onMarkAllRead,
  onDeleteNotification,
  onUpdateVipContacts,
}) => {
  const isId = profile.language === 'id';
  const [filter, setFilter] = useState<'all' | PriorityLevel | 'unread'>('all');
  const [newVip, setNewVip] = useState('');

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.isRead;
    if (filter !== 'all' && n.priority !== filter) return false;
    return true;
  });

  const handleAddVip = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newVip.trim();
    if (!trimmed || profile.vipContacts.includes(trimmed)) return;
    await onUpdateVipContacts([...profile.vipContacts, trimmed].slice(0, 25));
    setNewVip('');
  };

  const handleRemoveVip = async (name: string) => {
    await onUpdateVipContacts(profile.vipContacts.filter((c) => c !== name));
  };

  const priorityLabel = (p: PriorityLevel) => {
    if (p === 'urgent') return isId ? 'Mendesak' : 'Urgent';
    if (p === 'action_required') return isId ? 'Perlu Tindakan' : 'Action Required';
    if (p === 'important') return isId ? 'Penting' : 'Important';
    return isId ? 'Biasa' : 'Normal';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Notifications Stream */}
      <div className="lg:col-span-8 holo-panel rounded-2xl overflow-hidden flex flex-col">
        <div className="p-5 border-b border-[#38BDF8]/15 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#F0F6FC]">
              {isId ? 'Sistem Notifikasi Pintar' : 'Smart Notification Center'}
            </h2>
            <p className="text-xs text-[#94A3B8]">
              {isId
                ? 'Klasifikasi otomatis: Biasa · Penting · Mendesak · Perlu Tindakan'
                : 'AI priority classification: Normal · Important · Urgent · Action Required'}
            </p>
          </div>

          {notifications.some((n) => !n.isRead) && (
            <button
              type="button"
              onClick={() => void onMarkAllRead()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 holo-subsurface hover:border-[#38BDF8]/50 rounded-xl text-xs text-[#F0F6FC] cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>{isId ? 'Tandai Semua Dibaca' : 'Mark All Read'}</span>
            </button>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="px-5 py-3 border-b border-[#38BDF8]/15 bg-[#060B18]/65 flex flex-wrap items-center gap-1.5">
          {(['all', 'unread', 'urgent', 'action_required', 'important', 'normal'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === f ? 'bg-[#38BDF8] text-[#040711] font-semibold' : 'text-[#94A3B8] hover:text-[#F0F6FC]'
              }`}
            >
              {f === 'all'
                ? isId ? 'Semua' : 'All'
                : f === 'unread'
                  ? isId ? 'Belum Dibaca' : 'Unread'
                  : priorityLabel(f)}
            </button>
          ))}
        </div>

        <div className="divide-y divide-[#38BDF8]/10">
          {filtered.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <Bell className="w-7 h-7 text-[#38BDF8]/60 mx-auto" />
              <p className="text-sm text-[#94A3B8]">
                {isId ? 'Belum ada notifikasi pada kategori ini.' : 'No notifications in this filter.'}
              </p>
            </div>
          ) : (
            filtered.map((n) => (
              <div
                key={n.id}
                className={`p-5 flex items-start justify-between gap-4 transition-colors ${
                  n.isRead ? 'opacity-70' : 'bg-[#38BDF8]/[0.05]'
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        n.priority === 'urgent' || n.priority === 'action_required'
                          ? 'text-[#F87171]'
                          : n.priority === 'important'
                            ? 'text-[#38BDF8]'
                            : 'text-[#94A3B8]'
                      }`}
                    >
                      {priorityLabel(n.priority)}
                    </span>
                    <span aria-hidden="true" className="text-[#475569]">·</span>
                    <span className="text-[#94A3B8]">{n.sourcePlatform}</span>
                    {!n.isRead && (
                      <>
                        <span aria-hidden="true" className="text-[#475569]">·</span>
                        <span className="text-[#2DD4BF] font-medium">{isId ? 'Baru' : 'New'}</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-medium text-[#F0F6FC]">{n.title}</p>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">{n.summary}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => void onMarkRead(n.id)}
                      className="px-2.5 py-1.5 holo-subsurface hover:border-[#38BDF8]/50 rounded-lg text-xs text-[#E2E8F0] cursor-pointer"
                    >
                      {isId ? 'Dibaca' : 'Read'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void onDeleteNotification(n.id)}
                    className="p-1.5 text-[#64748B] hover:text-[#F87171] cursor-pointer"
                    aria-label="Delete notification"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* VIP Contacts & Priority Rules */}
      <div className="lg:col-span-4 holo-panel rounded-2xl p-6 space-y-5 h-fit">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#38BDF8]">
            <Star className="w-4 h-4" />
            <h3 className="text-base font-semibold text-[#F0F6FC]">
              {isId ? 'Kontak VIP & Prioritas' : 'VIP Contacts & Priority'}
            </h3>
          </div>
          <p className="text-xs text-[#94A3B8]">
            {isId
              ? 'Pesan dari kontak VIP otomatis ditandai prioritas tinggi dan memicu notifikasi segera.'
              : 'Messages from VIP contacts automatically receive high-priority alerts.'}
          </p>
        </div>

        <form onSubmit={(e) => void handleAddVip(e)} className="flex items-center gap-2">
          <input
            type="text"
            value={newVip}
            onChange={(e) => setNewVip(e.target.value)}
            placeholder={isId ? 'Nama atau email VIP...' : 'VIP name or email...'}
            className="flex-1 holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3 py-2 text-xs text-[#F0F6FC] placeholder-[#64748B] outline-none"
          />
          <button
            type="submit"
            className="p-2 holo-btn-primary rounded-xl cursor-pointer"
            aria-label="Add VIP contact"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        <div className="divide-y divide-[#38BDF8]/10">
          {profile.vipContacts.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4">
              {isId ? 'Belum ada kontak VIP.' : 'No VIP contacts added yet.'}
            </p>
          ) : (
            profile.vipContacts.map((vip) => (
              <div key={vip} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-[#E2E8F0] truncate">{vip}</span>
                <button
                  type="button"
                  onClick={() => void handleRemoveVip(vip)}
                  className="text-[#64748B] hover:text-[#F87171] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
