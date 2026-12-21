import type {
  Assignment,
  Course,
  CourseColor,
  PriorityLevel,
  ReminderItem,
  ScheduleSlot,
  StudyLog,
} from '../types';

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const DAY_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const COURSE_COLORS: Record<
  CourseColor,
  { label: string; dot: string; text: string; softBg: string; border: string; bar: string }
> = {
  indigo: {
    label: 'Slate Blue',
    dot: 'bg-sky-500',
    text: 'text-sky-700 dark:text-sky-400',
    softBg: 'bg-sky-500/10',
    border: 'border-sky-500/25',
    bar: '#0EA5E9',
  },
  cyan: {
    label: 'Teal',
    dot: 'bg-teal-500',
    text: 'text-teal-700 dark:text-teal-400',
    softBg: 'bg-teal-500/10',
    border: 'border-teal-500/25',
    bar: '#14B8A6',
  },
  emerald: {
    label: 'Emerald',
    dot: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-400',
    softBg: 'bg-emerald-500/10',
    border: 'border-emerald-500/25',
    bar: '#10B981',
  },
  amber: {
    label: 'Amber',
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
    softBg: 'bg-amber-500/10',
    border: 'border-amber-500/25',
    bar: '#F59E0B',
  },
  rose: {
    label: 'Coral',
    dot: 'bg-rose-500',
    text: 'text-rose-700 dark:text-rose-400',
    softBg: 'bg-rose-500/10',
    border: 'border-rose-500/25',
    bar: '#F43F5E',
  },
  violet: {
    label: 'Iris',
    dot: 'bg-violet-500',
    text: 'text-violet-700 dark:text-violet-400',
    softBg: 'bg-violet-500/10',
    border: 'border-violet-500/25',
    bar: '#8B5CF6',
  },
};

export const PRIORITY_META: Record<
  PriorityLevel,
  { label: string; text: string; rank: number }
> = {
  low: { label: 'Low', text: 'text-slate-500 dark:text-slate-400', rank: 1 },
  medium: { label: 'Medium', text: 'text-teal-700 dark:text-teal-400', rank: 2 },
  high: { label: 'High', text: 'text-amber-700 dark:text-amber-400', rank: 3 },
  urgent: { label: 'Urgent', text: 'text-rose-600 dark:text-rose-400', rank: 4 },
};

export function todayISO(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(offset: number, base = new Date()): string {
  const next = new Date(base);
  next.setDate(next.getDate() + offset);
  return todayISO(next);
}

export function getLast7Days(): { date: string; label: string }[] {
  const days: { date: string; label: string }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({
      date: todayISO(d),
      label: i === 0 ? 'Today' : DAY_NAMES[d.getDay()],
    });
  }
  return days;
}

export function formatDuration(minutes: number): string {
  if (minutes <= 0) return '0m';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function computeCourseStudySummary(
  course: Course,
  assignments: Assignment[],
  studyLogs: StudyLog[],
  schedule: ScheduleSlot[],
) {
  const courseTasks = assignments.filter((a) => a.courseId === course.id);
  const openTasks = courseTasks.filter((a) => a.status !== 'done');
  const doneCount = courseTasks.length - openTasks.length;
  const completionPct =
    courseTasks.length > 0 ? Math.round((doneCount / courseTasks.length) * 100) : 0;

  const estimatedHoursLeft = openTasks.reduce((sum, a) => sum + (a.estimatedHours || 0), 0);

  const sevenDays = new Set(getLast7Days().map((d) => d.date));
  const totalMinutes = studyLogs
    .filter((l) => l.courseId === course.id)
    .reduce((sum, l) => sum + l.minutes, 0);
  const weeklyMinutes = studyLogs
    .filter((l) => l.courseId === course.id && sevenDays.has(l.date))
    .reduce((sum, l) => sum + l.minutes, 0);

  const nextTask = [...openTasks].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null;
  const classDays = schedule
    .filter((s) => s.courseId === course.id)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  return {
    totalTasks: courseTasks.length,
    openTasks,
    doneCount,
    completionPct,
    estimatedHoursLeft: Math.round(estimatedHoursLeft * 10) / 10,
    totalMinutes,
    weeklyMinutes,
    nextTask,
    classDays,
  };
}

export function parseDueDate(dueDate: string): Date {
  if (!dueDate) return new Date();
  if (dueDate.includes('T')) {
    return new Date(dueDate);
  }
  return new Date(`${dueDate}T23:59:00`);
}

export function formatShortDate(dueDate: string): string {
  if (!dueDate) return '';
  const d = parseDueDate(dueDate);
  if (Number.isNaN(d.getTime())) return dueDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatRelativeDue(
  dueDate: string,
  now = new Date(),
): { label: string; isOverdue: boolean; daysAway: number } {
  const target = parseDueDate(dueDate);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const daysAway = Math.round((startTarget - startToday) / 86400000);

  if (daysAway < 0) {
    return { label: `Overdue ${Math.abs(daysAway)}d`, isOverdue: true, daysAway };
  }
  if (daysAway === 0) {
    return { label: 'Due today', isOverdue: false, daysAway: 0 };
  }
  if (daysAway === 1) {
    return { label: 'Tomorrow', isOverdue: false, daysAway: 1 };
  }
  return { label: `In ${daysAway}d`, isOverdue: false, daysAway };
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const h = hRaw ?? 0;
  const m = mRaw ?? 0;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function computeWeeklyStudyMinutes(logs: StudyLog[]): number {
  const days = new Set(getLast7Days().map((d) => d.date));
  return logs.filter((l) => days.has(l.date)).reduce((sum, l) => sum + l.minutes, 0);
}

export function computeDailyStudySeries(
  logs: StudyLog[],
): { date: string; label: string; hours: number; minutes: number }[] {
  const days = getLast7Days();
  return days.map(({ date, label }) => {
    const minutes = logs
      .filter((l) => l.date === date)
      .reduce((sum, l) => sum + l.minutes, 0);
    return {
      date,
      label,
      minutes,
      hours: Math.round((minutes / 60) * 100) / 100,
    };
  });
}

export function computeReminders(
  courses: Course[],
  assignments: Assignment[],
  schedule: ScheduleSlot[],
  leadMinutes: number,
  now = new Date(),
): ReminderItem[] {
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const items: ReminderItem[] = [];

  const todayDow = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  for (const slot of schedule) {
    if (slot.dayOfWeek !== todayDow) continue;
    const startMin = timeToMinutes(slot.startTime);
    const diff = startMin - nowMinutes;
    if (diff >= -15 && diff <= Math.max(leadMinutes, 180)) {
      const course = courseMap.get(slot.courseId);
      items.push({
        id: `slot-${slot.id}`,
        title: course ? `${course.code} ${slot.label || 'Class'}` : slot.label || 'Scheduled Class',
        subtitle: `${formatTime12h(slot.startTime)} · ${slot.room || course?.room || 'Room TBD'}`,
        kind: 'class',
        urgency: diff <= leadMinutes ? 'now' : 'soon',
        dueLabel: diff <= 0 ? 'In progress' : diff < 60 ? `In ${diff}m` : `In ${Math.round(diff / 60)}h`,
        targetView: 'schedule',
      });
    }
  }

  for (const a of assignments) {
    if (a.status === 'done' || !a.reminderEnabled) continue;
    const rel = formatRelativeDue(a.dueDate, now);
    if (rel.daysAway <= 5) {
      const course = courseMap.get(a.courseId);
      items.push({
        id: `asg-${a.id}`,
        title: a.title,
        subtitle: `${course ? course.code : 'General'} · ${a.kind === 'exam' ? 'Exam' : a.kind === 'homework' ? 'Coursework' : 'Task'}`,
        kind: a.kind,
        urgency: rel.isOverdue ? 'overdue' : rel.daysAway === 0 ? 'now' : rel.daysAway <= 2 ? 'soon' : 'upcoming',
        dueLabel: rel.label,
        targetView: a.kind === 'exam' ? 'calendar' : 'tasks',
      });
    }
  }

  const order = { overdue: 0, now: 1, soon: 2, upcoming: 3 };
  return items.sort((a, b) => order[a.urgency] - order[b.urgency]);
}
