import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  COURSE_COLORS,
  DAY_FULL,
  DAY_NAMES,
  formatTime12h,
  timeToMinutes,
} from '../lib/academic';
import type { Course, ScheduleSlot } from '../types';

interface ScheduleViewProps {
  courses: Course[];
  schedule: ScheduleSlot[];
  onSaveSlot: (
    data: Omit<ScheduleSlot, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDeleteSlot: (slotId: string) => Promise<void>;
}

const ORDERED_DAYS = [1, 2, 3, 4, 5, 6, 0]; // Mon -> Sun

export function ScheduleView({
  courses,
  schedule,
  onSaveSlot,
  onDeleteSlot,
}: ScheduleViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [courseId, setCourseId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [room, setRoom] = useState('');
  const [label, setLabel] = useState('Lecture');
  const [saving, setSaving] = useState(false);

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const todayDow = new Date().getDay();

  const openNew = (day = 1) => {
    const first = courses[0];
    setCourseId(first?.id ?? '');
    setDayOfWeek(day);
    setStartTime('09:00');
    setEndTime('10:30');
    setRoom(first?.room ?? '');
    setLabel('Lecture');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseId) return;
    setSaving(true);
    try {
      await onSaveSlot({ courseId, dayOfWeek, startTime, endTime, room, label });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Weekly Timetable · {schedule.length} {schedule.length === 1 ? 'session' : 'sessions'}
          </p>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-1">
            Weekly Class Schedule
          </h2>
        </div>

        <button
          type="button"
          disabled={courses.length === 0}
          onClick={() => openNew(todayDow)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add class block
        </button>
      </div>

      {courses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E151B] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Add at least one course in Courses before scheduling weekly class meetings.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 xl:grid-cols-7 gap-3">
          {ORDERED_DAYS.map((dow) => {
            const isToday = dow === todayDow;
            const slots = schedule
              .filter((s) => s.dayOfWeek === dow)
              .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

            return (
              <div
                key={dow}
                className={`rounded-xl border flex flex-col min-h-[220px] ${
                  isToday
                    ? 'border-teal-400/70 dark:border-teal-500/60 bg-teal-50/40 dark:bg-teal-950/15'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B]'
                }`}
              >
                <div className="px-3.5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <p
                      className={`font-display text-sm font-semibold ${
                        isToday
                          ? 'text-teal-700 dark:text-teal-300'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {DAY_NAMES[dow]}
                    </p>
                    {isToday && (
                      <p className="text-[10px] font-medium text-teal-600 dark:text-teal-400">
                        Today
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openNew(dow)}
                    aria-label={`Add class on ${DAY_FULL[dow]}`}
                    className="p-1 rounded-md text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-2.5 space-y-2 flex-1">
                  {slots.length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-slate-600 text-center pt-6">
                      Free
                    </p>
                  ) : (
                    slots.map((slot) => {
                      const course = courseMap.get(slot.courseId);
                      const palette = course ? COURSE_COLORS[course.color] : COURSE_COLORS.indigo;
                      return (
                        <div
                          key={slot.id}
                          className={`group rounded-lg border ${palette.border} ${palette.softBg} p-2.5 space-y-1 relative`}
                        >
                          <button
                            type="button"
                            onClick={() => void onDeleteSlot(slot.id)}
                            aria-label="Remove class block"
                            className="absolute top-1.5 right-1.5 p-1 rounded opacity-0 group-hover:opacity-100 text-slate-500 hover:text-rose-600 transition-opacity cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                          <p className={`text-xs font-mono font-semibold ${palette.text} pr-4`}>
                            {course?.code ?? 'Class'}
                          </p>
                          <p className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug">
                            {slot.label || 'Lecture'}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                          </p>
                          {(slot.room || course?.room) && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {slot.room || course?.room}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Add class block
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Course</span>
                <select
                  required
                  value={courseId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setCourseId(id);
                    const c = courseMap.get(id);
                    if (c && !room) setRoom(c.room);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Day</span>
                  <select
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    {ORDERED_DAYS.map((d) => (
                      <option key={d} value={d}>
                        {DAY_FULL[d]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Type</span>
                  <input
                    maxLength={60}
                    placeholder="Lecture / Lab"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Start</span>
                  <input
                    required
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">End</span>
                  <input
                    required
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Room</span>
                <input
                  maxLength={80}
                  placeholder="Science Hall 112"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </label>

              <div className="pt-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
