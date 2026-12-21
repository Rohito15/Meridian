import { useState } from 'react';
import { ArrowRight, Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';

interface WelcomeScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  error: string | null;
}

const HERO_IMG = '/src/assets/images/hero_study_workspace_1797848011432.jpg';

export function WelcomeScreen({
  theme,
  onToggleTheme,
  onSignIn,
  signingIn,
  error,
}: WelcomeScreenProps) {
  const [heroFailed, setHeroFailed] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9] dark:bg-[#070B0E] text-slate-900 dark:text-slate-100 transition-colors">
      <header className="w-full max-w-[1360px] mx-auto px-6 md:px-10 h-16 flex items-center justify-between gap-8">
        <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-sm bg-teal-600 dark:bg-teal-400 rotate-45 inline-block" aria-hidden="true" />
          Meridian
        </span>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
          <a href="#pillars" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Courses
          </a>
          <a href="#pillars" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Work To Do
          </a>
          <a href="#pillars" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Study Time
          </a>
          <a href="#pillars" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            Schedule
          </a>
        </nav>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] text-slate-700 dark:text-slate-300 hover:border-teal-400 dark:hover:border-teal-600 transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-6 md:px-10 py-10 md:py-16 flex flex-col justify-center gap-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              Semester Planner · Courses, Work &amp; Focus
            </p>

            <h1 className="font-display text-4xl md:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
              Organize every course, task, and hour of study
            </h1>

            <p className="text-base md:text-lg text-slate-600 dark:text-slate-400 max-w-[54ch] leading-relaxed">
              A calm, modern space to keep your semester courses, homework and deadlines, planned study hours, actual time spent studying, weekly schedule, class notes, and flashcards together.
            </p>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {signingIn ? 'Signing in...' : 'Continue with Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                No grades clutter · Just clear daily execution
              </span>
            </div>

            {error && (
              <p className="text-sm text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-4 py-2.5 max-w-md">
                {error}
              </p>
            )}
          </div>

          <div className="lg:col-span-6 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 min-h-[280px] lg:min-h-[420px]">
            {!heroFailed ? (
              <img
                src={HERO_IMG}
                alt="Calm twilight study workspace"
                referrerPolicy="no-referrer"
                onError={() => setHeroFailed(true)}
                className="w-full h-full object-cover lg:h-full"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-teal-950 via-slate-900 to-slate-950 flex items-center justify-center p-10">
                <p className="font-display text-2xl font-medium text-teal-100 text-center">
                  Clarity for every class, task, and study block.
                </p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#070B0E]/85 via-[#070B0E]/20 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-6 md:p-8">
              <p className="text-xs font-medium text-teal-300">Built for momentum</p>
              <p className="font-display text-lg md:text-xl font-medium text-white mt-1">
                See what&apos;s due, how much time it takes, and how consistently you show up.
              </p>
            </div>
          </div>
        </div>

        <section
          id="pillars"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-8 border-t border-slate-200 dark:border-slate-800"
        >
          <div className="space-y-1.5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Semester Courses
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Every course in one clean view with instructors, rooms, class days, and open workload.
            </p>
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Work To Do
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Priority levels, clear deadlines, and estimated study hours so nothing sneaks up.
            </p>
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Time Spent Studying
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Focus timer and quick session logging plotted across daily and per-course charts.
            </p>
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Schedule &amp; Notes
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Weekly class timetable, upcoming exam calendar, prep notes, and study flashcards.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
