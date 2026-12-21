import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock3,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatRelativeDue,
  formatShortDate,
  PRIORITY_META,
  todayISO,
} from '../lib/academic';
import type {
  Assignment,
  AssignmentKind,
  Course,
  PriorityLevel,
  TaskStatus,
} from '../types';

interface TasksViewProps {
  courses: Course[];
  assignments: Assignment[];
  initialCourseId?: string | null;
  onClearInitialCourse?: () => void;
  onSaveAssignment: (
    data: Omit<Assignment, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onUpdateStatus: (id: string, status: TaskStatus) => Promise<void>;
  onDeleteAssignment: (id: string) => Promise<void>;
}

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  todo: 'in_progress',
  in_progress: 'done',
  done: 'todo',
};

export function TasksView({
  courses,
  assignments,
  initialCourseId,
  onClearInitialCourse,
  onSaveAssignment,
  onUpdateStatus,
  onDeleteAssignment,
}: TasksViewProps) {
  const [kindFilter, setKindFilter] = useState<'all' | AssignmentKind>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'done'>('open');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'dueDate' | 'priority'>('dueDate');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<AssignmentKind>('homework');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [dueDate, setDueDate] = useState(todayISO());
  const [estimatedHours, setEstimatedHours] = useState('2');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [location, setLocation] = useState('');
  const [saving, setSaving] = useState(false);

  const openNew = (presetCourse?: string, presetKind: AssignmentKind = 'homework') => {
    setEditing(null);
    setCourseId(presetCourse ?? courses[0]?.id ?? '');
    setTitle('');
    setDescription('');
    setKind(presetKind);
    setPriority('medium');
    setStatus('todo');
    setDueDate(todayISO());
    setEstimatedHours('2');
    setReminderEnabled(true);
    setLocation('');
    setModalOpen(true);
  };

  useEffect(() => {
    if (initialCourseId) {
      openNew(initialCourseId, 'homework');
      onClearInitialCourse?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCourseId]);

  const openEdit = (item: Assignment) => {
    setEditing(item);
    setCourseId(item.courseId);
    setTitle(item.title);
    setDescription(item.description);
    setKind(item.kind);
    setPriority(item.priority);
    setStatus(item.status);
    setDueDate(item.dueDate.slice(0, 10));
    setEstimatedHours(String(item.estimatedHours));
    setReminderEnabled(item.reminderEnabled);
    setLocation(item.location);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      // Preserve neutral defaults for legacy schema fields without exposing grading UI
      await onSaveAssignment(
        {
          courseId,
          title,
          description,
          kind,
          priority,
          status,
          dueDate,
          estimatedHours: Number(estimatedHours) || 0,
          weightPercent: 0,
          hasGrade: false,
          scoreEarned: 0,
          scoreMax: 100,
          reminderEnabled,
          location,
        },
        editing?.id,
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments
      .filter((a) => {
        if (kindFilter !== 'all' && a.kind !== kindFilter) return false;
        if (courseFilter !== 'all' && a.courseId !== courseFilter) return false;
        if (statusFilter === 'open' && a.status === 'done') return false;
        if (statusFilter === 'done' && a.status !== 'done') return false;
        if (priorityFilter !== 'all' && a.priority !== priorityFilter) return false;
        if (q) {
          const courseName = courseMap.get(a.courseId)?.name.toLowerCase() ?? '';
          const courseCode = courseMap.get(a.courseId)?.code.toLowerCase() ?? '';
          if (
            !a.title.toLowerCase().includes(q) &&
            !a.description.toLowerCase().includes(q) &&
            !courseName.includes(q) &&
            !courseCode.includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        if (sortBy === 'priority') {
          const pDiff = PRIORITY_META[b.priority].rank - PRIORITY_META[a.priority].rank;
          if (pDiff !== 0) return pDiff;
        }
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [assignments, kindFilter, courseFilter, statusFilter, priorityFilter, search, sortBy, courseMap]);

  const doneCount = assignments.filter((a) => a.status === 'done').length;
  const pct = assignments.length > 0 ? Math.round((doneCount / assignments.length) * 100) : 0;
  const filteredPlannedHours =
    Math.round(
      filtered
        .filter((a) => a.status !== 'done')
        .reduce((sum, a) => sum + (a.estimatedHours || 0), 0) * 10,
    ) / 10;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="space-y-2 flex-1 max-w-xl">
          <h1 className="font-display text-2xl md:text-3xl font-semibold text-slate-900 dark:text-white">
            Work To Do
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {doneCount} / {assignments.length} completed ({pct}%)
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-teal-700 dark:text-teal-400 font-medium">
              {filteredPlannedHours}h planned study time in view
            </span>
          </div>
          <div className="h-1.5 w-full max-w-md rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => openNew(undefined, 'homework')}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add work
        </button>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
            {([
              ['all', 'All'],
              ['homework', 'Coursework'],
              ['task', 'Tasks'],
              ['exam', 'Exams'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setKindFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  kindFilter === val
                    ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by course"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">All courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'done')}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="open">Open only</option>
            <option value="all">All statuses</option>
            <option value="done">Completed</option>
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | PriorityLevel)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">Any priority</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            aria-label="Sort items"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'dueDate' | 'priority')}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="dueDate">Sort by deadline</option>
            <option value="priority">Sort by priority</option>
          </select>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search work or course..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>

      {/* Clean high-density list */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Nothing matches this filter
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try switching status to &quot;All statuses&quot; or add a new task or assignment.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filtered.map((item) => {
              const course = courseMap.get(item.courseId);
              const rel = formatRelativeDue(item.dueDate);
              const pMeta = PRIORITY_META[item.priority];
              const isDone = item.status === 'done';

              return (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-3.5 flex items-start sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => void onUpdateStatus(item.id, NEXT_STATUS[item.status])}
                      aria-label={`Change status for ${item.title}`}
                      title={`Status: ${item.status.replace('_', ' ')} (click to cycle)`}
                      className="mt-0.5 shrink-0 cursor-pointer text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
                    >
                      {item.status === 'done' ? (
                        <CheckCircle2 className="w-5 h-5 text-teal-500" />
                      ) : item.status === 'in_progress' ? (
                        <Clock3 className="w-5 h-5 text-amber-500" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          isDone
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span>{course?.code ?? 'General'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{item.kind === 'homework' ? 'Coursework' : item.kind}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-medium ${pMeta.text}`}>{pMeta.label}</span>
                        {item.status === 'in_progress' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-600 dark:text-amber-400">In progress</span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-5 shrink-0">
                    {item.estimatedHours > 0 && (
                      <div className="hidden sm:block text-right">
                        <p className="font-mono text-xs font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                          {item.estimatedHours}h
                        </p>
                        <p className="text-[11px] text-slate-400">to study</p>
                      </div>
                    )}

                    <div className="text-right min-w-[78px]">
                      <p
                        className={`font-mono text-xs tabular-nums ${
                          !isDone && rel.isOverdue
                            ? 'text-rose-600 dark:text-rose-400 font-medium'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {formatShortDate(item.dueDate)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {isDone ? 'Completed' : rel.label}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        aria-label={`Edit ${item.title}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteAssignment(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add/Edit Work Modal (no grading fields!) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-[#0E151B]">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {editing ? 'Edit item' : 'Add work to do'}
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
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Title</span>
                <input
                  required
                  maxLength={160}
                  placeholder="Read Chapter 4 & finish lab sheet"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Type</span>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as AssignmentKind)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="homework">Coursework</option>
                    <option value="task">Personal Task</option>
                    <option value="exam">Exam / Quiz</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Priority</span>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Status</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="todo">To do</option>
                    <option value="in_progress">In progress</option>
                    <option value="done">Done</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Course</span>
                  <select
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">General / No course</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Deadline</span>
                  <input
                    required
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Time to study (hours)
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
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Location / Link label
                  </span>
                  <input
                    maxLength={100}
                    placeholder="Room 204 or Portal"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Notes / Checklist details
                </span>
                <textarea
                  rows={2}
                  maxLength={1200}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional details, pages to review, or submission notes..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white resize-none"
                />
              </label>

              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Remind me before deadline
              </label>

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
                  {saving ? 'Saving...' : editing ? 'Save changes' : 'Add work'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
