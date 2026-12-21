import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Plus, RotateCcw, Trash2, Volume2, VolumeX } from 'lucide-react';
import { formatShortDate, todayISO } from '../lib/academic';
import type { Course, StudyLog } from '../types';

type TimerMode = 'focus25' | 'focus50' | 'short5' | 'long15';

const PRESETS: Record<TimerMode, { label: string; minutes: number; isFocus: boolean }> = {
  focus25: { label: 'Focus · 25m', minutes: 25, isFocus: true },
  focus50: { label: 'Deep · 50m', minutes: 50, isFocus: true },
  short5: { label: 'Short Break', minutes: 5, isFocus: false },
  long15: { label: 'Long Break', minutes: 15, isFocus: false },
};

interface PomodoroViewProps {
  courses: Course[];
  studyLogs: StudyLog[];
  browserNotifications: boolean;
  onLogStudy: (data: Omit<StudyLog, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
  onDeleteLog: (logId: string) => Promise<void>;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.72);
  } catch {
    // Ignore audio context errors when muted or blocked
  }
}

export function PomodoroView({
  courses,
  studyLogs,
  browserNotifications,
  onLogStudy,
  onDeleteLog,
}: PomodoroViewProps) {
  const [mode, setMode] = useState<TimerMode>('focus25');
  const [secondsLeft, setSecondsLeft] = useState(PRESETS.focus25.minutes * 60);
  const [running, setRunning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id ?? '');
  const [sessionLabel, setSessionLabel] = useState('Focused study session');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Manual study logger form
  const [manualCourseId, setManualCourseId] = useState(courses[0]?.id ?? '');
  const [manualDate, setManualDate] = useState(todayISO());
  const [manualMinutes, setManualMinutes] = useState('60');
  const [manualLabel, setManualLabel] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const completedRef = useRef(false);
  const totalSeconds = PRESETS[mode].minutes * 60;
  const progress = Math.min(1, Math.max(0, 1 - secondsLeft / totalSeconds));
  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const recentLogs = useMemo(
    () => [...studyLogs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12),
    [studyLogs],
  );

  const todayMinutes = useMemo(
    () => studyLogs.filter((l) => l.date === todayISO()).reduce((s, l) => s + l.minutes, 0),
    [studyLogs],
  );

  useEffect(() => {
    if (!running) return;
    completedRef.current = false;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setRunning(false);
          if (!completedRef.current) {
            completedRef.current = true;
            if (soundOn) playGentleChime();
            const preset = PRESETS[mode];
            if (preset.isFocus) {
              setStatusNote(`Logged ${preset.minutes} minutes to your study hours.`);
              void onLogStudy({
                courseId: selectedCourseId,
                date: todayISO(),
                minutes: preset.minutes,
                source: 'pomodoro',
                label: sessionLabel || 'Pomodoro focus session',
              });
            } else {
              setStatusNote('Break complete — ready for your next focus block.');
            }
            if (browserNotifications && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification(preset.isFocus ? 'Focus session complete' : 'Break finished', {
                body: preset.isFocus
                  ? `Great work! ${preset.minutes} minutes logged.`
                  : 'Time to jump back into studying.',
              });
            }
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, soundOn, selectedCourseId, sessionLabel, browserNotifications, onLogStudy]);

  const switchMode = (next: TimerMode) => {
    setRunning(false);
    setMode(next);
    setSecondsLeft(PRESETS[next].minutes * 60);
    setStatusNote(null);
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft(PRESETS[mode].minutes * 60);
    setStatusNote(null);
  };

  const handleManualLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(manualMinutes);
    if (!Number.isFinite(mins) || mins < 1) return;
    setSavingManual(true);
    try {
      await onLogStudy({
        courseId: manualCourseId,
        date: manualDate,
        minutes: Math.round(mins),
        source: 'manual',
        label: manualLabel.trim() || 'Study session',
      });
      setManualLabel('');
      setStatusNote(`Added ${Math.round(mins)} minutes to ${formatShortDate(manualDate)}.`);
    } finally {
      setSavingManual(false);
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Main Timer Card */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-6 md:p-8 flex flex-col items-center gap-6">
        {/* Preset segmented selector */}
        <div className="flex flex-wrap items-center justify-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          {(Object.keys(PRESETS) as TimerMode[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => switchMode(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                mode === key
                  ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {PRESETS[key].label}
            </button>
          ))}
        </div>

        {/* Circular SVG Ring */}
        <div className="relative w-64 h-64 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 260 260">
            <circle
              cx="130"
              cy="130"
              r={radius}
              fill="none"
              strokeWidth="10"
              className="stroke-slate-100 dark:stroke-slate-800"
            />
            <circle
              cx="130"
              cy="130"
              r={radius}
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className={`transition-[stroke-dashoffset] duration-700 ${
                PRESETS[mode].isFocus ? 'stroke-teal-600 dark:stroke-teal-500' : 'stroke-emerald-500'
              }`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-5xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-white">
              {mm}:{ss}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-2">
              {PRESETS[mode].isFocus ? 'Focus session' : 'Recharge break'}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={resetTimer}
            aria-label="Reset timer"
            className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (secondsLeft === 0) {
                setSecondsLeft(PRESETS[mode].minutes * 60);
              }
              setStatusNote(null);
              setRunning((r) => !r);
            }}
            className="inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {running ? (
              <>
                <Pause className="w-4 h-4" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                {secondsLeft === totalSeconds || secondsLeft === 0 ? 'Start' : 'Resume'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            aria-label={soundOn ? 'Mute completion chime' : 'Enable completion chime'}
            className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>

        {/* Session metadata */}
        <div className="w-full max-w-md grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <select
            aria-label="Course for focus session"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
          >
            <option value="">General study</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>
          <input
            type="text"
            maxLength={120}
            value={sessionLabel}
            onChange={(e) => setSessionLabel(e.target.value)}
            placeholder="What are you focusing on?"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
          />
        </div>

        {statusNote && (
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {statusNote}
          </p>
        )}

        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          Today&apos;s total focus: <span className="font-mono font-medium text-slate-900 dark:text-white">{(todayMinutes / 60).toFixed(1)}h</span> ({todayMinutes} minutes)
        </p>
      </div>

      {/* Right column: Manual logger + recent sessions */}
      <div className="lg:col-span-5 space-y-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-5">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Log Study Hours Manually
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Record reading, library, or group sessions directly into your charts.
          </p>
          <form onSubmit={(e) => void handleManualLog(e)} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">Course</span>
                <select
                  value={manualCourseId}
                  onChange={(e) => setManualCourseId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">General</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">Date</span>
                <input
                  type="date"
                  required
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">Minutes</span>
                <input
                  type="number"
                  min="1"
                  max="720"
                  required
                  value={manualMinutes}
                  onChange={(e) => setManualMinutes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                />
              </label>
              <label className="col-span-2 block space-y-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">Session note</span>
                <input
                  type="text"
                  maxLength={120}
                  value={manualLabel}
                  onChange={(e) => setManualLabel(e.target.value)}
                  placeholder="Chapter 4 problem set"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={savingManual}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {savingManual ? 'Logging...' : 'Add study log'}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Study Logs
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-72 overflow-y-auto">
            {recentLogs.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                No study sessions logged yet.
              </p>
            ) : (
              recentLogs.map((log) => {
                const course = courseMap.get(log.courseId);
                return (
                  <div
                    key={log.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {log.label}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {course?.code ?? 'General'} · {formatShortDate(log.date)} · {log.source === 'pomodoro' ? 'Timer' : 'Manual'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs font-semibold tabular-nums text-teal-600 dark:text-teal-400">
                        {log.minutes}m
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeleteLog(log.id)}
                        aria-label="Delete study log"
                        className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
