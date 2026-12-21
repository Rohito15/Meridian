import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, BookOpen, CheckCircle2, Circle, Clock3, Plus, Timer } from 'lucide-react';
import {
  computeCourseStudySummary,
  computeDailyStudySeries,
  computeWeeklyStudyMinutes,
  COURSE_COLORS,
  formatDuration,
  formatRelativeDue,
  formatTime12h,
  PRIORITY_META,
  timeToMinutes,
  todayISO,
} from '../lib/academic';
import type {
  Assignment,
  Course,
  NavView,
  ScheduleSlot,
  StudyLog,
  TaskStatus,
  ThemeMode,
  UserProfile,
} from '../types';

interface DashboardViewProps {
  profile: UserProfile;
  courses: Course[];
  assignments: Assignment[];
  schedule: ScheduleSlot[];
  studyLogs: StudyLog[];
  theme: ThemeMode;
  onNavigate: (view: NavView) => void;
  onToggleTaskStatus: (id: string, next: TaskStatus) => Promise<void>;
  onSeedStarter: () => Promise<void>;
  seeding: boolean;
}

export function DashboardView({
  profile,
  courses,
  assignments,
  schedule,
  studyLogs,
  theme,
  onNavigate,
  onToggleTaskStatus,
  onSeedStarter,
  seeding,
}: DashboardViewProps) {
  const dailySeries = computeDailyStudySeries(studyLogs);
  const weeklyMinutes = computeWeeklyStudyMinutes(studyLogs);
  const todayStr = todayISO();
  const todayMinutes = studyLogs
    .filter((l) => l.date === todayStr)
    .reduce((sum, l) => sum + l.minutes, 0);

  const openWork = assignments.filter((a) => a.status !== 'done');
  const plannedHoursLeft = Math.round(
    openWork.reduce((sum, a) => sum + (a.estimatedHours || 0), 0) * 10,
  ) / 10;
  const doneCount = assignments.length - openWork.length;
  const progressPct =
    assignments.length > 0 ? Math.round((doneCount / assignments.length) * 100) : 0;

  const weeklyGoalMinutes = Math.round(profile.dailyStudyGoalHours * 7 * 60);
  const weeklyGoalPct =
    weeklyGoalMinutes > 0 ? Math.min(100, Math.round((weeklyMinutes / weeklyGoalMinutes) * 100)) : 0;

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const todayDow = new Date().getDay();
  const todaysClasses = schedule
    .filter((s) => s.dayOfWeek === todayDow)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const nextWork = [...openWork]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);

  const sevenDaySet = new Set(dailySeries.map((d) => d.date));
  const courseTimeData = courses
    .map((c) => {
      const mins = studyLogs
        .filter((l) => l.courseId === c.id && sevenDaySet.has(l.date))
        .reduce((sum, l) => sum + l.minutes, 0);
      return {
        code: c.code,
        hours: Math.round((mins / 60) * 10) / 10,
        color: COURSE_COLORS[c.color].bar,
      };
    })
    .filter((d) => d.hours > 0);

  const gridStroke = theme === 'dark' ? '#1E293B' : '#E2E8F0';
  const tickColor = theme === 'dark' ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#0E151B' : '#FFFFFF',
    borderColor: theme === 'dark' ? '#1E293B' : '#E2E8F0',
    borderRadius: '12px',
    fontSize: '12px',
    color: theme === 'dark' ? '#F1F5F9' : '#0F172A',
  };

  if (courses.length === 0 && assignments.length === 0) {
    return (
      <div className="space-y-8 py-4">
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-8 md:p-12 flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="space-y-2.5 max-w-xl">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {profile.semesterName}
            </p>
            <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Ready to plan your semester, {profile.displayName.split(' ')[0]}?
            </h1>
            <p className="text-sm md:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Add your courses to track what work is coming up, estimate the time you need to study, and log every hour you spend focused.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add first course
            </button>
            {!profile.seeded && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void onSeedStarter()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <BookOpen className="w-4 h-4" />
                {seeding ? 'Loading...' : 'Load sample semester'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Calm editorial hero strip with focal weekly study time */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {profile.semesterName} · {courses.length} {courses.length === 1 ? 'course' : 'courses'} · {progressPct}% of work completed
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {formatDuration(weeklyMinutes)} studied this week
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {weeklyGoalPct}% of your {(profile.dailyStudyGoalHours * 7).toFixed(0)}h weekly goal · {formatDuration(todayMinutes)} logged today
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] hover:border-teal-400 dark:hover:border-teal-600 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add work
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pomodoro')}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Timer className="w-4 h-4" />
            Start study timer
          </button>
        </div>
      </section>

      {/* Clean 3-stat horizontal band */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Work to do
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {openWork.length}
            </span>
            <span className="text-xs text-slate-400">
              open · {doneCount} done
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Time to study (planned)
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {plannedHoursLeft.toFixed(1)}h
            </span>
            <span className="text-xs text-slate-400">remaining</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5">
            Estimated across all unfinished coursework
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Today&apos;s schedule
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {todaysClasses.length}
            </span>
            <span className="text-xs text-slate-400">
              {todaysClasses.length === 1 ? 'class' : 'classes'} today
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5 truncate">
            {todaysClasses[0]
              ? `Next: ${courseMap.get(todaysClasses[0].courseId)?.code ?? 'Class'} at ${formatTime12h(todaysClasses[0].startTime)}`
              : 'Free day for deep study'}
          </p>
        </div>
      </section>

      {/* Main Bento Row: Study Time AreaChart + Unified Today's Agenda */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-5 md:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Daily Study Rhythm
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Actual time spent studying over the past 7 days (target {profile.dailyStudyGoalHours}h/day)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pomodoro')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Log time
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="tealStudyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14B8A6" stopOpacity={theme === 'dark' ? 0.35 : 0.25} />
                    <stop offset="95%" stopColor="#14B8A6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: tickColor, fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: tickColor, fontSize: 12 }}
                  unit="h"
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [`${Number(value).toFixed(2)} hrs`, 'Studied']}
                />
                <ReferenceLine
                  y={profile.dailyStudyGoalHours}
                  stroke="#F59E0B"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
                <Area
                  type="monotone"
                  dataKey="hours"
                  stroke={theme === 'dark' ? '#2DD4BF' : '#0D9488'}
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#tealStudyFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Unified Action Agenda */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Up Next
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              All to-dos
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70 flex-1">
            {todaysClasses.map((slot) => {
              const course = courseMap.get(slot.courseId);
              const palette = course ? COURSE_COLORS[course.color] : COURSE_COLORS.cyan;
              return (
                <div key={slot.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {course ? `${course.code} · ${slot.label || 'Class'}` : slot.label || 'Class'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      <span className={palette.text}>Today</span> · {formatTime12h(slot.startTime)}–{formatTime12h(slot.endTime)} · {slot.room || course?.room || 'Room TBD'}
                    </p>
                  </div>
                </div>
              );
            })}

            {nextWork.length === 0 && todaysClasses.length === 0 ? (
              <p className="px-5 py-10 text-sm text-slate-500 dark:text-slate-400 text-center">
                No classes or pending work — enjoy the open time.
              </p>
            ) : (
              nextWork.map((item) => {
                const course = courseMap.get(item.courseId);
                const rel = formatRelativeDue(item.dueDate);
                const pMeta = PRIORITY_META[item.priority];
                return (
                  <div
                    key={item.id}
                    className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          void onToggleTaskStatus(
                            item.id,
                            item.status === 'done' ? 'todo' : 'done',
                          )
                        }
                        aria-label={`Mark ${item.title} done`}
                        className="mt-0.5 text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 cursor-pointer shrink-0"
                      >
                        {item.status === 'done' ? (
                          <CheckCircle2 className="w-4 h-4 text-teal-500" />
                        ) : item.status === 'in_progress' ? (
                          <Clock3 className="w-4 h-4 text-amber-500" />
                        ) : (
                          <Circle className="w-4 h-4" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {course?.code ?? 'General'} · <span className={pMeta.text}>{pMeta.label}</span>
                          {item.estimatedHours > 0 ? ` · ${item.estimatedHours}h est.` : ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-mono text-xs shrink-0 ${
                        rel.isOverdue
                          ? 'text-rose-600 dark:text-rose-400 font-medium'
                          : 'text-slate-500 dark:text-slate-400'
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
      </section>

      {/* Semester Courses Workload Board + Time Spent by Course */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Courses This Semester
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Manage courses
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {courses.map((course) => {
              const palette = COURSE_COLORS[course.color];
              const summary = computeCourseStudySummary(course, assignments, studyLogs, schedule);
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-5 hover:border-teal-400/70 dark:hover:border-teal-600/70 transition-colors cursor-pointer space-y-4"
                >
                  <div className="space-y-1">
                    <p className={`text-xs font-mono font-semibold ${palette.text}`}>
                      {course.code}
                    </p>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white leading-snug">
                      {course.name}
                    </h3>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">To do</p>
                      <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {summary.openTasks.length}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Planned</p>
                      <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {summary.estimatedHoursLeft}h
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Spent</p>
                      <p className="font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400 mt-0.5">
                        {formatDuration(summary.weeklyMinutes)}
                      </p>
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${summary.completionPct}%`,
                        backgroundColor: palette.bar,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-5 md:p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Time by Course
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Hours studied in the past 7 days
            </p>
          </div>
          {courseTimeData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Log a focus session to see your time distribution across courses.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('pomodoro')}
                className="mt-3 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Open study timer
              </button>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={courseTimeData}
                  layout="vertical"
                  margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                >
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="code"
                    width={72}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => [`${Number(value).toFixed(1)} hrs`, 'Spent']}
                  />
                  <Bar dataKey="hours" radius={[0, 8, 8, 0]} maxBarSize={24}>
                    {courseTimeData.map((entry) => (
                      <Cell key={entry.code} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
