export type CourseColor = 'indigo' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet';
export type AssignmentKind = 'homework' | 'task' | 'exam';
export type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type StudySource = 'pomodoro' | 'manual';
export type FlashcardMastery = 'new' | 'learning' | 'good' | 'mastered';
export type ThemeMode = 'light' | 'dark';

export type NavView =
  | 'dashboard'
  | 'courses'
  | 'tasks'
  | 'schedule'
  | 'calendar'
  | 'notes'
  | 'pomodoro'
  | 'flashcards';

export const LIMITS = {
  displayName: 120,
  semesterName: 80,
  courseCode: 24,
  courseName: 120,
  instructor: 100,
  room: 80,
  assignmentTitle: 160,
  assignmentDesc: 1200,
  location: 100,
  slotLabel: 60,
  studyLabel: 120,
  noteTitle: 160,
  noteContent: 12000,
  deckName: 100,
  cardFront: 360,
  cardBack: 800,
  cardHint: 240,
} as const;

export const PATTERNS = {
  id: /^[a-zA-Z0-9_-]+$/,
  time24: /^[0-2][0-9]:[0-5][0-9]$/,
  dateIso: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
} as const;

export interface UserProfile {
  ownerId: string;
  displayName: string;
  semesterName: string;
  dailyStudyGoalHours: number;
  weeklyTaskGoal: number;
  reminderMinutesBefore: number;
  theme: ThemeMode;
  browserNotifications: boolean;
  seeded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Course {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  instructor: string;
  room: string;
  credits: number;
  color: CourseColor;
  targetGrade: number;
  manualGrade: number;
  useManualGrade: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Assignment {
  id: string;
  ownerId: string;
  courseId: string;
  title: string;
  description: string;
  kind: AssignmentKind;
  priority: PriorityLevel;
  status: TaskStatus;
  dueDate: string; // YYYY-MM-DD or YYYY-MM-DDTHH:mm
  estimatedHours: number;
  weightPercent: number;
  scoreEarned: number;
  scoreMax: number;
  hasGrade: boolean;
  reminderEnabled: boolean;
  location: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScheduleSlot {
  id: string;
  ownerId: string;
  courseId: string;
  dayOfWeek: number; // 0 = Sun, 1 = Mon, ... 6 = Sat
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  room: string;
  label: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudyLog {
  id: string;
  ownerId: string;
  courseId: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  source: StudySource;
  label: string;
  createdAt?: unknown;
}

export interface ClassNote {
  id: string;
  ownerId: string;
  courseId: string;
  title: string;
  content: string;
  classDate: string; // YYYY-MM-DD or ''
  pinned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Flashcard {
  id: string;
  ownerId: string;
  courseId: string;
  deckName: string;
  front: string;
  back: string;
  hint: string;
  mastery: FlashcardMastery;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReminderItem {
  id: string;
  title: string;
  subtitle: string;
  kind: 'class' | 'exam' | 'homework' | 'task';
  urgency: 'now' | 'soon' | 'upcoming' | 'overdue';
  dueLabel: string;
  targetView: NavView;
}
