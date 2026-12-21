import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { addDaysISO, todayISO } from './academic';
import {
  LIMITS,
  type Assignment,
  type ClassNote,
  type Course,
  type Flashcard,
  type FlashcardMastery,
  type ScheduleSlot,
  type StudyLog,
  type TaskStatus,
  type ThemeMode,
  type UserProfile,
} from '../types';

function clip(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function loadOrCreateProfile(
  uid: string,
  displayName: string,
  initialTheme: ThemeMode,
): Promise<UserProfile> {
  const path = `users/${uid}/profile/info`;
  try {
    const ref = doc(db, 'users', uid, 'profile', 'info');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      ownerId: uid,
      displayName: clip(displayName || 'Student', LIMITS.displayName) || 'Student',
      semesterName: 'Spring 2027',
      dailyStudyGoalHours: 3,
      weeklyTaskGoal: 8,
      reminderMinutesBefore: 30,
      theme: initialTheme,
      browserNotifications: false,
      seeded: false,
    };
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProfileSettings(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'semesterName'
      | 'dailyStudyGoalHours'
      | 'weeklyTaskGoal'
      | 'reminderMinutesBefore'
      | 'theme'
      | 'browserNotifications'
      | 'seeded'
    >
  >,
): Promise<void> {
  const path = `users/${uid}/profile/info`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.displayName !== undefined) clean.displayName = clip(patch.displayName, LIMITS.displayName) || 'Student';
    if (patch.semesterName !== undefined) clean.semesterName = clip(patch.semesterName, LIMITS.semesterName) || 'Current Semester';
    if (patch.dailyStudyGoalHours !== undefined) {
      clean.dailyStudyGoalHours = Math.min(16, Math.max(0.5, Number(patch.dailyStudyGoalHours) || 3));
    }
    if (patch.weeklyTaskGoal !== undefined) {
      clean.weeklyTaskGoal = Math.min(100, Math.max(1, Math.round(Number(patch.weeklyTaskGoal) || 8)));
    }
    if (patch.reminderMinutesBefore !== undefined) {
      clean.reminderMinutesBefore = Math.min(1440, Math.max(5, Math.round(Number(patch.reminderMinutesBefore) || 30)));
    }
    if (patch.theme !== undefined) clean.theme = patch.theme;
    if (patch.browserNotifications !== undefined) clean.browserNotifications = Boolean(patch.browserNotifications);
    if (patch.seeded !== undefined) clean.seeded = Boolean(patch.seeded);

    await updateDoc(doc(db, 'users', uid, 'profile', 'info'), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function fetchUserCollection<T extends { id: string }>(
  uid: string,
  subcol: string,
  maxItems = 100,
): Promise<T[]> {
  const path = `users/${uid}/${subcol}`;
  try {
    const q = query(
      collection(db, 'users', uid, subcol),
      where('ownerId', '==', uid),
      limit(maxItems),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadAllWorkspaceData(uid: string) {
  const [courses, assignments, schedule, studyLogs, notes, flashcards] = await Promise.all([
    fetchUserCollection<Course>(uid, 'courses', 50),
    fetchUserCollection<Assignment>(uid, 'assignments', 200),
    fetchUserCollection<ScheduleSlot>(uid, 'schedule', 80),
    fetchUserCollection<StudyLog>(uid, 'studyLogs', 200),
    fetchUserCollection<ClassNote>(uid, 'notes', 100),
    fetchUserCollection<Flashcard>(uid, 'flashcards', 200),
  ]);
  return { courses, assignments, schedule, studyLogs, notes, flashcards };
}

// --- Courses ---
export async function saveCourse(
  uid: string,
  data: Omit<Course, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<Course> {
  const id = existingId ?? makeId('crs');
  const path = `users/${uid}/courses/${id}`;
  const clean = {
    code: clip(data.code, LIMITS.courseCode).toUpperCase(),
    name: clip(data.name, LIMITS.courseName),
    instructor: clip(data.instructor, LIMITS.instructor),
    room: clip(data.room, LIMITS.room),
    credits: Math.min(12, Math.max(0.5, Number(data.credits) || 3)),
    color: data.color,
    targetGrade: Math.min(100, Math.max(0, Number(data.targetGrade) || 90)),
    manualGrade: Math.min(100, Math.max(0, Number(data.manualGrade) || 0)),
    useManualGrade: Boolean(data.useManualGrade),
  };

  try {
    const ref = doc(db, 'users', uid, 'courses', id);
    if (existingId) {
      await updateDoc(ref, { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id, ownerId: uid, ...clean };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCourse(uid: string, courseId: string): Promise<void> {
  const path = `users/${uid}/courses/${courseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'courses', courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Assignments / Tasks / Exams ---
export async function saveAssignment(
  uid: string,
  data: Omit<Assignment, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<Assignment> {
  const id = existingId ?? makeId('asg');
  const path = `users/${uid}/assignments/${id}`;
  const clean = {
    courseId: clip(data.courseId, 128),
    title: clip(data.title, LIMITS.assignmentTitle),
    description: clip(data.description, LIMITS.assignmentDesc),
    kind: data.kind,
    priority: data.priority,
    status: data.status,
    dueDate: clip(data.dueDate, 25) || todayISO(),
    estimatedHours: Math.min(200, Math.max(0, Number(data.estimatedHours) || 0)),
    weightPercent: Math.min(100, Math.max(0, Number(data.weightPercent) || 0)),
    scoreEarned: Math.min(10000, Math.max(0, Number(data.scoreEarned) || 0)),
    scoreMax: Math.min(10000, Math.max(0, Number(data.scoreMax) || 100)),
    hasGrade: Boolean(data.hasGrade),
    reminderEnabled: Boolean(data.reminderEnabled),
    location: clip(data.location, LIMITS.location),
  };

  try {
    const ref = doc(db, 'users', uid, 'assignments', id);
    if (existingId) {
      await updateDoc(ref, { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id, ownerId: uid, ...clean };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateAssignmentStatus(
  uid: string,
  assignmentId: string,
  status: TaskStatus,
): Promise<void> {
  const path = `users/${uid}/assignments/${assignmentId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'assignments', assignmentId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAssignment(uid: string, assignmentId: string): Promise<void> {
  const path = `users/${uid}/assignments/${assignmentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'assignments', assignmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Weekly Schedule ---
export async function saveScheduleSlot(
  uid: string,
  data: Omit<ScheduleSlot, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<ScheduleSlot> {
  const id = existingId ?? makeId('slt');
  const path = `users/${uid}/schedule/${id}`;
  const clean = {
    courseId: clip(data.courseId, 128),
    dayOfWeek: Math.min(6, Math.max(0, Math.round(data.dayOfWeek))),
    startTime: data.startTime.slice(0, 5),
    endTime: data.endTime.slice(0, 5),
    room: clip(data.room, LIMITS.room),
    label: clip(data.label, LIMITS.slotLabel),
  };

  try {
    const ref = doc(db, 'users', uid, 'schedule', id);
    if (existingId) {
      await updateDoc(ref, { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id, ownerId: uid, ...clean };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteScheduleSlot(uid: string, slotId: string): Promise<void> {
  const path = `users/${uid}/schedule/${slotId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'schedule', slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Study Logs ---
export async function addStudyLog(
  uid: string,
  data: Omit<StudyLog, 'id' | 'ownerId' | 'createdAt'>,
): Promise<StudyLog> {
  const id = makeId('log');
  const path = `users/${uid}/studyLogs/${id}`;
  const clean = {
    courseId: clip(data.courseId, 128),
    date: data.date.slice(0, 10),
    minutes: Math.min(720, Math.max(1, Math.round(data.minutes))),
    source: data.source,
    label: clip(data.label, LIMITS.studyLabel),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'studyLogs', id), {
      ownerId: uid,
      ...clean,
      createdAt: serverTimestamp(),
    });
    return { id, ownerId: uid, ...clean };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteStudyLog(uid: string, logId: string): Promise<void> {
  const path = `users/${uid}/studyLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Class Notes ---
export async function saveClassNote(
  uid: string,
  data: Omit<ClassNote, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<ClassNote> {
  const id = existingId ?? makeId('note');
  const path = `users/${uid}/notes/${id}`;
  const clean = {
    courseId: clip(data.courseId, 128),
    title: clip(data.title, LIMITS.noteTitle) || 'Untitled Note',
    content: clip(data.content, LIMITS.noteContent),
    classDate: clip(data.classDate, 10),
    pinned: Boolean(data.pinned),
  };

  try {
    const ref = doc(db, 'users', uid, 'notes', id);
    if (existingId) {
      await updateDoc(ref, { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id, ownerId: uid, ...clean };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteClassNote(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Flashcards ---
export async function saveFlashcardsBatch(
  uid: string,
  items: Omit<Flashcard, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>[],
): Promise<Flashcard[]> {
  const path = `users/${uid}/flashcards`;
  try {
    const batch = writeBatch(db);
    const saved: Flashcard[] = [];
    for (const item of items) {
      const id = makeId('fc');
      const clean = {
        courseId: clip(item.courseId, 128),
        deckName: clip(item.deckName, LIMITS.deckName) || 'General Deck',
        front: clip(item.front, LIMITS.cardFront),
        back: clip(item.back, LIMITS.cardBack),
        hint: clip(item.hint, LIMITS.cardHint),
        mastery: item.mastery,
      };
      batch.set(doc(db, 'users', uid, 'flashcards', id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      saved.push({ id, ownerId: uid, ...clean });
    }
    await batch.commit();
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateFlashcard(
  uid: string,
  cardId: string,
  patch: Pick<Flashcard, 'courseId' | 'deckName' | 'front' | 'back' | 'hint' | 'mastery'>,
): Promise<void> {
  const path = `users/${uid}/flashcards/${cardId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'flashcards', cardId), {
      courseId: clip(patch.courseId, 128),
      deckName: clip(patch.deckName, LIMITS.deckName) || 'General Deck',
      front: clip(patch.front, LIMITS.cardFront),
      back: clip(patch.back, LIMITS.cardBack),
      hint: clip(patch.hint, LIMITS.cardHint),
      mastery: patch.mastery,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateFlashcardMastery(
  uid: string,
  cardId: string,
  mastery: FlashcardMastery,
): Promise<void> {
  const path = `users/${uid}/flashcards/${cardId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'flashcards', cardId), {
      mastery,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFlashcard(uid: string, cardId: string): Promise<void> {
  const path = `users/${uid}/flashcards/${cardId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'flashcards', cardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Explicit user-triggered starter semester (10 docs total, runs once) ---
export async function seedStarterSemester(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    const nowDay = new Date().getDay();
    const classDay = nowDay === 0 || nowDay === 6 ? 1 : nowDay;

    // 3 courses
    batch.set(doc(db, 'users', uid, 'courses', 'crs_cs201'), {
      ownerId: uid,
      code: 'CS 201',
      name: 'Data Structures & Algorithms',
      instructor: 'Dr. Elena Rostova',
      room: 'Engineering 304',
      credits: 4,
      color: 'indigo',
      targetGrade: 92,
      manualGrade: 0,
      useManualGrade: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'courses', 'crs_math240'), {
      ownerId: uid,
      code: 'MATH 240',
      name: 'Linear Algebra',
      instructor: 'Prof. David Chen',
      room: 'Science Hall 112',
      credits: 3,
      color: 'cyan',
      targetGrade: 90,
      manualGrade: 0,
      useManualGrade: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'courses', 'crs_bio115'), {
      ownerId: uid,
      code: 'BIO 115',
      name: 'Cognitive Neuroscience',
      instructor: 'Dr. Maya Patel',
      room: 'Life Sciences 208',
      credits: 3,
      color: 'emerald',
      targetGrade: 88,
      manualGrade: 89,
      useManualGrade: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 3 assignments/exams
    batch.set(doc(db, 'users', uid, 'assignments', 'asg_seed_1'), {
      ownerId: uid,
      courseId: 'crs_cs201',
      title: 'Binary Search Tree Lab',
      description: 'Implement AVL rotations and benchmark lookup latency.',
      kind: 'homework',
      priority: 'high',
      status: 'in_progress',
      dueDate: addDaysISO(2),
      estimatedHours: 4,
      weightPercent: 15,
      scoreEarned: 0,
      scoreMax: 100,
      hasGrade: false,
      reminderEnabled: true,
      location: 'Online Portal',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'assignments', 'asg_seed_2'), {
      ownerId: uid,
      courseId: 'crs_math240',
      title: 'Midterm Exam: Eigenvalues & Spaces',
      description: 'Covers chapters 3 through 5. Bring approved calculator.',
      kind: 'exam',
      priority: 'urgent',
      status: 'todo',
      dueDate: addDaysISO(5),
      estimatedHours: 8,
      weightPercent: 25,
      scoreEarned: 0,
      scoreMax: 100,
      hasGrade: false,
      reminderEnabled: true,
      location: 'Science Hall Auditorium',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'assignments', 'asg_seed_3'), {
      ownerId: uid,
      courseId: 'crs_cs201',
      title: 'Quiz 1: Asymptotic Complexity',
      description: 'Big-O, Theta, and Master Theorem problems.',
      kind: 'homework',
      priority: 'medium',
      status: 'done',
      dueDate: addDaysISO(-3),
      estimatedHours: 2,
      weightPercent: 10,
      scoreEarned: 94,
      scoreMax: 100,
      hasGrade: true,
      reminderEnabled: false,
      location: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 1 weekly schedule slot
    batch.set(doc(db, 'users', uid, 'schedule', 'slt_seed_1'), {
      ownerId: uid,
      courseId: 'crs_cs201',
      dayOfWeek: classDay,
      startTime: '10:00',
      endTime: '11:30',
      room: 'Engineering 304',
      label: 'Lecture',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 1 study log
    batch.set(doc(db, 'users', uid, 'studyLogs', 'log_seed_1'), {
      ownerId: uid,
      courseId: 'crs_cs201',
      date: todayISO(),
      minutes: 75,
      source: 'pomodoro',
      label: 'AVL rotation practice',
      createdAt: serverTimestamp(),
    });

    // 1 class note
    batch.set(doc(db, 'users', uid, 'notes', 'note_seed_1'), {
      ownerId: uid,
      courseId: 'crs_math240',
      title: 'Questions for Next Linear Algebra Class',
      content:
        'Review geometric intuition behind determinants and eigenvectors.\n\nTopics to clarify:\n- When is a matrix diagonalizable?\n- Difference between algebraic and geometric multiplicity.\n- Orthogonal projections onto a subspace.',
      classDate: addDaysISO(1),
      pinned: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 1 update marking profile seeded (10th write)
    batch.update(doc(db, 'users', uid, 'profile', 'info'), {
      seeded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
