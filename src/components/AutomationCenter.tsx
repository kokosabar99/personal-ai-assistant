import React, { useState } from 'react';
import { Play, Plus, Power, Trash2, Zap } from 'lucide-react';
import type { AutomationRule, UserProfile } from '../types/assistant.ts';

interface AutomationCenterProps {
  profile: UserProfile;
  automations: AutomationRule[];
  onCreateAutomation: (
    rule: Omit<AutomationRule, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateAutomation: (
    ruleId: string,
    patch: Partial<Pick<AutomationRule, 'enabled' | 'runCount' | 'name' | 'triggerType' | 'conditionText' | 'actionText' | 'scheduleTime'>>
  ) => Promise<void>;
  onRunAutomationNow: (rule: AutomationRule) => Promise<void>;
  onDeleteAutomation: (ruleId: string) => Promise<void>;
}

export const AutomationCenter: React.FC<AutomationCenterProps> = ({
  profile,
  automations,
  onCreateAutomation,
  onUpdateAutomation,
  onRunAutomationNow,
  onDeleteAutomation,
}) => {
  const isId = profile.language === 'id';
  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState<AutomationRule['triggerType']>('vip_message');
  const [conditionText, setConditionText] = useState('');
  const [actionText, setActionText] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [editingRule, setEditingRule] = useState<AutomationRule | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !conditionText.trim() || !actionText.trim()) return;

    if (editingRule) {
      await onUpdateAutomation(editingRule.id, {
        name: name.trim(),
        triggerType,
        conditionText: conditionText.trim(),
        actionText: actionText.trim(),
        scheduleTime: scheduleTime.trim(),
      });
      setEditingRule(null);
    } else {
      await onCreateAutomation({
        name: name.trim(),
        triggerType,
        conditionText: conditionText.trim(),
        actionText: actionText.trim(),
        scheduleTime: scheduleTime.trim(),
        enabled: true,
        runCount: 0,
      });
    }

    setName('');
    setConditionText('');
    setActionText('');
    setScheduleTime('');
  };

  const startEdit = (rule: AutomationRule) => {
    setEditingRule(rule);
    setName(rule.name);
    setTriggerType(rule.triggerType);
    setConditionText(rule.conditionText);
    setActionText(rule.actionText);
    setScheduleTime(rule.scheduleTime || '');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="lg:col-span-4 holo-panel rounded-2xl p-6 space-y-4 h-fit"
      >
        <div className="flex items-center gap-2 text-[#38BDF8]">
          <Zap className="w-4 h-4" />
          <h2 className="text-base font-semibold text-[#F0F6FC]">
            {editingRule
              ? isId ? 'Edit Otomatisasi' : 'Edit Automation'
              : isId ? 'Buat Otomatisasi Baru' : 'New Automation Rule'}
          </h2>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Nama Aturan' : 'Rule Name'}</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isId ? 'Ringkasan Pagi 07:00' : 'Morning Agenda Digest'}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Jenis Pemicu' : 'Trigger Type'}</label>
            <select
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value as AutomationRule['triggerType'])}
              className="w-full holo-subsurface rounded-xl px-3 py-2 text-xs text-[#F0F6FC] outline-none"
            >
              <option value="vip_message">VIP Contact Message</option>
              <option value="urgent_keyword">Urgent Keyword Match</option>
              <option value="morning_brief">Scheduled Morning Brief</option>
              <option value="evening_report">Scheduled Evening Report</option>
              <option value="meeting_reminder">Meeting 30m Reminder</option>
              <option value="unreplied_followup">Unreplied Message Follow-Up</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Kondisi (IF)' : 'Condition (IF)'}</label>
            <textarea
              rows={2}
              required
              value={conditionText}
              onChange={(e) => setConditionText(e.target.value)}
              placeholder={isId ? 'Jika ada email dengan kata urgent...' : 'If incoming message contains urgent...'}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl p-3 text-xs text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Tindakan (THEN)' : 'Action (THEN)'}</label>
            <textarea
              rows={2}
              required
              value={actionText}
              onChange={(e) => setActionText(e.target.value)}
              placeholder={isId ? 'Tandai penting dan kirim notifikasi prioritas' : 'Mark urgent and trigger notification'}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl p-3 text-xs text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Jam Jadwal (Opsional)' : 'Schedule Time (Optional)'}</label>
            <input
              type="time"
              value={scheduleTime}
              onChange={(e) => setScheduleTime(e.target.value)}
              className="w-full holo-subsurface rounded-xl px-3 py-2 text-xs font-mono text-[#F0F6FC] outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 holo-btn-primary text-sm rounded-xl cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{editingRule ? (isId ? 'Perbarui' : 'Update') : isId ? 'Simpan Aturan' : 'Save Rule'}</span>
          </button>
          {editingRule && (
            <button
              type="button"
              onClick={() => {
                setEditingRule(null);
                setName('');
                setConditionText('');
                setActionText('');
                setScheduleTime('');
              }}
              className="px-3 py-2.5 holo-subsurface text-xs text-[#94A3B8] hover:text-[#F0F6FC] rounded-xl cursor-pointer"
            >
              {isId ? 'Batal' : 'Cancel'}
            </button>
          )}
        </div>
      </form>

      <div className="lg:col-span-8 space-y-4">
        {automations.map((rule) => (
          <div
            key={rule.id}
            className="holo-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <span className={rule.enabled ? 'text-[#5EEAD4] font-semibold' : 'text-[#64748B] font-semibold'}>
                  {rule.enabled ? 'ON' : 'OFF'}
                </span>
                <span aria-hidden="true" className="text-[#475569]">·</span>
                <span className="text-[#94A3B8]">{rule.triggerType}</span>
                {rule.scheduleTime && (
                  <>
                    <span aria-hidden="true" className="text-[#475569]">·</span>
                    <span className="font-mono text-[#38BDF8]">{rule.scheduleTime}</span>
                  </>
                )}
                <span aria-hidden="true" className="text-[#475569]">·</span>
                <span className="font-mono text-[#64748B] tabular-nums">{rule.runCount} runs</span>
              </div>
              <h3 className="text-base font-semibold text-[#F0F6FC]">{rule.name}</h3>
              <p className="text-xs text-[#94A3B8]">
                <span className="text-[#64748B]">IF:</span> {rule.conditionText}
              </p>
              <p className="text-xs text-[#E2E8F0]">
                <span className="text-[#38BDF8]">THEN:</span> {rule.actionText}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void onRunAutomationNow(rule)}
                className="inline-flex items-center gap-1 px-3 py-1.5 holo-subsurface hover:border-[#38BDF8]/50 rounded-xl text-xs text-[#7DD3FC] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isId ? 'Jalankan' : 'Run'}</span>
              </button>
              <button
                type="button"
                onClick={() => startEdit(rule)}
                className="px-3 py-1.5 holo-subsurface hover:border-[#38BDF8]/40 rounded-xl text-xs text-[#E2E8F0] cursor-pointer"
              >
                {isId ? 'Edit' : 'Edit'}
              </button>
              <button
                type="button"
                onClick={() => void onUpdateAutomation(rule.id, { enabled: !rule.enabled })}
                className={`p-2 rounded-xl border cursor-pointer ${
                  rule.enabled
                    ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/40 text-[#5EEAD4]'
                    : 'holo-subsurface text-[#64748B]'
                }`}
                aria-label="Toggle automation"
              >
                <Power className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void onDeleteAutomation(rule.id)}
                className="p-2 text-[#64748B] hover:text-[#F87171] cursor-pointer"
                aria-label="Delete automation"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
