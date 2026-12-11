import React, { useState } from 'react';
import { CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import type { TaskItem, UserProfile } from '../types/assistant.ts';

interface TaskManagementProps {
  profile: UserProfile;
  tasks: TaskItem[];
  onCreateTask: (task: Omit<TaskItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateStatus: (id: string, status: TaskItem['status']) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}

export const TaskManagement: React.FC<TaskManagementProps> = ({
  profile,
  tasks,
  onCreateTask,
  onUpdateStatus,
  onDeleteTask,
}) => {
  const isId = profile.language === 'id';
  const [filter, setFilter] = useState<'all' | 'task' | 'deadline' | 'note'>('all');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<TaskItem['priority']>('medium');
  const [category, setCategory] = useState<TaskItem['category']>('task');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreateTask({
      title: title.trim(),
      notes: notes.trim(),
      dueDate: dueDate ? new Date(dueDate).toISOString() : '',
      priority,
      category,
      status: 'pending',
    });
    setTitle('');
    setNotes('');
    setDueDate('');
  };

  const visibleTasks = tasks.filter((t) => (filter === 'all' ? true : t.category === filter));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="lg:col-span-4 holo-panel rounded-2xl p-6 space-y-4 h-fit"
      >
        <h2 className="text-base font-semibold text-[#F0F6FC]">
          {isId ? 'Tambah Tugas, Deadline, atau Catatan' : 'Add Task, Deadline, or Note'}
        </h2>

        <div className="space-y-3">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Judul' : 'Title'}</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isId ? 'Finalisasi proposal klien' : 'Finalize Q4 proposal'}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl px-3.5 py-2 text-sm text-[#F0F6FC] outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Kategori' : 'Category'}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskItem['category'])}
                className="w-full holo-subsurface rounded-xl px-3 py-2 text-xs text-[#F0F6FC] outline-none"
              >
                <option value="task">{isId ? 'To-Do' : 'Task'}</option>
                <option value="deadline">{isId ? 'Deadline' : 'Deadline'}</option>
                <option value="note">{isId ? 'Catatan Pribadi' : 'Personal Note'}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Prioritas' : 'Priority'}</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskItem['priority'])}
                className="w-full holo-subsurface rounded-xl px-3 py-2 text-xs text-[#F0F6FC] outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Batas Waktu (Opsional)' : 'Due Date (Optional)'}</label>
            <input
              type="datetime-local"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full holo-subsurface rounded-xl px-3 py-2 text-xs font-mono text-[#F0F6FC] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">{isId ? 'Catatan Detail' : 'Notes'}</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full holo-subsurface focus:border-[#38BDF8]/60 rounded-xl p-3 text-sm text-[#F0F6FC] outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 holo-btn-primary text-sm rounded-xl cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isId ? 'Simpan Item' : 'Save Item'}</span>
        </button>
      </form>

      <div className="lg:col-span-8 holo-panel rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-[#38BDF8]/15 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 holo-subsurface rounded-xl">
            {(['all', 'task', 'deadline', 'note'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  filter === tab ? 'bg-[#38BDF8] text-[#040711] font-semibold' : 'text-[#94A3B8] hover:text-[#F0F6FC]'
                }`}
              >
                {tab === 'all'
                  ? isId ? 'Semua' : 'All'
                  : tab === 'task'
                    ? 'Tasks'
                    : tab === 'deadline'
                      ? 'Deadlines'
                      : isId ? 'Catatan' : 'Notes'}
              </button>
            ))}
          </div>
          <span className="text-xs font-mono text-[#7DD3FC] tabular-nums">
            {tasks.filter((t) => t.status === 'completed').length}/{tasks.length} {isId ? 'selesai' : 'done'}
          </span>
        </div>

        <div className="divide-y divide-[#38BDF8]/10">
          {visibleTasks.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#64748B]">
              {isId ? 'Belum ada tugas atau catatan.' : 'No tasks or notes added yet.'}
            </div>
          ) : (
            visibleTasks.map((t) => {
              const done = t.status === 'completed';
              return (
                <div key={t.id} className="p-5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => void onUpdateStatus(t.id, done ? 'pending' : 'completed')}
                      className="mt-0.5 text-[#38BDF8] cursor-pointer shrink-0"
                    >
                      {done ? <CheckCircle2 className="w-5 h-5 text-[#2DD4BF]" /> : <Circle className="w-5 h-5" />}
                    </button>
                    <div className="space-y-1 min-w-0">
                      <p className={`text-sm font-medium ${done ? 'line-through text-[#64748B]' : 'text-[#F0F6FC]'}`}>
                        {t.title}
                      </p>
                      {t.notes && <p className="text-xs text-[#94A3B8]">{t.notes}</p>}
                      <div className="flex items-center gap-2 text-xs text-[#64748B]">
                        <span>{t.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className={t.priority === 'urgent' ? 'text-[#F87171]' : t.priority === 'high' ? 'text-[#38BDF8]' : ''}>
                          {t.priority}
                        </span>
                        {t.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{new Date(t.dueDate).toLocaleString()}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteTask(t.id)}
                    className="p-1.5 text-[#64748B] hover:text-[#F87171] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
