import { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeCourseStudySummary,
  COURSE_COLORS,
  DAY_NAMES,
  formatDuration,
  formatRelativeDue,
  formatTime12h,
} from '../lib/academic';
import type {
  Assignment,
  Course,
  CourseColor,
  ScheduleSlot,
  StudyLog,
  TaskStatus,
} from '../types';

interface CoursesViewProps {
  semesterName: string;
  courses: Course[];
  assignments: Assignment[];
  schedule: ScheduleSlot[];
  studyLogs: StudyLog[];
  onSaveCourse: (
    data: Omit<Course, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDeleteCourse: (courseId: string) => Promise<void>;
  onQuickAddWork: (courseId: string) => void;
  onToggleWorkStatus: (id: string, status: TaskStatus) => Promise<void>;
  onOpenTimer: () => void;
}

const COLOR_KEYS: CourseColor[] = ['cyan', 'indigo', 'emerald', 'amber', 'rose', 'violet'];

export function CoursesView({
  semesterName,
  courses,
  assignments,
  schedule,
  studyLogs,
  onSaveCourse,
  onDeleteCourse,
  onQuickAddWork,
  onToggleWorkStatus,
  onOpenTimer,
}: CoursesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [instructor, setInstructor] = useState('');
  const [room, setRoom] = useState('');
  const [color, setColor] = useState<CourseColor>('cyan');
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing(null);
    setCode('');
    setName('');
    setInstructor('');
    setRoom('');
    setColor(COLOR_KEYS[courses.length % COLOR_KEYS.length]);
    setModalOpen(true);
  };

  const openEdit = (course: Course) => {
    setEditing(course);
    setCode(course.code);
    setName(course.name);
    setInstructor(course.instructor);
    setRoom(course.room);
    setColor(course.color);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    setSaving(true);
    try {
      // Keep neutral defaults for legacy schema fields without exposing grades in the UI
      await onSaveCourse(
        {
          code,
          name,
          instructor,
          room,
          credits: editing?.credits ?? 3,
          color,
          targetGrade: editing?.targetGrade ?? 0,
          useManualGrade: false,
          manualGrade: 0,
        },
        editing?.id,
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const totalOpenWork = assignments.filter((a) => a.status !== 'done').length;
  const totalPlannedHours =
    Math.round(
      assignments
        .filter((a) => a.status !== 'done')
        .reduce((s, a) => s + (a.estimatedHours || 0), 0) * 10,
    ) / 10;
  const totalStudiedMins = studyLogs.reduce((s, l) => s + l.minutes, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
        <div>
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {semesterName} · {courses.length} {courses.length === 1 ? 'course' : 'courses'}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold text-slate-900 dark:text-white mt-1">
            All Courses &amp; Workload
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {totalOpenWork} items to do · {totalPlannedHours}h planned · {formatDuration(totalStudiedMins)} spent total
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add course
        </button>
      </div>

      {courses.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E151B] p-12 text-center space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            No courses in this semester yet
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Add each course you&apos;re taking to organize its assignments, planned study time, weekly classes, and logged hours.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold cursor-pointer mt-2"
          >
            <Plus className="w-4 h-4" />
            Add your first course
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {courses.map((course) => {
            const palette = COURSE_COLORS[course.color];
            const summary = computeCourseStudySummary(course, assignments, studyLogs, schedule);

            return (
              <article
                key={course.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] overflow-hidden flex flex-col"
              >
                {/* Course top section */}
                <div className="p-5 md:p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`text-xs font-mono font-semibold flex items-center gap-2 ${palette.text}`}>
                        <span className={`w-2 h-2 rounded-full ${palette.dot}`} aria-hidden="true" />
                        {course.code}
                      </p>
                      <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white mt-1 leading-snug">
                        {course.name}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {[course.instructor || 'Instructor TBD', course.room || 'Room TBD'].join(' · ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(course)}
                        aria-label={`Edit ${course.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteCourse(course.id)}
                        aria-label={`Delete ${course.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Key metrics: Work to do, Time to study, Time spent */}
                  <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-100 dark:border-slate-800/80">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Work to do</p>
                      <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {summary.openTasks.length}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Time to study</p>
                      <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {summary.estimatedHoursLeft}h
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Time spent</p>
                      <p className="font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400 mt-0.5">
                        {formatDuration(summary.totalMinutes)}
                      </p>
                    </div>
                  </div>

                  {/* Weekly schedule summary */}
                  {summary.classDays.length > 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      {summary.classDays
                        .map((s) => `${DAY_NAMES[s.dayOfWeek]} ${formatTime12h(s.startTime)}`)
                        .join(' · ')}
                    </p>
                  )}

                  {/* Inline Work To Do preview */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        Upcoming work ({summary.completionPct}% done)
                      </span>
                      <button
                        type="button"
                        onClick={() => onQuickAddWork(course.id)}
                        className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        + Add work
                      </button>
                    </div>

                    {summary.openTasks.length === 0 ? (
                      <p className="text-xs text-slate-400 dark:text-slate-500 py-2">
                        All caught up for this course.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {summary.openTasks.slice(0, 3).map((task) => {
                          const rel = formatRelativeDue(task.dueDate);
                          return (
                            <div
                              key={task.id}
                              className="py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => void onToggleWorkStatus(task.id, 'done')}
                                className="flex items-center gap-2 min-w-0 text-left text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
                              >
                                {task.status === 'done' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                <span className="truncate">{task.title}</span>
                              </button>
                              <span
                                className={`font-mono shrink-0 tabular-nums ${
                                  rel.isOverdue
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-400'
                                }`}
                              >
                                {task.estimatedHours > 0 ? `${task.estimatedHours}h · ` : ''}
                                {rel.label}
                              </span>
                            </div>
                          );
                        })}
                        {summary.openTasks.length > 3 && (
                          <p className="pt-2 text-[11px] text-slate-400">
                            +{summary.openTasks.length - 3} more open items
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Course footer bar */}
                <div className="mt-auto px-5 md:px-6 py-3 bg-slate-50/70 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatDuration(summary.weeklyMinutes)} this week
                  </span>
                  <button
                    type="button"
                    onClick={onOpenTimer}
                    className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Study now
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add/Edit Course Modal (no credits or grades!) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {editing ? 'Edit course' : 'Add new course'}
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
              <div className="grid grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Code
                  </span>
                  <input
                    required
                    maxLength={24}
                    placeholder="CS 201"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </label>
                <label className="col-span-2 block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Course name
                  </span>
                  <input
                    required
                    maxLength={120}
                    placeholder="Data Structures & Algorithms"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Instructor
                  </span>
                  <input
                    maxLength={100}
                    placeholder="Dr. Elena Rostova"
                    value={instructor}
                    onChange={(e) => setInstructor(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Room / Location
                  </span>
                  <input
                    maxLength={80}
                    placeholder="Engineering 304"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Color tag
                </span>
                <div className="flex items-center gap-2">
                  {COLOR_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setColor(key)}
                      aria-label={COURSE_COLORS[key].label}
                      className={`w-7 h-7 rounded-full ${COURSE_COLORS[key].dot} cursor-pointer transition-transform ${
                        color === key
                          ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-[#0E151B] scale-105'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold rounded-full bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save course' : 'Add course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
