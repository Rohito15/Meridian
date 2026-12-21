import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileUp,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { Course, Flashcard, FlashcardMastery } from '../types';
import type { FlashcardSeedPayload } from './NotesView';

interface DraftCard {
  front: string;
  back: string;
  hint: string;
}

interface FlashcardsViewProps {
  courses: Course[];
  flashcards: Flashcard[];
  seedNotePayload: FlashcardSeedPayload | null;
  onClearSeedPayload: () => void;
  onSaveCardsBatch: (
    items: Omit<Flashcard, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>[],
  ) => Promise<void>;
  onUpdateCard: (
    cardId: string,
    patch: Pick<Flashcard, 'courseId' | 'deckName' | 'front' | 'back' | 'hint' | 'mastery'>,
  ) => Promise<void>;
  onUpdateMastery: (cardId: string, mastery: FlashcardMastery) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
}

const MAX_PDF_BYTES = 15 * 1024 * 1024;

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

export function FlashcardsView({
  courses,
  flashcards,
  seedNotePayload,
  onClearSeedPayload,
  onSaveCardsBatch,
  onUpdateCard,
  onUpdateMastery,
  onDeleteCard,
}: FlashcardsViewProps) {
  const [tab, setTab] = useState<'study' | 'generate' | 'manual'>('study');
  const [selectedDeck, setSelectedDeck] = useState<string>('');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);

  // Generator state
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [topic, setTopic] = useState('');
  const [genCourseId, setGenCourseId] = useState(courses[0]?.id ?? '');
  const [notesInput, setNotesInput] = useState('');
  const [pdfBase64, setPdfBase64] = useState<string | undefined>(undefined);
  const [pdfName, setPdfName] = useState<string | undefined>(undefined);
  const [count, setCount] = useState(6);
  const [difficulty, setDifficulty] = useState<'Foundations' | 'Intermediate' | 'Exam Prep'>('Intermediate');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [previewCards, setPreviewCards] = useState<DraftCard[]>([]);
  const [savingBatch, setSavingBatch] = useState(false);

  // Edit saved card modal
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [editDeck, setEditDeck] = useState('');
  const [editCourseId, setEditCourseId] = useState('');
  const [editFront, setEditFront] = useState('');
  const [editBack, setEditBack] = useState('');
  const [editHint, setEditHint] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Manual card state
  const [manualDeck, setManualDeck] = useState('');
  const [manualCourseId, setManualCourseId] = useState(courses[0]?.id ?? '');
  const [manualFront, setManualFront] = useState('');
  const [manualBack, setManualBack] = useState('');
  const [manualHint, setManualHint] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  // Accept handoff from NotesView (supports PDF + note text!)
  useEffect(() => {
    if (seedNotePayload) {
      setTab('generate');
      setTopic(seedNotePayload.topic);
      setGenCourseId(seedNotePayload.courseId);
      setNotesInput(seedNotePayload.notes);
      setPdfBase64(seedNotePayload.pdfBase64);
      setPdfName(seedNotePayload.pdfName);
      setGenError(null);
      setPreviewCards([]);
      onClearSeedPayload();
    }
  }, [seedNotePayload, onClearSeedPayload]);

  const decks = useMemo(() => {
    const map = new Map<string, Flashcard[]>();
    for (const card of flashcards) {
      const list = map.get(card.deckName) ?? [];
      list.push(card);
      map.set(card.deckName, list);
    }
    return Array.from(map.entries()).map(([name, cards]) => {
      const mastered = cards.filter((c) => c.mastery === 'mastered').length;
      const course = courseMap.get(cards[0]?.courseId ?? '');
      return { name, cards, mastered, courseCode: course?.code ?? 'General' };
    });
  }, [flashcards, courseMap]);

  const activeDeck = decks.find((d) => d.name === selectedDeck) ?? decks[0] ?? null;
  const activeCards = activeDeck?.cards ?? [];
  const safeIndex = activeCards.length > 0 ? Math.min(cardIndex, activeCards.length - 1) : 0;
  const currentCard = activeCards[safeIndex] ?? null;

  const handleGenPdfPick = async (file: File | undefined) => {
    setGenError(null);
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setGenError('Please choose a PDF file.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setGenError('PDF must be 15 MB or smaller.');
      return;
    }
    try {
      const b64 = await readFileAsBase64(file);
      setPdfBase64(b64);
      setPdfName(file.name);
      if (!topic.trim()) setTopic(file.name.replace(/\.pdf$/i, '').slice(0, 100));
    } catch {
      setGenError('Could not read the selected PDF.');
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    setGenError(null);
    setPreviewCards([]);
    try {
      const courseName = courseMap.get(genCourseId)?.name ?? '';
      const res = await fetch('/api/flashcards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          notes: notesInput.trim(),
          courseName,
          count,
          difficulty,
          pdfBase64,
          pdfName,
        }),
      });
      const data = (await res.json()) as { cards?: DraftCard[]; error?: string };
      if (!res.ok || !data.cards) {
        setGenError(data.error || 'Could not generate flashcards right now.');
        return;
      }
      setPreviewCards(data.cards);
    } catch {
      setGenError('Network error reaching the flashcard generator.');
    } finally {
      setGenerating(false);
    }
  };

  const updatePreviewCard = (index: number, patch: Partial<DraftCard>) => {
    setPreviewCards((prev) => prev.map((card, i) => (i === index ? { ...card, ...patch } : card)));
  };

  const removePreviewCard = (index: number) => {
    setPreviewCards((prev) => prev.filter((_, i) => i !== index));
  };

  const saveGeneratedDeck = async () => {
    const valid = previewCards.filter((c) => c.front.trim() && c.back.trim());
    if (valid.length === 0) return;
    setSavingBatch(true);
    try {
      const deckName = topic.trim().slice(0, 100) || 'Study Deck';
      await onSaveCardsBatch(
        valid.map((c) => ({
          courseId: genCourseId,
          deckName,
          front: c.front,
          back: c.back,
          hint: c.hint || '',
          mastery: 'new',
        })),
      );
      setPreviewCards([]);
      setSelectedDeck(deckName);
      setCardIndex(0);
      setFlipped(false);
      setTab('study');
    } finally {
      setSavingBatch(false);
    }
  };

  const openEditSavedCard = (card: Flashcard) => {
    setEditingCard(card);
    setEditDeck(card.deckName);
    setEditCourseId(card.courseId);
    setEditFront(card.front);
    setEditBack(card.back);
    setEditHint(card.hint);
  };

  const handleSaveCardEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard || !editFront.trim() || !editBack.trim()) return;
    setSavingEdit(true);
    try {
      await onUpdateCard(editingCard.id, {
        courseId: editCourseId,
        deckName: editDeck.trim() || editingCard.deckName,
        front: editFront.trim(),
        back: editBack.trim(),
        hint: editHint.trim(),
        mastery: editingCard.mastery,
      });
      setSelectedDeck(editDeck.trim() || editingCard.deckName);
      setEditingCard(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualFront.trim() || !manualBack.trim()) return;
    setSavingManual(true);
    try {
      const deckName = manualDeck.trim() || 'Quick Study Deck';
      await onSaveCardsBatch([
        {
          courseId: manualCourseId,
          deckName,
          front: manualFront,
          back: manualBack,
          hint: manualHint,
          mastery: 'new',
        },
      ]);
      setManualFront('');
      setManualBack('');
      setManualHint('');
      setSelectedDeck(deckName);
      setCardIndex(0);
      setFlipped(false);
      setTab('study');
    } finally {
      setSavingManual(false);
    }
  };

  const rateCard = async (mastery: FlashcardMastery) => {
    if (!currentCard) return;
    await onUpdateMastery(currentCard.id, mastery);
    setFlipped(false);
    setShowHint(false);
    if (activeCards.length > 1) {
      setCardIndex((prev) => (prev + 1) % activeCards.length);
    }
  };

  return (
    <div className="space-y-6">
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          void handleGenPdfPick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Segmented header tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 w-fit">
          <button
            type="button"
            onClick={() => setTab('study')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'study'
                ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Study decks ({decks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('generate')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'generate'
                ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            Generate from PDF / topic
          </button>
          <button
            type="button"
            onClick={() => setTab('manual')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'manual'
                ? 'bg-white dark:bg-[#0E151B] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Add manually
          </button>
        </div>
      </div>

      {/* STUDY MODE */}
      {tab === 'study' && (
        <>
          {decks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E151B] p-12 text-center space-y-3">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                No flashcard decks yet
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Upload a PDF or paste class notes to generate editable flashcards with Gemini, or create cards manually.
              </p>
              <button
                type="button"
                onClick={() => setTab('generate')}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold cursor-pointer mt-2"
              >
                <Wand2 className="w-4 h-4" />
                Generate first deck
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-4 space-y-2.5">
                {decks.map((deck) => {
                  const pct = Math.round((deck.mastered / deck.cards.length) * 100);
                  const isActive = activeDeck?.name === deck.name;
                  return (
                    <button
                      key={deck.name}
                      type="button"
                      onClick={() => {
                        setSelectedDeck(deck.name);
                        setCardIndex(0);
                        setFlipped(false);
                        setShowHint(false);
                      }}
                      className={`w-full text-left rounded-2xl border p-4 transition-colors cursor-pointer space-y-2 ${
                        isActive
                          ? 'border-teal-400 dark:border-teal-600 bg-teal-50/50 dark:bg-teal-950/25'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-display text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                          {deck.name}
                        </p>
                        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          {deck.cards.length}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {deck.courseCode} · {deck.mastered} mastered ({pct}%)
                      </p>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-8 space-y-5">
                {/* 3D Flip Card Stage */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-6 md:p-8 flex flex-col items-center gap-6">
                  {currentCard && (
                    <>
                      <div className="w-full flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium truncate">{activeDeck?.name}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums mr-1">
                            {safeIndex + 1} / {activeCards.length} · {currentCard.mastery}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditSavedCard(currentCard)}
                            aria-label="Edit flashcard"
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteCard(currentCard.id)}
                            aria-label="Delete flashcard"
                            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div
                        onClick={() => setFlipped((f) => !f)}
                        role="button"
                        tabIndex={0}
                        aria-label={flipped ? 'Show question' : 'Show answer'}
                        onKeyDown={(e) => {
                          if (e.key === ' ' || e.key === 'Enter') {
                            e.preventDefault();
                            setFlipped((f) => !f);
                          }
                        }}
                        className="w-full max-w-xl h-72 sm:h-80 perspective-1000 cursor-pointer select-none"
                      >
                        <div
                          className={`relative w-full h-full transition-transform duration-500 ease-in-out preserve-3d ${
                            flipped ? 'rotate-y-180' : ''
                          }`}
                        >
                          <div
                            aria-hidden={flipped}
                            className={`absolute inset-0 backface-hidden flashcard-front rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131C24] shadow-sm p-6 sm:p-8 flex flex-col transition-opacity duration-100 delay-150 ${
                              flipped ? 'opacity-0 pointer-events-none z-0' : 'opacity-100 z-10'
                            }`}
                          >
                            <div className="w-full max-h-full overflow-y-auto my-auto flex flex-col items-center text-center gap-4">
                              <span className="text-xs font-semibold tracking-wide uppercase text-teal-600 dark:text-teal-400">
                                Question
                              </span>
                              <p className="font-display text-xl md:text-2xl font-medium text-slate-900 dark:text-white leading-snug">
                                {currentCard.front}
                              </p>
                              <span className="text-xs text-slate-400 flex items-center gap-1.5 mt-2">
                                <RotateCw className="w-3 h-3" />
                                Click card to flip
                              </span>
                            </div>
                          </div>

                          <div
                            aria-hidden={!flipped}
                            className={`absolute inset-0 backface-hidden flashcard-back rounded-2xl border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-[#0D262B] shadow-sm p-6 sm:p-8 flex flex-col transition-opacity duration-100 delay-150 ${
                              flipped ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
                            }`}
                          >
                            <div className="w-full max-h-full overflow-y-auto my-auto flex flex-col items-center text-center gap-4">
                              <span className="text-xs font-semibold tracking-wide uppercase text-emerald-700 dark:text-emerald-300">
                                Answer
                              </span>
                              <p className="text-base md:text-lg font-medium text-slate-900 dark:text-slate-50 leading-relaxed whitespace-pre-line">
                                {currentCard.back}
                              </p>
                              <span className="text-xs text-teal-700/70 dark:text-teal-300/70 flex items-center gap-1.5 mt-2">
                                <RotateCw className="w-3 h-3" />
                                Click card to see question
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {currentCard.hint && !flipped && (
                        <button
                          type="button"
                          onClick={() => setShowHint((h) => !h)}
                          className="text-xs text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 cursor-pointer"
                        >
                          {showHint ? `Hint: ${currentCard.hint}` : 'Show hint'}
                        </button>
                      )}

                      <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-3 pt-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setFlipped(false);
                              setShowHint(false);
                              setCardIndex((prev) => (prev - 1 + activeCards.length) % activeCards.length);
                            }}
                            aria-label="Previous card"
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFlipped(false);
                              setShowHint(false);
                              setCardIndex((prev) => (prev + 1) % activeCards.length);
                            }}
                            aria-label="Next card"
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void rateCard('learning')}
                            className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-medium cursor-pointer"
                          >
                            Still learning
                          </button>
                          <button
                            type="button"
                            onClick={() => void rateCard('good')}
                            className="px-3 py-1.5 rounded-lg border border-cyan-300 dark:border-cyan-800 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 text-xs font-medium cursor-pointer"
                          >
                            Good
                          </button>
                          <button
                            type="button"
                            onClick={() => void rateCard('mastered')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            Mastered
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Deck card list for quick editing */}
                {activeCards.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        Cards in this deck ({activeCards.length})
                      </h3>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-64 overflow-y-auto">
                      {activeCards.map((card, i) => (
                        <div
                          key={card.id}
                          className="px-5 py-3 flex items-start justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/30"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setCardIndex(i);
                              setFlipped(false);
                            }}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {card.front}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {card.back}
                            </p>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditSavedCard(card)}
                              aria-label={`Edit ${card.front}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteCard(card.id)}
                              aria-label={`Delete ${card.front}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* AI GENERATOR */}
      {tab === 'generate' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={(e) => void handleGenerate(e)}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                AI Flashcard Generator
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Upload a lecture PDF, paste notes, or enter a topic — edit any card before saving.
              </p>
            </div>

            {/* Attached PDF picker */}
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-3 flex items-center justify-between gap-3">
              <div className="min-w-0 text-xs">
                {pdfName ? (
                  <p className="text-slate-800 dark:text-slate-200 truncate font-medium">
                    PDF: {pdfName}
                  </p>
                ) : (
                  <p className="text-slate-500 dark:text-slate-400">
                    Optional: attach a PDF (max 15 MB)
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {pdfName && (
                  <button
                    type="button"
                    onClick={() => {
                      setPdfBase64(undefined);
                      setPdfName(undefined);
                    }}
                    className="text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  {pdfName ? 'Change' : 'Upload PDF'}
                </button>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Deck topic
              </span>
              <input
                required
                maxLength={100}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Eigenvalues & Diagonalization"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>

            <div className="grid grid-cols-3 gap-3">
              <label className="col-span-2 block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Course
                </span>
                <select
                  value={genCourseId}
                  onChange={(e) => setGenCourseId(e.target.value)}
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
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Cards
                </span>
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                >
                  {[4, 6, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Difficulty
              </span>
              <select
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as 'Foundations' | 'Intermediate' | 'Exam Prep')
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="Foundations">Foundations</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Exam Prep">Exam Prep</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Extra notes (optional)
              </span>
              <textarea
                rows={4}
                maxLength={12000}
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="Paste additional notes or key takeaways..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white resize-none"
              />
            </label>

            {genError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-3 py-2">
                {genError}
              </p>
            )}

            <button
              type="submit"
              disabled={generating || !topic.trim()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating cards...
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  Generate flashcards
                </>
              )}
            </button>
          </form>

          {/* Editable Preview Pane */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Edit &amp; Preview ({previewCards.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tweak any question, answer, or hint before saving your deck
                </p>
              </div>
              {previewCards.length > 0 && (
                <button
                  type="button"
                  disabled={savingBatch}
                  onClick={() => void saveGeneratedDeck()}
                  className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {savingBatch ? 'Saving...' : 'Save deck'}
                </button>
              )}
            </div>

            <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[580px]">
              {previewCards.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-12">
                  Generated flashcards will appear here so you can edit them before saving.
                </p>
              ) : (
                previewCards.map((card, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-slate-400">Card {i + 1}</span>
                      <button
                        type="button"
                        onClick={() => removePreviewCard(i)}
                        aria-label={`Remove card ${i + 1}`}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={360}
                      value={card.front}
                      onChange={(e) => updatePreviewCard(i, { front: e.target.value })}
                      placeholder="Question / prompt"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] text-sm font-medium text-slate-900 dark:text-white"
                    />
                    <textarea
                      rows={2}
                      maxLength={800}
                      value={card.back}
                      onChange={(e) => updatePreviewCard(i, { back: e.target.value })}
                      placeholder="Answer"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] text-sm text-slate-700 dark:text-slate-200 resize-none"
                    />
                    <input
                      type="text"
                      maxLength={240}
                      value={card.hint}
                      onChange={(e) => updatePreviewCard(i, { hint: e.target.value })}
                      placeholder="Hint (optional)"
                      className="w-full px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E151B] text-xs text-teal-700 dark:text-teal-400"
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MANUAL CARD */}
      {tab === 'manual' && (
        <form
          onSubmit={(e) => void handleAddManual(e)}
          className="max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Add a flashcard manually
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Deck name
              </span>
              <input
                required
                maxLength={100}
                value={manualDeck}
                onChange={(e) => setManualDeck(e.target.value)}
                placeholder="Midterm Review"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Course
              </span>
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
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Front (question)
            </span>
            <textarea
              required
              rows={2}
              maxLength={360}
              value={manualFront}
              onChange={(e) => setManualFront(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white resize-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Back (answer)
            </span>
            <textarea
              required
              rows={3}
              maxLength={800}
              value={manualBack}
              onChange={(e) => setManualBack(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white resize-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Hint (optional)
            </span>
            <input
              maxLength={240}
              value={manualHint}
              onChange={(e) => setManualHint(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
            />
          </label>

          <button
            type="submit"
            disabled={savingManual}
            className="px-5 py-2.5 rounded-full bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {savingManual ? 'Saving...' : 'Save flashcard'}
          </button>
        </form>
      )}

      {/* Edit Saved Flashcard Modal */}
      {editingCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151B] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Edit flashcard
              </h2>
              <button
                type="button"
                onClick={() => setEditingCard(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveCardEdit(e)} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Deck</span>
                  <input
                    required
                    maxLength={100}
                    value={editDeck}
                    onChange={(e) => setEditDeck(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Course</span>
                  <select
                    value={editCourseId}
                    onChange={(e) => setEditCourseId(e.target.value)}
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
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Front (question)
                </span>
                <textarea
                  required
                  rows={2}
                  maxLength={360}
                  value={editFront}
                  onChange={(e) => setEditFront(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white resize-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Back (answer)
                </span>
                <textarea
                  required
                  rows={3}
                  maxLength={800}
                  value={editBack}
                  onChange={(e) => setEditBack(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white resize-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Hint (optional)
                </span>
                <input
                  maxLength={240}
                  value={editHint}
                  onChange={(e) => setEditHint(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </label>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCard(null)}
                  className="px-4 py-2 rounded-full text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-full bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
