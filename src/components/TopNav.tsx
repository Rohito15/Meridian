import { useEffect, useRef, useState } from 'react';
import { Bell, LogOut, Menu, Moon, Settings, Sun, X } from 'lucide-react';
import type { NavView, ReminderItem, ThemeMode } from '../types';

export type TopSection = 'overview' | 'courses' | 'todo' | 'schedule' | 'focus';

const NAV_LINKS: { id: TopSection; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'courses', label: 'Courses' },
  { id: 'todo', label: 'To-Do' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'focus', label: 'Focus Studio' },
];

interface TopNavProps {
  section: TopSection;
  onSelectSection: (section: TopSection) => void;
  userName: string;
  userEmail: string;
  photoURL: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
  reminders: ReminderItem[];
  onNavigateView: (view: NavView) => void;
  browserNotifications: boolean;
  onToggleBrowserNotifications: () => Promise<void>;
}

export function TopNav({
  section,
  onSelectSection,
  userName,
  userEmail,
  photoURL,
  theme,
  onToggleTheme,
  onOpenSettings,
  onSignOut,
  reminders,
  onNavigateView,
  browserNotifications,
  onToggleBrowserNotifications,
}: TopNavProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const urgentCount = reminders.filter((r) => r.urgency === 'overdue' || r.urgency === 'now').length;
  const initials = (userName || 'S')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 w-full bg-[#F4F6F9]/90 dark:bg-[#070B0E]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
      <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('overview')}
          className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2"
        >
          <span className="w-2.5 h-2.5 rounded-sm bg-teal-600 dark:bg-teal-400 rotate-45 inline-block" aria-hidden="true" />
          Meridian
        </button>

        {/* Zone 2: Clean centered single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7">
          {NAV_LINKS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-teal-700 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute bottom-0 inset-x-0 h-0.5 bg-teal-600 dark:bg-teal-400 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Compact utility controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Reminders"
              className="relative w-9 h-9 inline-flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] text-slate-700 dark:text-slate-300 hover:border-teal-400 dark:hover:border-teal-600 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {reminders.length > 0 && (
                <span
                  className={`absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-mono font-semibold flex items-center justify-center text-white ${
                    urgentCount > 0 ? 'bg-rose-600' : 'bg-teal-600'
                  }`}
                >
                  {reminders.length > 9 ? '9+' : reminders.length}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] shadow-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Reminders
                  </span>
                  <button
                    type="button"
                    onClick={() => void onToggleBrowserNotifications()}
                    className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {browserNotifications ? 'Browser alerts on' : 'Enable browser alerts'}
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                  {reminders.length === 0 ? (
                    <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      Nothing urgent right now — you&apos;re all caught up.
                    </p>
                  ) : (
                    reminders.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onNavigateView(item.targetView);
                          setNotifOpen(false);
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {item.title}
                          </p>
                          <span
                            className={`text-xs font-mono shrink-0 ${
                              item.urgency === 'overdue'
                                ? 'text-rose-600 dark:text-rose-400'
                                : item.urgency === 'now'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {item.dueLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {item.subtitle}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] text-slate-700 dark:text-slate-300 hover:border-teal-400 dark:hover:border-teal-600 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <div className="relative hidden sm:block" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Account menu"
              className="h-9 pl-1 pr-3 inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] hover:border-teal-400 dark:hover:border-teal-600 transition-colors cursor-pointer"
            >
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={userName}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-teal-600 text-white text-xs font-semibold flex items-center justify-center">
                  {initials}
                </span>
              )}
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[96px] truncate">
                {userName.split(' ')[0]}
              </span>
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] shadow-2xl p-1.5">
                <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {userName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {userEmail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Settings className="w-4 h-4" />
                  Semester settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden w-9 h-9 inline-flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile menu dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] px-4 py-3 space-y-1">
          {NAV_LINKS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setMobileOpen(false);
              }}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium ${
                section === item.id
                  ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenSettings();
              }}
              className="px-3 py-2 text-sm text-slate-600 dark:text-slate-300"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onSignOut();
              }}
              className="px-3 py-2 text-sm text-rose-600 dark:text-rose-400"
            >
              Sign out
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
