import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, MapPin, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { ScheduleEvent, UserProfile } from '../types/assistant.ts';

interface CalendarScheduleProps {
  profile: UserProfile;
  events: ScheduleEvent[];
  hasGoogleToken: boolean;
  onSyncGoogleCalendar: () => Promise<void>;
  onCreateEvent: (
    evt: Omit<ScheduleEvent, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    pushToGoogle: boolean
  ) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
}

export const CalendarSchedule: React.FC<CalendarScheduleProps> = ({
  profile,
  events,
  hasGoogleToken,
  onSyncGoogleCalendar,
  onCreateEvent,
  onDeleteEvent,
}) => {
  const isId = profile.language === 'id';
  const [viewMode, setViewMode] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [syncing, setSyncing] = useState(false);

  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState(() => {
    const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [endTime, setEndTime] = useState(() => {
    const d = new Date(Date.now() + 3 * 60 * 60 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [location, setLocation] = useState('');
  const [attendeesText, setAttendeesText] = useState('');
  const [reminderMinutes, setReminderMinutes] = useState(30);
  const [pushToGoogle, setPushToGoogle] = useState(false);

  const filteredEvents = useMemo(() => {
    const now = Date.now();
    const horizonMs =
      viewMode === 'daily'
        ? 24 * 60 * 60 * 1000
        : viewMode === 'weekly'
          ? 7 * 24 * 60 * 60 * 1000
          : 31 * 24 * 60 * 60 * 1000;

    return [...events]
      .filter((e) => {
        const t = new Date(e.startTime).getTime();
        return Number.isNaN(t) || (t >= now - 12 * 3600000 && t <= now + horizonMs);
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [events, viewMode]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreateEvent(
      {
        title: title.trim(),
        description: '',
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        location: location.trim(),
        attendees: attendeesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        reminderMinutes,
        source: pushToGoogle && hasGoogleToken ? 'google_calendar' : 'local',
        googleEventId: '',
      },
      pushToGoogle && hasGoogleToken
    );
    setTitle('');
    setLocation('');
    setAttendeesText('');
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncGoogleCalendar();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="lg:col-span-4 holo-panel rounded-2xl p-6 space-y-4 h-fit"
      >
        <h2 className="text-base font-semibold text-[#F0F6FC]">
          {isId ? 'Buat Jadwal / Meeting Baru' : 'New Schedule Event'}
        </h2>

        <div className="space-y-3">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">
              {isId ? 'Judul Acara' : 'Event Title'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isId ? 'Meeting dengan Budi' : 'Client Strategy Sync'}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Mulai' : 'Start Time'}</label>
            <input
              type="datetime-local"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3 py-2 text-xs font-mono text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Selesai' : 'End Time'}</label>
            <input
              type="datetime-local"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3 py-2 text-xs font-mono text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Lokasi / Link' : 'Location / Link'}</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Google Meet / Ruang Meeting A"
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">
              {isId ? 'Peserta (pisahkan koma)' : 'Attendees (comma-separated)'}
            </label>
            <input
              type="text"
              value={attendeesText}
              onChange={(e) => setAttendeesText(e.target.value)}
              placeholder="Budi, Andi"
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">
              {isId ? 'Pengingat (menit sebelumnya)' : 'Reminder (minutes before)'}
            </label>
            <select
              value={reminderMinutes}
              onChange={(e) => setReminderMinutes(Number(e.target.value))}
              className="w-full holo-subsurface rounded-xl px-3 py-2 text-xs text-[#F0F6FC] outline-none"
            >
              <option value={10}>10 min</option>
              <option value={15}>15 min</option>
              <option value={30}>30 min</option>
              <option value={60}>60 min</option>
            </select>
          </div>

          {hasGoogleToken && (
            <label className="flex items-center gap-2 text-xs text-[#E2E8F0] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={pushToGoogle}
                onChange={(e) => setPushToGoogle(e.target.checked)}
                className="accent-[#38BDF8]"
              />
              <span>{isId ? 'Tambahkan juga ke Google Calendar' : 'Also add to Google Calendar'}</span>
            </label>
          )}
        </div>

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 holo-btn-primary text-sm rounded-xl cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isId ? 'Simpan Jadwal' : 'Add to Schedule'}</span>
        </button>
      </form>

      <div className="lg:col-span-8 holo-panel rounded-2xl overflow-hidden flex flex-col">
        <div className="p-5 border-b border-[#38BDF8]/15 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 holo-subsurface rounded-xl">
            {(['daily', 'weekly', 'monthly'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  viewMode === m ? 'bg-[#38BDF8] text-[#040711] font-semibold' : 'text-[#94A3B8] hover:text-[#F0F6FC]'
                }`}
              >
                {m === 'daily'
                  ? isId ? 'Harian' : 'Daily'
                  : m === 'weekly'
                    ? isId ? 'Mingguan' : 'Weekly'
                    : isId ? 'Bulanan' : 'Monthly'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleSync()}
            disabled={syncing || !hasGoogleToken}
            className="inline-flex items-center gap-1.5 px-3 py-2 holo-subsurface hover:border-[#38BDF8]/50 rounded-xl text-xs text-[#F0F6FC] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#38BDF8] ${syncing ? 'animate-spin' : ''}`} />
            <span>{isId ? 'Sinkron Google Calendar' : 'Sync Google Calendar'}</span>
          </button>
        </div>

        <div className="divide-y divide-[#38BDF8]/10">
          {filteredEvents.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <CalendarIcon className="w-7 h-7 text-[#38BDF8]/60 mx-auto" />
              <p className="text-sm text-[#94A3B8]">
                {isId ? 'Tidak ada agenda pada rentang waktu ini.' : 'No scheduled events in this timeframe.'}
              </p>
            </div>
          ) : (
            filteredEvents.map((evt) => (
              <div key={evt.id} className="p-5 flex items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                    <span className="font-mono text-[#38BDF8]">
                      {new Date(evt.startTime).toLocaleString()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{evt.source === 'google_calendar' ? 'Google Calendar' : 'Assistant Agenda'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{evt.reminderMinutes}m alert</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#F0F6FC]">{evt.title}</h3>
                  {(evt.location || (evt.attendees && evt.attendees.length > 0)) && (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
                      {evt.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#38BDF8]/70" />
                          {evt.location}
                        </span>
                      )}
                      {evt.attendees && evt.attendees.length > 0 && (
                        <span>{evt.attendees.join(', ')}</span>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void onDeleteEvent(evt.id)}
                  className="p-1.5 text-[#64748B] hover:text-[#F87171] cursor-pointer shrink-0"
                  aria-label="Delete event"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
