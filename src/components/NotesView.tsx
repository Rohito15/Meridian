import { useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  FileUp,
  Layers,
  Loader2,
  MessageSquareText,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatShortDate, todayISO } from '../lib/academic';
import type { ClassNote, Course } from '../types';

export interface FlashcardSeedPayload {
  topic: string;
  courseId: string;
  notes: string;
  pdfBase64?: string;
  pdfName?: string;
}

interface StudyMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface UploadedPdf {
  name: string;
  sizeBytes: number;
  base64: string;
}

interface NotesViewProps {
  courses: Course[];
  notes: ClassNote[];
  onSaveNote: (
    data: Omit<ClassNote, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<ClassNote>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onGenerateFromNote: (payload: FlashcardSeedPayload) => void;
}

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read the PDF file.'));
    reader.readAsDataURL(file);
  });
}

export function NotesView({
  courses,
  notes,
  onSaveNote,
  onDeleteNote,
  onGenerateFromNote,
}: NotesViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());

  // Local editor draft (never writes to Firestore on keystroke)
  const activeNote = notes.find((n) => n.id === selectedId) ?? null;
  const [draftTitle, setDraftTitle] = useState(activeNote?.title ?? '');
  const [draftContent, setDraftContent] = useState(activeNote?.content ?? '');
  const [draftCourseId, setDraftCourseId] = useState(activeNote?.courseId ?? courses[0]?.id ?? '');
  const [draftClassDate, setDraftClassDate] = useState(activeNote?.classDate ?? todayISO());
  const [draftPinned, setDraftPinned] = useState(activeNote?.pinned ?? false);
  const [creatingNew, setCreatingNew] = useState(notes.length === 0);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Right pane mode: editor vs study with Gemini
  const [pane, setPane] = useState<'editor' | 'study'>('editor');

  // Attached PDF (client-memory only for Gemini study & flashcard extraction)
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pdf, setPdf] = useState<UploadedPdf | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  // Gemini study chat
  const [messages, setMessages] = useState<StudyMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [studyError, setStudyError] = useState<string | null>(null);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const sortNotes = (list: ClassNote[]) =>
    [...list].sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.classDate.localeCompare(a.classDate),
    );

  const groupedNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchesSearch = (n: ClassNote) => {
      if (!q) return true;
      const c = courseMap.get(n.courseId);
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        (c?.code.toLowerCase().includes(q) ?? false) ||
        (c?.name.toLowerCase().includes(q) ?? false)
      );
    };

    const byCourse = new Map<string, ClassNote[]>();
    const generalNotes: ClassNote[] = [];

    for (const note of notes) {
      if (!matchesSearch(note)) continue;
      if (note.courseId && courseMap.has(note.courseId)) {
        const list = byCourse.get(note.courseId) ?? [];
        list.push(note);
        byCourse.set(note.courseId, list);
      } else {
        generalNotes.push(note);
      }
    }

    const groups: {
      key: string;
      courseId: string;
      code: string;
      name: string;
      color?: string;
      notes: ClassNote[];
    }[] = [];

    for (const course of courses) {
      const courseNotes = sortNotes(byCourse.get(course.id) ?? []);
      if (q && courseNotes.length === 0) continue;
      groups.push({
        key: course.id,
        courseId: course.id,
        code: course.code,
        name: course.name,
        color: course.color,
        notes: courseNotes,
      });
    }

    if (generalNotes.length > 0 || (courses.length === 0 && !q)) {
      groups.push({
        key: '__general__',
        courseId: '',
        code: 'General',
        name: 'Unassigned notes',
        notes: sortNotes(generalNotes),
      });
    }

    return groups;
  }, [notes, courses, search, courseMap]);

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const flashNotice = (label: string) => {
    setSavedNotice(label);
    window.setTimeout(() => setSavedNotice((cur) => (cur === label ? null : cur)), 2000);
  };

  const selectNote = (note: ClassNote) => {
    setCreatingNew(false);
    setSelectedId(note.id);
    setDraftTitle(note.title);
    setDraftContent(note.content);
    setDraftCourseId(note.courseId);
    setDraftClassDate(note.classDate);
    setDraftPinned(note.pinned);
    setSavedNotice(null);
  };

  const startNewNote = (courseId?: string) => {
    const targetCourseId = courseId ?? (draftCourseId || courses[0]?.id || '');
    const groupKey = targetCourseId && courseMap.has(targetCourseId) ? targetCourseId : '__general__';
    setCollapsedGroups((prev) => {
      if (!prev.has(groupKey)) return prev;
      const next = new Set(prev);
      next.delete(groupKey);
      return next;
    });
    setCreatingNew(true);
    setSelectedId(null);
    setDraftTitle('');
    setDraftContent('');
    setDraftCourseId(targetCourseId);
    setDraftClassDate(todayISO());
    setDraftPinned(false);
    setSavedNotice(null);
  };

  const handleSave = async (overrideTitle?: string, overrideContent?: string) => {
    const nextTitle = (overrideTitle ?? draftTitle).trim();
    if (!nextTitle) return;
    setSaving(true);
    try {
      const saved = await onSaveNote(
        {
          title: nextTitle,
          content: overrideContent ?? draftContent,
          courseId: draftCourseId,
          classDate: draftClassDate,
          pinned: draftPinned,
        },
        creatingNew ? undefined : selectedId ?? undefined,
      );
      const groupKey = saved.courseId && courseMap.has(saved.courseId) ? saved.courseId : '__general__';
      setCollapsedGroups((prev) => {
        if (!prev.has(groupKey)) return prev;
        const next = new Set(prev);
        next.delete(groupKey);
        return next;
      });
      setCreatingNew(false);
      setSelectedId(saved.id);
      setDraftTitle(saved.title);
      flashNotice('Saved');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await onDeleteNote(id);
    if (selectedId === id) {
      startNewNote();
    }
  };

  const handlePdfPick = async (file: File | undefined) => {
    setPdfError(null);
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('Please choose a PDF file.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setPdfError('PDF must be 15 MB or smaller.');
      return;
    }
    try {
      const base64 = await readFileAsBase64(file);
      setPdf({ name: file.name, sizeBytes: file.size, base64 });
      if (!draftTitle.trim()) {
        setDraftTitle(file.name.replace(/\.pdf$/i, ''));
      }
      setPane('study');
      flashNotice('PDF attached');
    } catch {
      setPdfError('Could not read the selected PDF.');
    }
  };

  const askGemini = async (
    promptText: string,
    mode: 'chat' | 'summary' | 'notes' | 'quiz' = 'chat',
  ) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    if (!pdf && !draftContent.trim() && !draftTitle.trim()) {
      setStudyError('Upload a PDF or write a quick note first so Gemini has material to study with you.');
      return;
    }

    setStudyError(null);
    const userMsg: StudyMessage = { id: `u_${Date.now()}`, role: 'user', text: trimmed };
    const nextHistory = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setAsking(true);
    setPane('study');

    try {
      const courseName = courseMap.get(draftCourseId)?.name ?? '';
      const res = await fetch('/api/study/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          noteTitle: draftTitle.trim(),
          noteContext: draftContent.trim(),
          courseName,
          pdfBase64: pdf?.base64,
          pdfName: pdf?.name,
          mode,
          history: nextHistory,
        }),
      });

      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        setStudyError(data.error || 'Could not reach Gemini right now.');
        return;
      }

      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: data.answer ?? '' },
      ]);
    } catch {
      setStudyError('Network error reaching the study assistant.');
    } finally {
      setAsking(false);
    }
  };

  const appendPointsToNote = async (text: string) => {
    const separator = draftContent.trim() ? '\n\n' : '';
    const merged = `${draftContent.trim()}${separator}${text.trim()}`.slice(0, 12000);
    const titleToUse = draftTitle.trim() || (pdf ? pdf.name.replace(/\.pdf$/i, '') : 'Study Notes');
    setDraftTitle(titleToUse);
    setDraftContent(merged);
    await handleSave(titleToUse, merged);
    flashNotice('Saved to notes');
  };

  const openFlashcardsFromSource = () => {
    const topicName =
      draftTitle.trim() || (pdf ? pdf.name.replace(/\.pdf$/i, '') : 'Class Study Deck');
    onGenerateFromNote({
      topic: topicName,
      courseId: draftCourseId,
      notes: draftContent,
      pdfBase64: pdf?.base64,
      pdfName: pdf?.name,
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[580px]">
      {/* Hidden PDF file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          void handlePdfPick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Left Column: Notes grouped under courses */}
      <div className="lg:col-span-4 xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Class Notes
            </h2>
            <button
              type="button"
              onClick={() => startNewNote()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses or notes..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto max-h-[540px] divide-y divide-slate-100 dark:divide-slate-800/80">
          {groupedNotes.length === 0 ? (
            <p className="p-5 text-xs text-slate-500 dark:text-slate-400 text-center leading-relaxed">
              {search.trim()
                ? 'No matching notes found.'
                : 'Write class prep notes or save important points directly from Gemini.'}
            </p>
          ) : (
            groupedNotes.map((group) => {
              const isExpanded = Boolean(search.trim()) || !collapsedGroups.has(group.key);
              return (
                <section key={group.key} aria-label={`${group.code} notes`}>
                  {/* Course section header */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-50/80 dark:bg-slate-900/50">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.key)}
                      aria-expanded={isExpanded}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      {group.color && (
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: group.color }}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {group.code}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
                            {group.notes.length}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {group.name}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => startNewNote(group.courseId)}
                      title={`New note in ${group.code}`}
                      aria-label={`New note in ${group.code}`}
                      className="p-1 rounded-md text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Course notes list */}
                  {isExpanded && (
                    <div className="divide-y divide-slate-100/80 dark:divide-slate-800/50">
                      {group.notes.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => startNewNote(group.courseId)}
                          className="w-full text-left pl-8 pr-4 py-2.5 text-xs text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
                        >
                          + Add first note for {group.code}
                        </button>
                      ) : (
                        group.notes.map((note) => {
                          const isSelected = !creatingNew && note.id === selectedId;
                          return (
                            <button
                              key={note.id}
                              type="button"
                              onClick={() => selectNote(note)}
                              className={`w-full text-left pl-8 pr-3.5 py-2.5 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-teal-50/90 dark:bg-teal-950/35'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p
                                  className={`text-sm font-medium truncate ${
                                    isSelected
                                      ? 'text-teal-800 dark:text-teal-200'
                                      : 'text-slate-900 dark:text-white'
                                  }`}
                                >
                                  {note.title}
                                </p>
                                {note.pinned && <Pin className="w-3 h-3 text-teal-500 shrink-0" />}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                {note.classDate ? formatShortDate(note.classDate) : 'No date'}
                                {note.content ? ` · ${note.content.replace(/\s+/g, ' ').slice(0, 42)}` : ''}
                              </p>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>

      {/* Main Column: Note Editor & Study with Gemini */}
      <div className="lg:col-span-8 xl:col-span-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] flex flex-col overflow-hidden">
        {/* Workspace Toolbar */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Editor / Study with Gemini Switch */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90">
              <button
                type="button"
                onClick={() => setPane('editor')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  pane === 'editor'
                    ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Note Editor
              </button>
              <button
                type="button"
                onClick={() => setPane('study')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  pane === 'study'
                    ? 'bg-white dark:bg-[#0E151B] text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                Study with Gemini
              </button>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-400 dark:hover:border-teal-600 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              {pdf ? 'Replace PDF' : 'Upload PDF'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {(pdf || draftContent.trim().length > 10) && (
              <button
                type="button"
                onClick={openFlashcardsFromSource}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                Make flashcards
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || !draftTitle.trim()}
              className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {saving ? 'Saving...' : savedNotice ?? 'Save note'}
            </button>
          </div>
        </div>

        {/* Attached PDF Banner */}
        {(pdf || pdfError) && (
          <div className="px-4 sm:px-5 py-2.5 bg-slate-50/90 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            {pdf ? (
              <>
                <span className="text-slate-700 dark:text-slate-200 truncate">
                  Attached PDF: <strong className="font-medium">{pdf.name}</strong>{' '}
                  <span className="text-slate-400 font-mono">({formatBytes(pdf.sizeBytes)})</span>
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-slate-400 hidden sm:inline">Session-only · Ready for Gemini</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPdf(null);
                      setMessages([]);
                    }}
                    aria-label="Remove attached PDF"
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              </>
            ) : (
              <span className="text-rose-600 dark:text-rose-400">{pdfError}</span>
            )}
          </div>
        )}

        {/* Note Editor Pane */}
        {pane === 'editor' && (
          <div className="flex-1 flex flex-col">
            <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Course for note"
                  value={draftCourseId}
                  onChange={(e) => setDraftCourseId(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <option value="">General note</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  aria-label="Upcoming class date"
                  value={draftClassDate}
                  onChange={(e) => setDraftClassDate(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-700 dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={() => setDraftPinned((p) => !p)}
                  aria-label={draftPinned ? 'Unpin note' : 'Pin note'}
                  className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                    draftPinned
                      ? 'border-teal-300 bg-teal-50 text-teal-600 dark:border-teal-700 dark:bg-teal-950/40 dark:text-teal-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>
              </div>
              {!creatingNew && selectedId && (
                <button
                  type="button"
                  onClick={() => void handleDelete(selectedId)}
                  aria-label="Delete note"
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>

            <div className="flex-1 p-5 md:p-6 flex flex-col gap-3">
              <input
                type="text"
                maxLength={160}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Note title (e.g., Chapter 4 Lecture Notes)"
                className="w-full font-display text-xl font-semibold bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
              <textarea
                value={draftContent}
                maxLength={12000}
                onChange={(e) => setDraftContent(e.target.value)}
                placeholder="Write lecture notes, questions for upcoming classes, or save key points from your uploaded PDFs with Gemini..."
                className="flex-1 min-h-[360px] w-full bg-transparent text-sm leading-relaxed text-slate-700 dark:text-slate-300 placeholder:text-slate-400 focus:outline-none resize-none"
              />
            </div>
          </div>
        )}

        {/* Study with Gemini Pane */}
        {pane === 'study' && (
          <div className="flex-1 flex flex-col min-h-[460px]">
            {/* Quick action chips */}
            <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={asking}
                onClick={() =>
                  void askGemini(
                    pdf
                      ? 'Summarize the most important concepts and takeaways from this PDF.'
                      : 'Summarize the key points from my class note.',
                    'summary',
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-500/15 hover:text-teal-700 dark:hover:text-teal-300 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Summarize
              </button>
              <button
                type="button"
                disabled={asking}
                onClick={() =>
                  void askGemini(
                    'Extract structured study notes with clear headings and bullet points covering all important facts, definitions, and takeaways.',
                    'notes',
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-500/15 hover:text-teal-700 dark:hover:text-teal-300 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Extract key notes
              </button>
              <button
                type="button"
                disabled={asking}
                onClick={() =>
                  void askGemini(
                    'Quiz me with 4 practice exam questions based on this material, with short answers listed at the bottom.',
                    'quiz',
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-500/15 hover:text-teal-700 dark:hover:text-teal-300 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Quiz me
              </button>
              <button
                type="button"
                disabled={asking}
                onClick={() =>
                  void askGemini(
                    'Explain the hardest concepts in this material in plain, beginner-friendly language with simple examples.',
                    'chat',
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-500/15 hover:text-teal-700 dark:hover:text-teal-300 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Explain simpler
              </button>
            </div>

            {/* Conversation feed */}
            <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[420px]">
              {messages.length === 0 ? (
                <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center gap-4 px-4">
                  <div className="space-y-1.5 max-w-md">
                    <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {pdf ? `Ready to study ${pdf.name}` : 'Study your PDFs and notes with Gemini'}
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                      {pdf
                        ? 'Ask a question below, summarize the chapters, extract clean notes to save, or generate editable flashcards.'
                        : 'Upload a lecture PDF (up to 15 MB) to ask questions, save key takeaways straight into your notes, and build flashcards.'}
                    </p>
                  </div>
                  {!pdf && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold cursor-pointer"
                    >
                      <FileUp className="w-4 h-4" />
                      Upload lecture PDF
                    </button>
                  )}
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {msg.text}
                    </div>
                    {msg.role === 'assistant' && (
                      <div className="flex items-center gap-3 mt-1.5 px-1">
                        <button
                          type="button"
                          onClick={() => void appendPointsToNote(msg.text)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          Save to note
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onGenerateFromNote({
                              topic: draftTitle.trim() || (pdf ? pdf.name.replace(/\.pdf$/i, '') : 'Study Deck'),
                              courseId: draftCourseId,
                              notes: msg.text,
                              pdfBase64: pdf?.base64,
                              pdfName: pdf?.name,
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          Turn into flashcards
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}

              {asking && (
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                  Reading and thinking...
                </div>
              )}

              {studyError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl px-3.5 py-2.5">
                  {studyError}
                </p>
              )}
            </div>

            {/* Prompt input bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void askGemini(question, 'chat');
              }}
              className="p-3 sm:p-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={2000}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={
                  pdf
                    ? `Ask anything about ${pdf.name}...`
                    : 'Ask a question about your note or upload a PDF...'
                }
                className="flex-1 px-4 py-2.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                aria-label="Send question"
                className="w-10 h-10 rounded-full bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
