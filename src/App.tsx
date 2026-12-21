import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { CalendarDays, Clock, FileText, Layers, Loader2, Timer } from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import { computeReminders } from './lib/academic';
import {
  addStudyLog,
  deleteAssignment,
  deleteClassNote,
  deleteCourse,
  deleteFlashcard,
  deleteScheduleSlot,
  deleteStudyLog,
  loadAllWorkspaceData,
  loadOrCreateProfile,
  saveAssignment,
  saveClassNote,
  saveCourse,
  saveFlashcardsBatch,
  saveScheduleSlot,
  seedStarterSemester,
  updateAssignmentStatus,
  updateFlashcard,
  updateFlashcardMastery,
  updateProfileSettings,
} from './lib/studyService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WelcomeScreen } from './components/WelcomeScreen';
import { TopNav, type TopSection } from './components/TopNav';
import { SettingsModal } from './components/SettingsModal';
import { DashboardView } from './components/DashboardView';
import { CoursesView } from './components/CoursesView';
import { TasksView } from './components/TasksView';
import { ScheduleView } from './components/ScheduleView';
import { CalendarView } from './components/CalendarView';
import { NotesView, type FlashcardSeedPayload } from './components/NotesView';
import { PomodoroView } from './components/PomodoroView';
import { FlashcardsView } from './components/FlashcardsView';
import type {
  Assignment,
  ClassNote,
  Course,
  Flashcard,
  FlashcardMastery,
  NavView,
  ScheduleSlot,
  StudyLog,
  TaskStatus,
  ThemeMode,
  UserProfile,
} from './types';

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('meridian-theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyThemeClass(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    localStorage.setItem('meridian-theme', mode);
  } catch {
    // ignore storage errors
  }
}

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [section, setSection] = useState<TopSection>('overview');
  const [scheduleTab, setScheduleTab] = useState<'timetable' | 'calendar'>('timetable');
  const [focusTab, setFocusTab] = useState<'timer' | 'notes' | 'flashcards'>('timer');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [schedule, setSchedule] = useState<ScheduleSlot[]>([]);
  const [studyLogs, setStudyLogs] = useState<StudyLog[]>([]);
  const [notes, setNotes] = useState<ClassNote[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);

  const [taskCoursePreset, setTaskCoursePreset] = useState<string | null>(null);
  const [noteFlashcardSeed, setNoteFlashcardSeed] = useState<FlashcardSeedPayload | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const navigateView = useCallback((view: NavView) => {
    switch (view) {
      case 'dashboard':
        setSection('overview');
        break;
      case 'courses':
        setSection('courses');
        break;
      case 'tasks':
        setSection('todo');
        break;
      case 'schedule':
        setSection('schedule');
        setScheduleTab('timetable');
        break;
      case 'calendar':
        setSection('schedule');
        setScheduleTab('calendar');
        break;
      case 'pomodoro':
        setSection('focus');
        setFocusTab('timer');
        break;
      case 'notes':
        setSection('focus');
        setFocusTab('notes');
        break;
      case 'flashcards':
        setSection('focus');
        setFocusTab('flashcards');
        break;
    }
  }, []);

  useEffect(() => {
    applyThemeClass(theme);
  }, [theme]);

  useEffect(() => {
    getRedirectResult(auth).catch((err: unknown) => {
      const code = (err as { code?: string } | null)?.code ?? '';
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This domain is not authorized for Google Sign-In yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.',
        );
      } else if (err instanceof Error && code !== 'auth/popup-closed-by-user') {
        setAuthError(err.message);
      }
    });

    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshWorkspace = useCallback(
    async (uid: string, displayName: string) => {
      setLoadingData(true);
      setDataError(null);
      try {
        const [prof, data] = await Promise.all([
          loadOrCreateProfile(uid, displayName, readInitialTheme()),
          loadAllWorkspaceData(uid),
        ]);
        setProfile(prof);
        setTheme(prof.theme);
        setCourses(data.courses);
        setAssignments(data.assignments);
        setSchedule(data.schedule);
        setStudyLogs(data.studyLogs);
        setNotes(data.notes);
        setFlashcards(data.flashcards);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to load workspace data.';
        setDataError(message);
      } finally {
        setLoadingData(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!authReady || !user) return;
    void refreshWorkspace(user.uid, user.displayName || 'Student');
  }, [authReady, user, refreshWorkspace]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string } | null)?.code ?? '';
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        msg.includes('popup-blocked')
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          const redirectMsg =
            redirectErr instanceof Error ? redirectErr.message : 'Sign-in redirect failed.';
          setAuthError(
            `${redirectMsg} You can also allow popups for this site in your browser settings and try again.`,
          );
          return;
        }
      }
      if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed')) {
        setAuthError('Sign-in window was closed.');
      } else if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        setAuthError(
          'This domain is not authorized for Google Sign-In yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.',
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setProfile(null);
    setCourses([]);
    setAssignments([]);
    setSchedule([]);
    setStudyLogs([]);
    setNotes([]);
    setFlashcards([]);
    setSection('overview');
  };

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user && profile) {
      setProfile({ ...profile, theme: next });
      void updateProfileSettings(user.uid, { theme: next });
    }
  };

  const handleToggleBrowserNotifications = async () => {
    if (!user || !profile) return;
    if (typeof Notification === 'undefined') {
      notify('Browser notifications are not supported here.');
      return;
    }
    if (!profile.browserNotifications) {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        notify('Allow notifications in your browser settings to receive alerts.');
        return;
      }
    }
    const next = !profile.browserNotifications;
    setProfile({ ...profile, browserNotifications: next });
    await updateProfileSettings(user.uid, { browserNotifications: next });
    notify(next ? 'Browser reminder alerts enabled.' : 'Browser reminder alerts paused.');
  };

  const handleSeedStarter = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedStarterSemester(user.uid);
      await refreshWorkspace(user.uid, user.displayName || 'Student');
      notify('Sample semester loaded.');
    } finally {
      setSeeding(false);
    }
  };

  const reminders = useMemo(
    () =>
      computeReminders(
        courses,
        assignments,
        schedule,
        profile?.reminderMinutesBefore ?? 30,
      ),
    [courses, assignments, schedule, profile?.reminderMinutesBefore],
  );

  useEffect(() => {
    if (!profile?.browserNotifications || typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;
    const nowAlert = reminders.find((r) => r.urgency === 'now');
    if (!nowAlert) return;
    const storageKey = `meridian-notified-${nowAlert.id}`;
    if (sessionStorage.getItem(storageKey)) return;
    sessionStorage.setItem(storageKey, '1');
    new Notification(nowAlert.title, { body: `${nowAlert.subtitle} (${nowAlert.dueLabel})` });
  }, [profile?.browserNotifications, reminders]);

  // CRUD handlers
  const onSaveCourse = async (
    data: Omit<Course, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!user) return;
    const saved = await saveCourse(user.uid, data, existingId);
    setCourses((prev) =>
      existingId ? prev.map((c) => (c.id === existingId ? saved : c)) : [...prev, saved],
    );
    notify(existingId ? 'Course updated.' : 'Course added.');
  };

  const onDeleteCourse = async (courseId: string) => {
    if (!user) return;
    await deleteCourse(user.uid, courseId);
    setCourses((prev) => prev.filter((c) => c.id !== courseId));
    notify('Course removed.');
  };

  const onSaveAssignment = async (
    data: Omit<Assignment, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!user) return;
    const saved = await saveAssignment(user.uid, data, existingId);
    setAssignments((prev) =>
      existingId ? prev.map((a) => (a.id === existingId ? saved : a)) : [...prev, saved],
    );
    notify(existingId ? 'Work updated.' : 'Work added.');
  };

  const onUpdateAssignmentStatus = async (id: string, status: TaskStatus) => {
    if (!user) return;
    setAssignments((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    await updateAssignmentStatus(user.uid, id, status);
  };

  const onDeleteAssignment = async (id: string) => {
    if (!user) return;
    await deleteAssignment(user.uid, id);
    setAssignments((prev) => prev.filter((a) => a.id !== id));
    notify('Item deleted.');
  };

  const onSaveSlot = async (
    data: Omit<ScheduleSlot, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!user) return;
    const saved = await saveScheduleSlot(user.uid, data, existingId);
    setSchedule((prev) =>
      existingId ? prev.map((s) => (s.id === existingId ? saved : s)) : [...prev, saved],
    );
    notify('Schedule updated.');
  };

  const onDeleteSlot = async (slotId: string) => {
    if (!user) return;
    await deleteScheduleSlot(user.uid, slotId);
    setSchedule((prev) => prev.filter((s) => s.id !== slotId));
    notify('Class removed.');
  };

  const onLogStudy = useCallback(
    async (data: Omit<StudyLog, 'id' | 'ownerId' | 'createdAt'>) => {
      if (!user) return;
      const saved = await addStudyLog(user.uid, data);
      setStudyLogs((prev) => [saved, ...prev]);
    },
    [user],
  );

  const onDeleteLog = async (logId: string) => {
    if (!user) return;
    await deleteStudyLog(user.uid, logId);
    setStudyLogs((prev) => prev.filter((l) => l.id !== logId));
  };

  const onSaveNote = async (
    data: Omit<ClassNote, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ): Promise<ClassNote> => {
    if (!user) throw new Error('Not signed in');
    const saved = await saveClassNote(user.uid, data, existingId);
    setNotes((prev) =>
      existingId ? prev.map((n) => (n.id === existingId ? saved : n)) : [saved, ...prev],
    );
    return saved;
  };

  const onDeleteNote = async (noteId: string) => {
    if (!user) return;
    await deleteClassNote(user.uid, noteId);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    notify('Note deleted.');
  };

  const onSaveCardsBatch = async (
    items: Omit<Flashcard, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>[],
  ) => {
    if (!user) return;
    const saved = await saveFlashcardsBatch(user.uid, items);
    setFlashcards((prev) => [...prev, ...saved]);
    notify(`Saved ${saved.length} flashcard${saved.length === 1 ? '' : 's'}.`);
  };

  const onUpdateCard = async (
    cardId: string,
    patch: Pick<Flashcard, 'courseId' | 'deckName' | 'front' | 'back' | 'hint' | 'mastery'>,
  ) => {
    if (!user) return;
    setFlashcards((prev) => prev.map((c) => (c.id === cardId ? { ...c, ...patch } : c)));
    await updateFlashcard(user.uid, cardId, patch);
    notify('Flashcard updated.');
  };

  const onUpdateMastery = async (cardId: string, mastery: FlashcardMastery) => {
    if (!user) return;
    setFlashcards((prev) => prev.map((c) => (c.id === cardId ? { ...c, mastery } : c)));
    await updateFlashcardMastery(user.uid, cardId, mastery);
  };

  const onDeleteCard = async (cardId: string) => {
    if (!user) return;
    await deleteFlashcard(user.uid, cardId);
    setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
    notify('Flashcard removed.');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] dark:bg-[#070B0E]">
        <Loader2 className="w-6 h-6 animate-spin text-teal-600 dark:text-teal-400" />
      </div>
    );
  }

  if (!user) {
    return (
      <WelcomeScreen
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onSignIn={handleSignIn}
        signingIn={signingIn}
        error={authError}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9] dark:bg-[#070B0E] text-slate-900 dark:text-slate-100 transition-colors">
      <TopNav
        section={section}
        onSelectSection={setSection}
        userName={profile?.displayName ?? user.displayName ?? 'Student'}
        userEmail={user.email ?? ''}
        photoURL={user.photoURL}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
        onSignOut={() => void handleSignOut()}
        reminders={reminders}
        onNavigateView={navigateView}
        browserNotifications={profile?.browserNotifications ?? false}
        onToggleBrowserNotifications={handleToggleBrowserNotifications}
      />

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">
        {loadingData && !profile ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-10 w-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
              ))}
            </div>
            <div className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          </div>
        ) : dataError ? (
          <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-6 space-y-3 max-w-lg">
            <h2 className="font-display text-base font-semibold text-rose-700 dark:text-rose-300">
              Could not sync workspace
            </h2>
            <p className="text-sm text-rose-600 dark:text-rose-400 break-words">{dataError}</p>
            <button
              type="button"
              onClick={() => void refreshWorkspace(user.uid, user.displayName || 'Student')}
              className="px-4 py-2 rounded-full bg-rose-600 text-white text-sm font-medium cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : profile ? (
          <>
            {section === 'overview' && (
              <DashboardView
                profile={profile}
                courses={courses}
                assignments={assignments}
                schedule={schedule}
                studyLogs={studyLogs}
                theme={theme}
                onNavigate={navigateView}
                onToggleTaskStatus={onUpdateAssignmentStatus}
                onSeedStarter={handleSeedStarter}
                seeding={seeding}
              />
            )}

            {section === 'courses' && (
              <CoursesView
                semesterName={profile.semesterName}
                courses={courses}
                assignments={assignments}
                schedule={schedule}
                studyLogs={studyLogs}
                onSaveCourse={onSaveCourse}
                onDeleteCourse={onDeleteCourse}
                onQuickAddWork={(cid) => {
                  setTaskCoursePreset(cid);
                  setSection('todo');
                }}
                onToggleWorkStatus={onUpdateAssignmentStatus}
                onOpenTimer={() => {
                  setSection('focus');
                  setFocusTab('timer');
                }}
              />
            )}

            {section === 'todo' && (
              <TasksView
                courses={courses}
                assignments={assignments}
                initialCourseId={taskCoursePreset}
                onClearInitialCourse={() => setTaskCoursePreset(null)}
                onSaveAssignment={onSaveAssignment}
                onUpdateStatus={onUpdateAssignmentStatus}
                onDeleteAssignment={onDeleteAssignment}
              />
            )}

            {section === 'schedule' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
                    <button
                      type="button"
                      onClick={() => setScheduleTab('timetable')}
                      className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        scheduleTab === 'timetable'
                          ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Weekly Timetable
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleTab('calendar')}
                      className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        scheduleTab === 'calendar'
                          ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <CalendarDays className="w-3.5 h-3.5" />
                      Exam Calendar
                    </button>
                  </div>
                </div>

                {scheduleTab === 'timetable' ? (
                  <ScheduleView
                    courses={courses}
                    schedule={schedule}
                    onSaveSlot={onSaveSlot}
                    onDeleteSlot={onDeleteSlot}
                  />
                ) : (
                  <CalendarView
                    courses={courses}
                    assignments={assignments}
                    onSaveExam={(data) => onSaveAssignment(data)}
                  />
                )}
              </div>
            )}

            {section === 'focus' && (
              <div className="space-y-6">
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setFocusTab('timer')}
                    className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      focusTab === 'timer'
                        ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Timer className="w-3.5 h-3.5" />
                    Study Timer &amp; Logs
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusTab('notes')}
                    className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      focusTab === 'notes'
                        ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Class Notes
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusTab('flashcards')}
                    className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      focusTab === 'flashcards'
                        ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Flashcards
                  </button>
                </div>

                {focusTab === 'timer' && (
                  <PomodoroView
                    courses={courses}
                    studyLogs={studyLogs}
                    browserNotifications={profile.browserNotifications}
                    onLogStudy={onLogStudy}
                    onDeleteLog={onDeleteLog}
                  />
                )}

                {focusTab === 'notes' && (
                  <NotesView
                    courses={courses}
                    notes={notes}
                    onSaveNote={onSaveNote}
                    onDeleteNote={onDeleteNote}
                    onGenerateFromNote={(payload) => {
                      setNoteFlashcardSeed(payload);
                      setFocusTab('flashcards');
                    }}
                  />
                )}

                {focusTab === 'flashcards' && (
                  <FlashcardsView
                    courses={courses}
                    flashcards={flashcards}
                    seedNotePayload={noteFlashcardSeed}
                    onClearSeedPayload={() => setNoteFlashcardSeed(null)}
                    onSaveCardsBatch={onSaveCardsBatch}
                    onUpdateCard={onUpdateCard}
                    onUpdateMastery={onUpdateMastery}
                    onDeleteCard={onDeleteCard}
                  />
                )}
              </div>
            )}
          </>
        ) : null}
      </main>

      {settingsOpen && profile && (
        <SettingsModal
          profile={profile}
          onClose={() => setSettingsOpen(false)}
          onSave={async (patch) => {
            await updateProfileSettings(user.uid, patch);
            setProfile({ ...profile, ...patch });
            notify('Settings saved.');
          }}
          onSeedStarter={handleSeedStarter}
          hasCourses={courses.length > 0}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] shadow-xl text-sm font-medium text-slate-900 dark:text-white"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
