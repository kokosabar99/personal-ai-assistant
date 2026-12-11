import React, { useState } from 'react';
import { Brain, Edit3, Plus, Trash2 } from 'lucide-react';
import type { SmartMemory, UserProfile } from '../types/assistant.ts';

interface AiMemoryViewProps {
  profile: UserProfile;
  memories: SmartMemory[];
  onCreateMemory: (
    mem: Omit<SmartMemory, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateMemory: (
    memId: string,
    patch: Partial<Pick<SmartMemory, 'category' | 'title' | 'content' | 'importance'>>
  ) => Promise<void>;
  onDeleteMemory: (memId: string) => Promise<void>;
}

export const AiMemoryView: React.FC<AiMemoryViewProps> = ({
  profile,
  memories,
  onCreateMemory,
  onUpdateMemory,
  onDeleteMemory,
}) => {
  const isId = profile.language === 'id';
  const [filterCat, setFilterCat] = useState<'all' | SmartMemory['category']>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<SmartMemory['category']>('preference');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [importance, setImportance] = useState<SmartMemory['importance']>('normal');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    if (editingId) {
      await onUpdateMemory(editingId, {
        category,
        title: title.trim(),
        content: content.trim(),
        importance,
      });
      setEditingId(null);
    } else {
      await onCreateMemory({
        category,
        title: title.trim(),
        content: content.trim(),
        importance,
      });
    }

    setTitle('');
    setContent('');
    setImportance('normal');
  };

  const startEdit = (m: SmartMemory) => {
    setEditingId(m.id);
    setCategory(m.category);
    setTitle(m.title);
    setContent(m.content);
    setImportance(m.importance);
  };

  const visible = memories.filter((m) => (filterCat === 'all' ? true : m.category === filterCat));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="lg:col-span-4 holo-panel rounded-2xl p-6 space-y-4 h-fit"
      >
        <div className="flex items-center gap-2 text-[#38BDF8]">
          <Brain className="w-4 h-4" />
          <h2 className="text-base font-semibold text-[#F0F6FC]">
            {editingId
              ? isId ? 'Edit Memori AI' : 'Edit Smart Memory'
              : isId ? 'Simpan ke Smart Memory' : 'Add Smart Memory'}
          </h2>
        </div>

        <p className="text-xs text-[#94A3B8]">
          {isId
            ? 'Informasi yang Anda izinkan di sini digunakan oleh AI untuk menjawab lebih relevan dan personal.'
            : 'Permitted facts stored here are automatically injected into your AI Assistant context.'}
        </p>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Kategori' : 'Category'}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SmartMemory['category'])}
                className="w-full holo-subsurface rounded-xl px-3 py-2 text-xs text-[#F0F6FC] outline-none"
              >
                <option value="preference">{isId ? 'Preferensi' : 'Preference'}</option>
                <option value="routine">{isId ? 'Jadwal Rutin' : 'Routine'}</option>
                <option value="contact">{isId ? 'Kontak Penting' : 'Key Contact'}</option>
                <option value="work">{isId ? 'Pekerjaan' : 'Work'}</option>
                <option value="note">{isId ? 'Catatan Pribadi' : 'Personal Note'}</option>
                <option value="goal">{isId ? 'Target & Rencana' : 'Goal & Plan'}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Prioritas' : 'Importance'}</label>
              <select
                value={importance}
                onChange={(e) => setImportance(e.target.value as SmartMemory['importance'])}
                className="w-full holo-subsurface rounded-xl px-3 py-2 text-xs text-[#F0F6FC] outline-none"
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Judul Memori' : 'Memory Title'}</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isId ? 'Preferensi jadwal meeting' : 'Preferred meeting hours'}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Detail Informasi' : 'Memory Content'}</label>
            <textarea
              rows={4}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={isId ? 'Saya lebih suka meeting dilakukan antara jam 09.00 - 15.00 WIB.' : 'Prefer client meetings between 09:00 and 15:00.'}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl p-3 text-sm text-[#F0F6FC] outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 holo-btn-primary text-sm rounded-xl cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{editingId ? (isId ? 'Perbarui' : 'Update') : isId ? 'Simpan Memori' : 'Save Memory'}</span>
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setTitle('');
                setContent('');
              }}
              className="px-3 py-2.5 holo-subsurface text-xs text-[#94A3B8] hover:text-[#F0F6FC] rounded-xl cursor-pointer"
            >
              {isId ? 'Batal' : 'Cancel'}
            </button>
          )}
        </div>
      </form>

      <div className="lg:col-span-8 holo-panel rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-[#38BDF8]/15 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 holo-subsurface rounded-xl">
            {(['all', 'preference', 'routine', 'contact', 'work', 'note', 'goal'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  filterCat === cat ? 'bg-[#38BDF8] text-[#040711] font-semibold' : 'text-[#94A3B8] hover:text-[#F0F6FC]'
                }`}
              >
                {cat === 'all' ? (isId ? 'Semua' : 'All') : cat}
              </button>
            ))}
          </div>
          <span className="text-xs font-mono text-[#7DD3FC] tabular-nums">{visible.length}</span>
        </div>

        <div className="divide-y divide-[#38BDF8]/10">
          {visible.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#64748B]">
              {isId
                ? 'Belum ada memori tersimpan. Anda bisa menambahkannya di sini atau meminta AI mengingat sesuatu lewat chat.'
                : 'No memories saved yet. Add one here or ask the AI Assistant to remember preferences for you.'}
            </div>
          ) : (
            visible.map((m) => (
              <div key={m.id} className="p-5 flex items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                    <span className="text-[#38BDF8] font-medium">{m.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{m.importance}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#F0F6FC]">{m.title}</h3>
                  <p className="text-sm text-[#94A3B8] leading-relaxed">{m.content}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(m)}
                    className="p-1.5 text-[#94A3B8] hover:text-[#38BDF8] cursor-pointer"
                    aria-label="Edit memory"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteMemory(m.id)}
                    className="p-1.5 text-[#64748B] hover:text-[#F87171] cursor-pointer"
                    aria-label="Delete memory"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
