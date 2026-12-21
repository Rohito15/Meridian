import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import {
  DAY_NAMES,
  formatRelativeDue,
  formatShortDate,
  todayISO,
} from '../lib/academic';
import type { Assignment, Course } from '../types';

interface CalendarViewProps {
  courses: Course[];
  assignments: Assignment[];
  onSaveExam: (
    data: Omit<Assignment, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
}

export function CalendarView({
  courses,
  assignments,
  onSaveExam,
}: CalendarViewProps) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [location, setLocation] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('6');
  const [saving, setSaving] = useState(false);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayStr = todayISO();

  const itemsByDate = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const a of assignments) {
      const key = a.dueDate.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(a);
      map.set(key, list);
    }
    return map;
  }, [assignments]);

  const cells: (number | null)[] = [
    ...Array.from({ length: firstDayOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const selectedItems = itemsByDate.get(selectedDate) ?? [];
  const upcomingExams = useMemo(
    () =>
      assignments
        .filter((a) => a.kind === 'exam' && a.status !== 'done')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [assignments],
  );

  const monthLabel = cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const openAddExam = () => {
    setCourseId(courses[0]?.id ?? '');
    setTitle('');
    setLocation('');
    setEstimatedHours('6');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSaveExam({
        courseId,
        title,
        description: '',
        kind: 'exam',
        priority: 'high',
        status: 'todo',
        dueDate: selectedDate,
        estimatedHours: Number(estimatedHours) || 4,
        weightPercent: 0,
        scoreEarned: 0,
        scoreMax: 100,
        hasGrade: false,
        reminderEnabled: true,
        location,
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Month grid */}
      <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              aria-label="Previous month"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white min-w-[155px] text-center">
              {monthLabel}
            </h2>
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              aria-label="Next month"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
              setSelectedDate(todayISO(now));
            }}
            className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
          >
            Jump to today
          </button>
        </div>

        <div className="grid grid-cols-7 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
          {DAY_NAMES.map((d) => (
            <div
              key={d}
              className="py-2.5 text-center text-xs font-medium text-slate-500 dark:text-slate-400"
            >
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {cells.map((day, idx) => {
            if (day === null) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[82px] sm:min-h-[96px] border-b border-r border-slate-100 dark:border-slate-800/60 bg-slate-50/30 dark:bg-slate-950/20"
                />
              );
            }
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const dayItems = itemsByDate.get(dateStr) ?? [];
            const isSelected = dateStr === selectedDate;
            const isToday = dateStr === todayStr;

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedDate(dateStr)}
                className={`min-h-[82px] sm:min-h-[96px] p-1.5 sm:p-2 border-b border-r border-slate-100 dark:border-slate-800/60 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-teal-50/80 dark:bg-teal-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-md text-xs font-mono tabular-nums flex items-center justify-center ${
                    isToday
                      ? 'bg-teal-600 text-white font-semibold'
                      : isSelected
                        ? 'text-teal-700 dark:text-teal-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {day}
                </span>
                <div className="space-y-0.5 w-full overflow-hidden">
                  {dayItems.slice(0, 2).map((item) => (
                    <div
                      key={item.id}
                      className={`text-[10px] leading-tight px-1.5 py-0.5 rounded truncate font-medium ${
                        item.kind === 'exam'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                      }`}
                    >
                      {item.title}
                    </div>
                  ))}
                  {dayItems.length > 2 && (
                    <p className="text-[10px] font-mono text-slate-400 px-1">
                      +{dayItems.length - 2} more
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected day + upcoming exams panel */}
      <div className="xl:col-span-4 space-y-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Selected day</p>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {formatShortDate(selectedDate)}
              </h3>
            </div>
            <button
              type="button"
              onClick={openAddExam}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add exam
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {selectedItems.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                No exams or deadlines on this date.
              </p>
            ) : (
              selectedItems.map((item) => {
                const course = courseMap.get(item.courseId);
                return (
                  <div key={item.id} className="px-5 py-3.5 space-y-0.5">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {[
                        course?.code ?? 'General',
                        item.kind === 'exam' ? 'Exam' : item.kind === 'homework' ? 'Homework' : 'Task',
                        item.location || null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Upcoming Exams
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {upcomingExams.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                No upcoming exams scheduled.
              </p>
            ) : (
              upcomingExams.map((exam) => {
                const course = courseMap.get(exam.courseId);
                const rel = formatRelativeDue(exam.dueDate);
                return (
                  <div key={exam.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {exam.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {course?.code ?? 'General'} · {formatShortDate(exam.dueDate)}
                        {exam.location ? ` · ${exam.location}` : ''}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs shrink-0 ${
                        rel.isOverdue
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {rel.label}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Add exam for {formatShortDate(selectedDate)}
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
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Exam title
                </span>
                <input
                  required
                  maxLength={160}
                  placeholder="Midterm Exam 1"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Course</span>
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">General</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Location / Room
                  </span>
                  <input
                    maxLength={100}
                    placeholder="Auditorium B"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Est. study hours
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="200"
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                  />
                </label>
              </div>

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
                  {saving ? 'Saving...' : 'Schedule exam'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
