import { Capacitor } from '@capacitor/core';
import { configuredBackend, saveBackend } from '../lib/mobileNetwork.ts';
import React, { useState } from 'react';
import { LogOut, Save, ShieldCheck, Trash2 } from 'lucide-react';
import type { AuditLog, UserPrivateInfo, UserProfile } from '../types/assistant.ts';

interface SettingsViewProps {
  profile: UserProfile;
  privateInfo: UserPrivateInfo | null;
  auditLogs: AuditLog[];
  onSaveProfile: (patch: Partial<UserProfile>, phoneNumber: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onDeleteAllData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  privateInfo,
  auditLogs,
  onSaveProfile,
  onSignOut,
  onDeleteAllData,
}) => {
  const isId = profile.language === 'id';
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [assistantName, setAssistantName] = useState(profile.assistantName || 'PERSONAL AI ASSISTANT');
  const [preferredCallName, setPreferredCallName] = useState(profile.preferredCallName || profile.displayName);
  const [phoneNumber, setPhoneNumber] = useState(privateInfo?.phoneNumber || '');
  const [language, setLanguage] = useState<'id' | 'en'>(profile.language);
  const [voiceName, setVoiceName] = useState<UserProfile['voiceName']>(profile.voiceName);
  const [assistantOnline, setAssistantOnline] = useState(profile.assistantOnline);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(profile.quietHoursEnabled);
  const [quietHoursStart, setQuietHoursStart] = useState(profile.quietHoursStart);
  const [quietHoursEnd, setQuietHoursEnd] = useState(profile.quietHoursEnd);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [backend, setBackend] = useState(configuredBackend);
  const [backendError, setBackendError] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await onSaveProfile(
        {
          displayName: displayName.trim() || profile.displayName,
          assistantName: assistantName.trim() || 'PERSONAL AI ASSISTANT',
          preferredCallName: preferredCallName.trim() || displayName.trim() || profile.displayName,
          language,
          voiceName,
          assistantOnline,
          quietHoursEnabled,
          quietHoursStart,
          quietHoursEnd,
        },
        phoneNumber.trim()
      );
      setSavedMsg(isId ? 'Pengaturan berhasil disimpan.' : 'Settings saved securely.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="lg:col-span-7 holo-panel rounded-2xl p-6 space-y-5"
      >
        <div>
          <h2 className="text-base font-semibold text-[#F0F6FC]">
            {isId ? 'Pengaturan Profil & Asisten AI' : 'Profile & AI Assistant Preferences'}
          </h2>
          <p className="text-xs text-[#94A3B8]">
            {isId
              ? 'Sesuaikan bahasa, suara asisten, jam tenang panggilan, dan profil Anda.'
              : 'Configure language, AI voice persona, call quiet hours, and profile details.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">
              {isId ? 'Nama Tampilan Anda' : 'Your Display Name'}
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">
              {isId ? 'Panggilan Untuk Anda (Misal: Bos, Pak Faisal)' : 'How AI Should Call You'}
            </label>
            <input
              type="text"
              maxLength={60}
              value={preferredCallName}
              onChange={(e) => setPreferredCallName(e.target.value)}
              placeholder={isId ? 'Contoh: Bos, Tuan, Pak/Bu...' : 'e.g. Boss, Chief, Alex...'}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">
              {isId ? 'Nama Asisten AI Anda' : 'AI Assistant Name'}
            </label>
            <input
              type="text"
              maxLength={60}
              value={assistantName}
              onChange={(e) => setAssistantName(e.target.value)}
              placeholder="Contoh: Jarvis, Nova, Aura..."
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Email Akun (PII Terisolasi)' : 'Account Email'}</label>
            <input
              type="text"
              disabled
              value={privateInfo?.email || ''}
              className="w-full holo-subsurface opacity-60 rounded-xl px-3.5 py-2 text-sm text-[#64748B] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Nomor Telepon Smart Call' : 'Phone Number (Smart AI Call)'}</label>
            <input
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+6281234567890"
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm font-mono text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Bahasa Utama' : 'Primary Language'}</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'id' | 'en')}
              className="w-full holo-subsurface rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            >
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Suara Asisten (TTS)' : 'Assistant Voice (TTS)'}</label>
            <select
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value as UserProfile['voiceName'])}
              className="w-full holo-subsurface rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            >
              <option value="Kore">Kore (Warm Executive)</option>
              <option value="Puck">Puck (Crisp &amp; Bright)</option>
              <option value="Charon">Charon (Deep &amp; Calm)</option>
              <option value="Fenrir">Fenrir (Authoritative)</option>
              <option value="Zephyr">Zephyr (Smooth Conversational)</option>
            </select>
          </div>

          <div className="flex items-end">
            <label className="w-full flex items-center justify-between px-3.5 py-2 holo-subsurface rounded-xl text-sm text-[#F0F6FC] cursor-pointer">
              <span>{isId ? 'Status AI Assistant Online' : 'AI Assistant Online'}</span>
              <input
                type="checkbox"
                checked={assistantOnline}
                onChange={(e) => setAssistantOnline(e.target.checked)}
                className="accent-[#38BDF8]"
              />
            </label>
          </div>
        </div>

        {/* Quiet Hours */}
        <div className="p-4 holo-subsurface rounded-xl space-y-3">
          <label className="flex items-center justify-between text-sm text-[#F0F6FC] cursor-pointer">
            <span>{isId ? 'Aktifkan Jam Tenang (Tidak Mengganggu Istirahat)' : 'Enable Quiet Hours'}</span>
            <input
              type="checkbox"
              checked={quietHoursEnabled}
              onChange={(e) => setQuietHoursEnabled(e.target.checked)}
              className="accent-[#38BDF8]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Mulai' : 'Start'}</label>
              <input
                type="time"
                value={quietHoursStart}
                onChange={(e) => setQuietHoursStart(e.target.value)}
                className="w-full holo-panel rounded-xl px-3 py-1.5 text-xs font-mono text-[#F0F6FC]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Selesai' : 'End'}</label>
              <input
                type="time"
                value={quietHoursEnd}
                onChange={(e) => setQuietHoursEnd(e.target.value)}
                className="w-full holo-panel rounded-xl px-3 py-1.5 text-xs font-mono text-[#F0F6FC]"
              />
            </div>
          </div>
        </div>

        {savedMsg && <p className="text-xs text-[#5EEAD4]">{savedMsg}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 holo-btn-primary text-sm rounded-xl cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? (isId ? 'Menyimpan...' : 'Saving...') : isId ? 'Simpan Pengaturan' : 'Save Settings'}</span>
          </button>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-2 px-4 py-2.5 holo-subsurface text-xs font-medium text-[#E2E8F0] hover:border-[#38BDF8]/50 rounded-xl cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-[#38BDF8]" />
            <span>{isId ? 'Keluar Sesi' : 'Sign Out'}</span>
          </button>
        </div>
      </form>

      {/* Security Audit Log & Data Deletion */}
      <div className="lg:col-span-5 space-y-6">
        {Capacitor.isNativePlatform() && (
          <form
            className="holo-panel rounded-2xl p-6 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              try {
                saveBackend(backend);
                window.location.reload();
              } catch {
                setBackendError(true);
              }
            }}
          >
            <label htmlFor="backend-origin" className="block text-sm text-[#F0F6FC]">URL Backend HTTPS</label>
            <input
              id="backend-origin"
              type="url"
              required
              value={backend}
              onChange={(event) => {
                setBackend(event.target.value);
                setBackendError(false);
              }}
              placeholder="https://assistant.example.com"
              className="holo-subsurface w-full rounded-lg px-3 py-2 text-sm text-[#F0F6FC]"
            />
            {backendError && <p role="alert" className="text-xs text-[#FCA5A5]">
              {isId ? 'Masukkan alamat HTTPS tanpa path.' : 'Enter an HTTPS origin without a path.'}
            </p>}
            <button type="submit" className="holo-btn-primary rounded-xl px-4 py-2 text-xs">
              {isId ? 'Simpan URL Backend' : 'Save Backend URL'}
            </button>
          </form>
        )}
        <div className="holo-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#38BDF8]">
            <ShieldCheck className="w-4 h-4" />
            <h3 className="text-base font-semibold text-[#F0F6FC]">
              {isId ? 'Audit Log Aktivitas & Keamanan' : 'Security & Permission Audit Log'}
            </h3>
          </div>

          <div className="divide-y divide-[#38BDF8]/10 max-h-64 overflow-y-auto">
            {auditLogs.length === 0 ? (
              <p className="text-xs text-[#64748B] py-4">{isId ? 'Belum ada catatan aktivitas.' : 'No audit logs yet.'}</p>
            ) : (
              auditLogs.slice(0, 15).map((log) => (
                <div key={log.id} className="py-2.5 space-y-0.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[#38BDF8]">{log.action}</span>
                    <span className="text-[#64748B] truncate">{log.target}</span>
                  </div>
                  {log.detail && <p className="text-[#94A3B8]">{log.detail}</p>}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="holo-panel border-[#DC2626]/40 rounded-2xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-[#F87171]">
            {isId ? 'Penghapusan Data Pengguna' : 'Delete Personal Workspace Data'}
          </h3>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            {isId
              ? 'Menghapus seluruh percakapan, memori, tugas, jadwal, pengingat, dan konfigurasi integrasi Anda secara permanen. Ketik DELETE untuk konfirmasi.'
              : 'Permanently delete your conversations, memories, tasks, events, call reminders, and integration settings. Type DELETE to confirm.'}
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="DELETE"
              className="flex-1 holo-subsurface rounded-xl px-3 py-2 text-xs font-mono text-[#F0F6FC] outline-none"
            />
            <button
              type="button"
              disabled={deleteConfirm !== 'DELETE'}
              onClick={() => void onDeleteAllData()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#DC2626] text-white text-xs font-semibold rounded-xl disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isId ? 'Hapus Data' : 'Delete Data'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
