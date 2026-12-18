"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { getCategories } from "@/services/trivia";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { TriviaQuestion } from "@/lib/trivia/schemas";
// import { fetchOpenTdbQuestions } from "@/lib/opentdb";
import ManualQuestionForm from "./ManualQuestionForm";
import { Label } from "@/components/ui/label";
import Loader from "./Loader";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GripVertical,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import FileUploadForm from "./FileUploadForm";
import AiQuestionForm from "./AiQuestionForm";
import {
  exportDeckToPdf,
  exportDeckToPptx,
  type TriviaRound,
} from "@/lib/exportDeck";
import BankQuestionForm from "./BankQuestionForm";
import OpenTdbForm from "./OpenTdbForm";
import DraftsModal, { type SavedDeckDraft } from "./DraftsModal";

interface Category {
  id: number;
  name: string;
}

type QuestionSource = "bank" | "opentdb" | "manual" | "upload" | "ai";
type SlideKind =
  | "session_start"
  | "session_instructions"
  | "session_categories"
  | "round_intro"
  | "question"
  | "round_answers"
  | "complete";

interface PresentationSlide {
  id: string;
  kind: SlideKind;
  roundIndex: number;
  round: TriviaRound;
  questionIndex?: number;
  question?: TriviaQuestion;
  questionCategory?: string;
}

const SOURCE_META: Record<
  QuestionSource,
  { label: string; hint: string; badgeLabel: string }
> = {
  bank: {
    label: "Question Bank",
    hint: "Pull curated & community-uploaded questions from our question bank.",
    badgeLabel: "Bank",
  },
  ai: {
    label: "AI Generator",
    hint: "Generate trivia from topics, documents, or custom prompt concepts.",
    badgeLabel: "AI",
  },
  opentdb: {
    label: "OpenTDB API",
    hint: "Pull curated questions from public categories and difficulty tiers.",
    badgeLabel: "OpenTDB",
  },
  manual: {
    label: "Create Question (Manual)",
    hint: "Write custom multiple-choice, true/false, or open-ended questions.",
    badgeLabel: "Manual",
  },
  upload: {
    label: "Upload File to Bank (CSV / PDF / PPTX)",
    hint: "Save past trivia decks, spreadsheets, or slide exports into the question bank.",
    badgeLabel: "Upload",
  },
};

const SESSION_INSTRUCTIONS = [
  "Listen or read each question aloud as it appears on screen.",
  "Players or teams record or lock in their answers before moving to the next question.",
  "Answers are revealed together at the end of each round.",
  "Use ← and → arrow keys or the slide buttons below to pace the session.",
];

const INITIAL_ROUNDS: TriviaRound[] = [
  {
    id: "round-1",
    name: "Round 1",
    categories: [],
    questions: [],
  },
];

const MAX_QUESTIONS_PER_ROUND = 10;
const ACTIVE_DRAFT_STORAGE_KEY = "trivia-builder:active-draft-id";
const ANON_OWNER_STORAGE_KEY = "trivia-builder:anon-owner";

function getOrCreateAnonOwnerKey(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(ANON_OWNER_STORAGE_KEY);
    if (existing) return existing;
    const next = `anon:${crypto.randomUUID()}`;
    window.localStorage.setItem(ANON_OWNER_STORAGE_KEY, next);
    return next;
  } catch {
    return null;
  }
}

function buildDeckSnapshot(
  title: string,
  currentActiveRoundId: string,
  currentRounds: TriviaRound[],
): string {
  return JSON.stringify({
    title,
    activeRoundId: currentActiveRoundId,
    rounds: currentRounds,
  });
}

function resolveQuestionCategory(
  question: TriviaQuestion,
  round: TriviaRound,
): string {
  const rawCategory = (question as TriviaQuestion & { category?: unknown })
    .category;
  if (typeof rawCategory === "string" && rawCategory.trim().length > 0) {
    return rawCategory.trim();
  }
  if (round.categories.length === 1) {
    return round.categories[0];
  }
  if (round.categories.length > 0) {
    return round.categories[0];
  }
  return round.name;
}

export default function QuestionForm() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<string>("");
  const [amount, setAmount] = useState<number | "">("");
  const [type, setType] = useState<string>("");

  // Question Bank state
  const [bankCategories, setBankCategories] = useState<string[]>([]);

  // Builder, studio & session states
  const [sourceTab, setSourceTab] = useState<QuestionSource>("bank");
  const [isSessionActive, setIsSessionActive] = useState(false);

  const [deckTitle, setDeckTitle] = useState("Trivia Deck");
  const [rounds, setRounds] = useState<TriviaRound[]>(INITIAL_ROUNDS);
  const [activeRoundId, setActiveRoundId] = useState<string>("round-1");
  const [searchQuery, setSearchQuery] = useState("");
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "dirty">(
    "saved",
  );

  // Slide deck presentation state
  const [sessionRounds, setSessionRounds] = useState<TriviaRound[]>([]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const slideStageRef = useRef<HTMLDivElement | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Save draft deck state
  const [ownerKey] = useState<string | null>(() => getOrCreateAnonOwnerKey());
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const isHydratingDraftRef = useRef(false);
  const lastSavedSnapshotRef = useRef<string>(
    buildDeckSnapshot("Trivia Deck", "round-1", INITIAL_ROUNDS),
  );
  const savingPromiseRef = useRef<Promise<void> | null>(null);
  const pendingSaveRef = useRef<{ silent: boolean } | null>(null);

  const activeRound = useMemo(
    () => rounds.find((r) => r.id === activeRoundId) ?? rounds[0],
    [rounds, activeRoundId],
  );

  const totalQuestionsCount = useMemo(
    () => rounds.reduce((sum, r) => sum + r.questions.length, 0),
    [rounds],
  );

  const allSessionCategories = useMemo(() => {
    const set = new Set<string>();
    sessionRounds.forEach((r) => {
      r.categories.forEach((cat) => set.add(cat));
      r.questions.forEach((q) => {
        const rawCategory = (q as TriviaQuestion & { category?: unknown })
          .category;
        if (typeof rawCategory === "string" && rawCategory.trim().length > 0) {
          set.add(rawCategory.trim());
        }
      });
    });
    return Array.from(set);
  }, [sessionRounds]);

  const presentationSlides = useMemo<PresentationSlide[]>(() => {
    if (sessionRounds.length === 0) return [];

    const firstRound = sessionRounds[0];
    const lastRound = sessionRounds[sessionRounds.length - 1];

    const slides: PresentationSlide[] = [
      {
        id: "session-start",
        kind: "session_start",
        roundIndex: 0,
        round: firstRound,
      },
      {
        id: "session-instructions",
        kind: "session_instructions",
        roundIndex: 0,
        round: firstRound,
      },
      {
        id: "session-categories",
        kind: "session_categories",
        roundIndex: 0,
        round: firstRound,
      },
    ];

    sessionRounds.forEach((round, rIdx) => {
      slides.push({
        id: `${round.id}-intro`,
        kind: "round_intro",
        roundIndex: rIdx,
        round,
      });

      round.questions.forEach((question, qIdx) => {
        slides.push({
          id: `${round.id}-q-${question.id}-${qIdx}`,
          kind: "question",
          roundIndex: rIdx,
          round,
          questionIndex: qIdx,
          question,
          questionCategory: resolveQuestionCategory(question, round),
        });
      });

      slides.push({
        id: `${round.id}-answers`,
        kind: "round_answers",
        roundIndex: rIdx,
        round,
      });
    });

    slides.push({
      id: "session-complete",
      kind: "complete",
      roundIndex: sessionRounds.length - 1,
      round: lastRound,
    });

    return slides;
  }, [sessionRounds]);

  const currentSlide = presentationSlides[slideIndex];
  const slideProgress =
    presentationSlides.length > 0
      ? ((slideIndex + 1) / presentationSlides.length) * 100
      : 0;

  const roundQuestions = activeRound?.questions ?? [];

  const totalPoints = useMemo(
    () => roundQuestions.reduce((sum, q) => sum + (q.points ?? 10), 0),
    [roundQuestions],
  );

  const filteredQuestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return roundQuestions;
    return roundQuestions.filter((q) => {
      const inPrompt = q.prompt.toLowerCase().includes(query);
      const inOptions = q.options.some((o) =>
        o.text.toLowerCase().includes(query),
      );
      return inPrompt || inOptions;
    });
  }, [roundQuestions, searchQuery]);

  const loadBankCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/bank-questions?meta=categories");
      if (!res.ok) return;
      const data = await res.json();
      const cats: string[] = Array.isArray(data?.categories)
        ? data.categories
        : [];
      setBankCategories(cats);
    } catch (err) {
      console.error("Failed to load bank categories:", err);
    }
  }, []);

  useEffect(() => {
    async function loadCategories() {
      setLoading(true);
      try {
        const [tdbData] = await Promise.all([
          getCategories(),
          loadBankCategories(),
        ]);
        setCategories(tdbData);
      } catch (err) {
        console.error("Failed to load categories:", err);
      } finally {
        setLoading(false);
      }
    }
    loadCategories();
  }, [loadBankCategories]);

  // Auto-resume active draft on reload
  useEffect(() => {
    let savedId: string | null = null;
    try {
      savedId = window.localStorage.getItem(ACTIVE_DRAFT_STORAGE_KEY);
    } catch {
      savedId = null;
    }
    if (!savedId) return;

    let cancelled = false;

    fetch(`/api/decks/${encodeURIComponent(savedId)}`)
      .then(async (res) => {
        if (res.status === 404) {
          try {
            window.localStorage.removeItem(ACTIVE_DRAFT_STORAGE_KEY);
          } catch {
            // Ignore storage errors
          }
          return null;
        }
        if (!res.ok) return null;
        const data = await res.json().catch(() => ({}));
        return data?.deck ?? null;
      })
      .then((deck) => {
        if (cancelled || !deck) return;
        const nextRounds =
          Array.isArray(deck.rounds) && deck.rounds.length > 0
            ? deck.rounds
            : INITIAL_ROUNDS;
        const nextTitle = deck.title || "Trivia Deck";
        const nextActiveRoundId = deck.activeRoundId || nextRounds[0].id;

        isHydratingDraftRef.current = true;
        setDraftId(deck.id);
        setDeckTitle(nextTitle);
        setRounds(nextRounds);
        setActiveRoundId(nextActiveRoundId);
        setLastSavedAt(deck.updatedAt ? new Date(deck.updatedAt) : new Date());
        setSaveStatus("saved");
        lastSavedSnapshotRef.current = buildDeckSnapshot(
          nextTitle,
          nextActiveRoundId,
          nextRounds,
        );
      })
      .catch((err) => {
        console.error("Failed to auto-resume draft:", err);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const handleNextSlide = useCallback(() => {
    setSlideIndex((prev) =>
      Math.min(prev + 1, Math.max(0, presentationSlides.length - 1)),
    );
  }, [presentationSlides.length]);

  const handlePrevSlide = useCallback(() => {
    setSlideIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  useEffect(() => {
    if (!isSessionActive) return;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        handleNextSlide();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrevSlide();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSessionActive, handleNextSlide, handlePrevSlide]);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement && slideStageRef.current) {
        await slideStageRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.error("Fullscreen toggle failed:", err);
    }
  }

  const saveDraft = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;

      if (savingPromiseRef.current) {
        pendingSaveRef.current = {
          silent: (pendingSaveRef.current?.silent ?? true) && silent,
        };
        return savingPromiseRef.current;
      }

      const runSave = async (isSilent: boolean) => {
        const payloadId = draftId;
        const effectiveOwnerKey = ownerKey ?? getOrCreateAnonOwnerKey();
        const snapshotAtStart = buildDeckSnapshot(
          deckTitle,
          activeRoundId,
          rounds,
        );

        setSaveStatus("saving");
        if (!isSilent) setError("");

        try {
          const res = await fetch("/api/decks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: payloadId,
              ownerKey: effectiveOwnerKey,
              title: deckTitle,
              activeRoundId,
              rounds,
              status: "draft",
            }),
          });

          const data = await res.json().catch(() => ({}));

          if (res.status === 404 && payloadId) {
            setDraftId(null);
            try {
              window.localStorage.removeItem(ACTIVE_DRAFT_STORAGE_KEY);
            } catch {
              // Ignore storage errors
            }
            throw new Error(
              "Saved draft no longer exists. Click Save Draft again.",
            );
          }

          if (!res.ok) {
            throw new Error(data.error || "Could not save draft.");
          }

          const savedDeck = data.deck;
          if (savedDeck?.id) {
            setDraftId(savedDeck.id);
            try {
              window.localStorage.setItem(
                ACTIVE_DRAFT_STORAGE_KEY,
                savedDeck.id,
              );
            } catch {
              // Ignore storage errors
            }
          }

          lastSavedSnapshotRef.current = snapshotAtStart;
          setLastSavedAt(new Date());

          const currentSnapshot = buildDeckSnapshot(
            deckTitle,
            activeRoundId,
            rounds,
          );
          setSaveStatus(
            currentSnapshot === lastSavedSnapshotRef.current ? "saved" : "dirty",
          );
        } catch (err) {
          setSaveStatus("dirty");
          if (!isSilent) {
            setError(
              err instanceof Error ? err.message : "Failed to save draft.",
            );
          }
        }
      };

      const promise = (async () => {
        await runSave(silent);
        while (pendingSaveRef.current) {
          const next = pendingSaveRef.current;
          pendingSaveRef.current = null;
          await runSave(next.silent);
        }
      })().finally(() => {
        savingPromiseRef.current = null;
      });

      savingPromiseRef.current = promise;
      return promise;
    },
    [draftId, ownerKey, deckTitle, activeRoundId, rounds],
  );

  // Snapshot-gated debounced autosave (2.5s after real content changes)
  useEffect(() => {
    if (isHydratingDraftRef.current) {
      isHydratingDraftRef.current = false;
      return;
    }
    if (draftsOpen) return;

    const currentSnapshot = buildDeckSnapshot(deckTitle, activeRoundId, rounds);
    if (currentSnapshot === lastSavedSnapshotRef.current) {
      return;
    }
    if (!draftId && totalQuestionsCount === 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      void saveDraft({ silent: true });
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [
    deckTitle,
    activeRoundId,
    rounds,
    draftId,
    draftsOpen,
    totalQuestionsCount,
    saveDraft,
  ]);

  const remainingSlotsInRound = Math.max(
    0,
    MAX_QUESTIONS_PER_ROUND - roundQuestions.length,
  );

  function addQuestionsToActiveRound(
    newQuestions: TriviaQuestion[],
    addedCategoryNames: string[] = [],
  ) {
    if (!activeRound) return;

    const availableSlots = Math.max(
      0,
      MAX_QUESTIONS_PER_ROUND - activeRound.questions.length,
    );

    if (availableSlots === 0) {
      setError(
        `${activeRound.name} already has the maximum of ${MAX_QUESTIONS_PER_ROUND} questions. Add a new round or remove questions first.`,
      );
      return;
    }

    const trimmed = newQuestions.slice(0, availableSlots);
    if (trimmed.length < newQuestions.length) {
      setError(
        `Only ${trimmed.length} question${trimmed.length === 1 ? "" : "s"} added so ${activeRound.name} stays within the ${MAX_QUESTIONS_PER_ROUND}-question limit.`,
      );
    } else {
      setError("");
    }

    setRounds((prev) =>
      prev.map((r) => {
        if (r.id !== activeRound.id) return r;
        const updatedQuestions = [...r.questions, ...trimmed].map((q, idx) => ({
          ...q,
          order: idx,
        }));
        const updatedCategories = Array.from(
          new Set([...r.categories, ...addedCategoryNames]),
        );
        return {
          ...r,
          categories: updatedCategories,
          questions: updatedQuestions,
        };
      }),
    );
    setSaveStatus("dirty");
  }

  function handleAddManyQuestions(newQuestions: TriviaQuestion[]) {
    const groupedByRound = new Map<string, TriviaQuestion[]>();
    const ungrouped: TriviaQuestion[] = [];

    newQuestions.forEach((q) => {
      const rName = (q as TriviaQuestion & { roundName?: string }).roundName;
      if (rName) {
        if (!groupedByRound.has(rName)) groupedByRound.set(rName, []);
        groupedByRound.get(rName)!.push(q);
      } else {
        ungrouped.push(q);
      }
    });

    if (groupedByRound.size === 0) {
      addQuestionsToActiveRound(ungrouped);
      return;
    }

    let firstUpdatedRoundId: string | null = null;

    setRounds((prev) => {
      const nextRounds = [...prev];

      groupedByRound.forEach((qs, rName) => {
        let targetIdx = nextRounds.findIndex(
          (r) => r.name.toLowerCase() === rName.toLowerCase(),
        );

        if (targetIdx === -1) {
          const emptyInitialIdx = nextRounds.findIndex(
            (r) => r.questions.length === 0 && /^Round \d+$/.test(r.name),
          );
          if (emptyInitialIdx !== -1 && groupedByRound.size > 1) {
            nextRounds[emptyInitialIdx] = {
              ...nextRounds[emptyInitialIdx],
              name: rName,
            };
            targetIdx = emptyInitialIdx;
          } else {
            nextRounds.push({
              id: `round-${Date.now()}-${nextRounds.length + 1}`,
              name: rName,
              categories: [],
              questions: [],
            });
            targetIdx = nextRounds.length - 1;
          }
        }

        const target = nextRounds[targetIdx];
        if (!firstUpdatedRoundId) {
          firstUpdatedRoundId = target.id;
        }

        const availableSlots = Math.max(
          0,
          MAX_QUESTIONS_PER_ROUND - target.questions.length,
        );
        const addedSlice = qs.slice(0, availableSlots);
        const cats = Array.from(
          new Set([
            ...target.categories,
            ...addedSlice
              .map(
                (q) => (q as TriviaQuestion & { category?: string }).category,
              )
              .filter((c): c is string => Boolean(c)),
          ]),
        );

        nextRounds[targetIdx] = {
          ...target,
          categories: cats,
          questions: [...target.questions, ...addedSlice].map((q, idx) => ({
            ...q,
            order: idx,
          })),
        };
      });

      return nextRounds;
    });

    if (firstUpdatedRoundId) {
      setActiveRoundId(firstUpdatedRoundId);
    }
    setSaveStatus("dirty");
    setError("");
  }

  function handleAddManualQuestion(newQuestion: TriviaQuestion) {
    addQuestionsToActiveRound([newQuestion]);
  }

  function handleRemoveQuestion(questionId: string) {
    setRounds((prev) =>
      prev.map((r) => {
        if (r.id !== activeRound?.id) return r;
        return {
          ...r,
          questions: r.questions
            .filter((q) => q.id !== questionId)
            .map((q, idx) => ({ ...q, order: idx })),
        };
      }),
    );
    setSaveStatus("dirty");
  }

  function handleClearAll() {
    setRounds((prev) =>
      prev.map((r) => (r.id === activeRound?.id ? { ...r, questions: [] } : r)),
    );
    setSaveStatus("dirty");
  }

  function handleAddRound() {
    const existingNames = new Set(rounds.map((r) => r.name));
    let candidateIndex = rounds.length + 1;
    while (existingNames.has(`Round ${candidateIndex}`)) {
      candidateIndex += 1;
    }

    const newRound: TriviaRound = {
      id: `round-${Date.now()}-${candidateIndex}`,
      name: `Round ${candidateIndex}`,
      categories: [],
      questions: [],
    };
    setRounds((prev) => [...prev, newRound]);
    setActiveRoundId(newRound.id);
    setSearchQuery("");
    setSaveStatus("dirty");
  }

  function handleRemoveRound(roundId: string) {
    if (rounds.length <= 1) return;

    const remaining = rounds
      .filter((r) => r.id !== roundId)
      .map((r, index) => ({
        ...r,
        name: /^Round \d+$/.test(r.name) ? `Round ${index + 1}` : r.name,
      }));

    setRounds(remaining);

    if (activeRoundId === roundId && remaining[0]) {
      setActiveRoundId(remaining[0].id);
    }

    setSaveStatus("dirty");
  }

  function handleSaveDraft() {
    void saveDraft({ silent: false });
  }

  function handleResumeDraft(draft: SavedDeckDraft) {
    const nextRounds =
      Array.isArray(draft.rounds) && draft.rounds.length > 0
        ? draft.rounds
        : INITIAL_ROUNDS;
    const nextTitle = draft.title || "Trivia Deck";
    const nextActiveRoundId = draft.activeRoundId || nextRounds[0].id;

    isHydratingDraftRef.current = true;
    setDraftId(draft.id);
    setDeckTitle(nextTitle);
    setRounds(nextRounds);
    setActiveRoundId(nextActiveRoundId);
    setSearchQuery("");
    setError("");
    setLastSavedAt(new Date(draft.updatedAt));
    setSaveStatus("saved");
    lastSavedSnapshotRef.current = buildDeckSnapshot(
      nextTitle,
      nextActiveRoundId,
      nextRounds,
    );

    try {
      window.localStorage.setItem(ACTIVE_DRAFT_STORAGE_KEY, draft.id);
    } catch {
      // Ignore storage errors
    }
  }

  function handleStartSession(allRounds = false) {
    const roundsToPresent = allRounds
      ? rounds.filter((r) => r.questions.length > 0)
      : activeRound && activeRound.questions.length > 0
        ? [activeRound]
        : [];

    if (roundsToPresent.length === 0) return;

    setSessionRounds(roundsToPresent);
    setSlideIndex(0);
    setIsSessionActive(true);
  }

  function resetBuilderFilters() {
    setSelectedCategories([]);
    setDifficulty("");
    setAmount("");
    setType("");
  }

  async function exitFullscreenIfNeeded() {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore exit errors
      }
    }
  }

  async function handleReturnToBuilder() {
    await exitFullscreenIfNeeded();
    isHydratingDraftRef.current = true;
    setDraftId(null);
    setLastSavedAt(null);
    setRounds(INITIAL_ROUNDS);
    setActiveRoundId("round-1");
    setSearchQuery("");
    setIsSessionActive(false);
    setSessionRounds([]);
    setSlideIndex(0);
    resetBuilderFilters();
    setError("");
    setSaveStatus("saved");
    lastSavedSnapshotRef.current = buildDeckSnapshot(
      deckTitle,
      "round-1",
      INITIAL_ROUNDS,
    );
    try {
      window.localStorage.removeItem(ACTIVE_DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  async function handleExitSessionEarly() {
    await exitFullscreenIfNeeded();
    setIsSessionActive(false);
    setSessionRounds([]);
    setSlideIndex(0);
  }

  if (loading && categories.length === 0 && bankCategories.length === 0) {
    return <Loader />;
  }

  const activeQuestion =
    currentSlide?.kind === "question" ? currentSlide.question : undefined;

  const answerSlideCategories =
    currentSlide && currentSlide.round.categories.length > 0
      ? currentSlide.round.categories
      : currentSlide
        ? [currentSlide.round.name]
        : [];

  const isIntroDeckSlide =
    currentSlide?.kind === "session_start" ||
    currentSlide?.kind === "session_instructions" ||
    currentSlide?.kind === "session_categories";

  const cardSurface =
    "rounded-2xl border border-[#14111F]/12 bg-white text-[#14111F] shadow-xl dark:border-white/10 dark:bg-[#110f17] dark:text-slate-100";
  const fieldSurface =
    "border-[#14111F]/15 bg-[#f7f2ff] text-[#14111F] placeholder:text-slate-500 dark:border-white/10 dark:bg-[#1a1724] dark:text-white dark:placeholder:text-slate-500";
  const subCardSurface =
    "rounded-xl border border-[#14111F]/12 bg-[#faf7ff] dark:border-white/10 dark:bg-[#181522]";
  const outlineBtnSurface =
    "border-[#14111F]/15 bg-white text-[#14111F] hover:bg-[#f3ebff] hover:text-[#14111F] dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white";
  const primaryBtnSurface =
    "bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-purple-600 dark:hover:bg-purple-700";

  return (
    <div className="w-full">
      <main className="mx-auto w-full py-4 sm:py-6">
        {/* BUILDER SPLIT STUDIO VIEW */}
        {!isSessionActive && (
          <div
            className={cn(
              "grid grid-cols-1 gap-6",
              totalQuestionsCount > 0
                ? "lg:grid-cols-12 lg:items-stretch"
                : "mx-auto max-w-xl",
            )}
          >
            {/* LEFT PANEL: SOURCE STUDIO */}
            <section
              className={cn(
                "flex flex-col",
                totalQuestionsCount > 0 ? "lg:col-span-5" : "w-full",
              )}
            >
              <div className={cn(cardSurface, "flex h-full flex-col p-5")}>
                <div className="mb-5 flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-[#14111F] dark:text-white">
                      Create Trivia
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Choose from the options below to build your trivia
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddRound}
                    className={outlineBtnSurface}
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Add Round
                  </Button>
                </div>

                {/* Round Selector Pills */}
                <div className="mb-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Target Round
                    </Label>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {remainingSlotsInRound} of {MAX_QUESTIONS_PER_ROUND} slots
                      left
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {rounds.map((r) => {
                      const isActive = r.id === activeRound?.id;
                      return (
                        <div
                          key={r.id}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                            isActive
                              ? "border-purple-600 bg-purple-600 text-white dark:border-purple-500 dark:bg-purple-600 dark:text-white"
                              : "border-[#14111F]/15 bg-[#f7f2ff] text-slate-700 hover:bg-[#ede2ff] dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white",
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => setActiveRoundId(r.id)}
                          >
                            {r.name} ({r.questions.length}/
                            {MAX_QUESTIONS_PER_ROUND})
                          </button>
                          {rounds.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveRound(r.id)}
                              aria-label={`Remove ${r.name}`}
                              className="ml-0.5 rounded px-1 hover:bg-black/10 dark:hover:bg-white/10"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Question Source Dropdown + Helper Hint */}
                <div className="mb-3 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label
                      htmlFor="question-source"
                      className="text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Question Source
                    </Label>

                    <div className="group relative inline-flex items-center">
                      <button
                        type="button"
                        aria-label="About question sources"
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-500 transition hover:text-purple-700 focus:text-purple-700 focus:outline-none dark:text-slate-400 dark:hover:text-purple-300"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>

                      <div
                        role="tooltip"
                        className="pointer-events-none invisible absolute top-full left-1/2 z-30 mt-2 w-72 -translate-x-1/2 rounded-xl border border-[#14111F]/15 bg-white p-3 text-left text-xs leading-relaxed text-slate-700 opacity-0 shadow-xl transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-200"
                      >
                        <p className="mb-1.5 font-semibold text-[#14111F] dark:text-white">
                          Where questions come from:
                        </p>
                        <ul className="space-y-1">
                          <li>
                            <span className="font-semibold">
                              Question Bank:
                            </span>{" "}
                            Pull questions from our question bank.
                          </li>
                          <li>
                            <span className="font-semibold">OpenTDB API:</span>{" "}
                            Public trivia bank filtered by category, difficulty,
                            and type.
                          </li>
                          <li>
                            <span className="font-semibold">Manual:</span> Write
                            your own questions, choices, and answer keys.
                          </li>
                          <li>
                            <span className="font-semibold">Upload File:</span>{" "}
                            Save past CSV, PDF, or PPTX decks into the bank.
                          </li>
                          <li>
                            <span className="font-semibold">AI Generator:</span>{" "}
                            Generate questions automatically from a topic or
                            prompt.
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                  <Select
                    value={sourceTab}
                    onValueChange={(value) => {
                      if (
                        value === "bank" ||
                        value === "opentdb" ||
                        value === "manual" ||
                        value === "upload" ||
                        value === "ai"
                      ) {
                        setSourceTab(value);
                        setError("");
                      }
                    }}
                  >
                    <SelectTrigger
                      id="question-source"
                      className={cn("h-11 w-full", fieldSurface)}
                    >
                      <SelectValue placeholder="Choose how to add questions" />
                    </SelectTrigger>
                    <SelectContent className="border-[#14111F]/15 bg-white text-[#14111F] dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-100">
                      <SelectItem value="bank">
                        {SOURCE_META.bank.label}
                      </SelectItem>
                      <SelectItem value="opentdb">
                        {SOURCE_META.opentdb.label}
                      </SelectItem>
                      <SelectItem value="manual">
                        {SOURCE_META.manual.label}
                      </SelectItem>
                      <SelectItem value="upload">
                        {SOURCE_META.upload.label}
                      </SelectItem>
                      <SelectItem value="ai">{SOURCE_META.ai.label}</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {SOURCE_META[sourceTab].hint}
                  </p>
                </div>

                <div className="my-3 border-t border-[#14111F]/10 dark:border-white/10" />

                {sourceTab === "bank" && (
                  <BankQuestionForm
                    bankCategories={bankCategories}
                    activeRoundName={activeRound?.name ?? "Round"}
                    remainingSlotsInRound={remainingSlotsInRound}
                    fieldSurface={fieldSurface}
                    primaryBtnSurface={primaryBtnSurface}
                    onAddQuestions={addQuestionsToActiveRound}
                    onError={setError}
                  />
                )}

                {sourceTab === "opentdb" && (
                  <OpenTdbForm
                    categories={categories}
                    activeRoundName={activeRound?.name ?? "Round"}
                    remainingSlotsInRound={remainingSlotsInRound}
                    fieldSurface={fieldSurface}
                    primaryBtnSurface={primaryBtnSurface}
                    onAddQuestions={addQuestionsToActiveRound}
                    onError={setError}
                  />
                )}

                {sourceTab === "manual" && (
                  <ManualQuestionForm
                    nextOrder={roundQuestions.length}
                    activeRoundName={activeRound?.name ?? "Round"}
                    onAddQuestion={handleAddManualQuestion}
                  />
                )}

                {sourceTab === "upload" && (
                  <FileUploadForm
                    defaultCategory={activeRound?.categories[0]}
                    onBankUpdated={loadBankCategories}
                  />
                )}

                {sourceTab === "ai" && (
                  <AiQuestionForm
                    startOrder={roundQuestions.length}
                    onAddQuestions={handleAddManyQuestions}
                  />
                )}

                {error && (
                  <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">
                    {error}
                  </p>
                )}
              </div>
            </section>

            {/* RIGHT PANEL: ROUND STAGER */}
            {totalQuestionsCount > 0 && activeRound && (
              <section className="flex flex-col lg:col-span-7">
                <div
                  className={cn(
                    cardSurface,
                    "flex h-full flex-col justify-between p-5",
                  )}
                >
                  <div className="flex min-h-0 flex-1 flex-col space-y-4">
                    {/* Round Tabs & Actions */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {rounds.map((r) => {
                            const isActive = r.id === activeRound?.id;
                            return (
                              <div
                                key={r.id}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                                  isActive
                                    ? "border-purple-600 bg-purple-600 text-white dark:border-purple-500 dark:bg-purple-600 dark:text-white"
                                    : "border-[#14111F]/15 bg-[#f7f2ff] text-slate-700 hover:bg-[#ede2ff] dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white",
                                )}
                              >
                                <button
                                  type="button"
                                  onClick={() => setActiveRoundId(r.id)}
                                >
                                  {r.name} ({r.questions.length}/
                                  {MAX_QUESTIONS_PER_ROUND})
                                </button>
                                {rounds.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveRound(r.id)}
                                    aria-label={`Remove ${r.name}`}
                                    className="ml-0.5 rounded px-1 hover:bg-black/10 dark:hover:bg-white/10"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          {roundQuestions.length}/{MAX_QUESTIONS_PER_ROUND}{" "}
                          Questions • {totalPoints} Total Pts
                        </p>

                        {activeRound.categories.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {activeRound.categories.map((catName) => (
                              <Badge
                                key={catName}
                                variant="outline"
                                className="border-[#14111F]/15 bg-[#f7f2ff] text-xs font-normal text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                              >
                                {catName}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {roundQuestions.length > 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleClearAll}
                            className="text-slate-600 hover:bg-black/5 hover:text-[#14111F] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                          >
                            Clear round
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAddRound}
                          className={outlineBtnSurface}
                        >
                          <Plus className="mr-1.5 h-3.5 w-3.5" />
                          Add Round
                        </Button>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search round questions..."
                        className={cn("h-10 pl-10 text-sm", fieldSurface)}
                      />
                    </div>

                    {filteredQuestions.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#14111F]/15 bg-[#faf7ff] p-8 text-center dark:border-white/15 dark:bg-[#181522]">
                        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                          {searchQuery.trim()
                            ? "No matching questions in this round."
                            : `No questions in ${activeRound.name} yet. Pull questions from the bank on the left or switch rounds.`}
                        </p>
                      </div>
                    ) : (
                      <div className="max-h-[380px] min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
                        {filteredQuestions.map((q, idx) => (
                          <div
                            key={q.id}
                            className={cn(
                              subCardSurface,
                              "flex items-center justify-between gap-3 p-3.5 text-sm",
                            )}
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-600" />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-[#14111F] dark:text-white">
                                  {idx + 1}. {q.prompt}
                                </p>
                                <p className="text-xs text-slate-600 capitalize dark:text-slate-400">
                                  Source: {q.source} • {q.options.length}{" "}
                                  options
                                </p>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveQuestion(q.id)}
                              aria-label="Remove question"
                              className="shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
                            >
                              <Trash2 className="h-4 w-4 text-rose-500 dark:text-rose-400" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Export PPTX / PDF, Drafts, Save Draft & Start Session */}
                  <div className="mt-5 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#14111F]/10 pt-4 dark:border-white/10">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => exportDeckToPptx(deckTitle, rounds)}
                        className={outlineBtnSurface}
                      >
                        <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                        Download PPTX
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => exportDeckToPdf(deckTitle, rounds)}
                        className={outlineBtnSurface}
                      >
                        <FileText className="mr-1.5 h-4 w-4" />
                        Download PDF
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDraftsOpen(true)}
                        className={outlineBtnSurface}
                      >
                        <FolderOpen className="mr-1.5 h-4 w-4" />
                        Drafts
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleSaveDraft}
                        disabled={saveStatus === "saving"}
                        className={outlineBtnSurface}
                      >
                        <Save className="mr-1.5 h-4 w-4" />
                        {saveStatus === "saving"
                          ? "Saving..."
                          : saveStatus === "dirty"
                            ? "Save Draft *"
                            : "Saved"}
                      </Button>

                      {lastSavedAt && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {saveStatus === "saving"
                            ? "Autosaving..."
                            : `Saved ${lastSavedAt.toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}`}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {rounds.filter((r) => r.questions.length > 0).length >
                        1 && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleStartSession(true)}
                          className={cn(
                            outlineBtnSurface,
                            "h-11 rounded-xl px-4 font-semibold",
                          )}
                        >
                          Present All Rounds ({totalQuestionsCount})
                        </Button>
                      )}

                      <Button
                        type="button"
                        disabled={roundQuestions.length === 0}
                        onClick={() => handleStartSession(false)}
                        className="h-11 rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <Play className="mr-2 h-4 w-4" />
                        Start Session ({roundQuestions.length})
                      </Button>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </div>
        )}

        <DraftsModal
          open={draftsOpen}
          onClose={() => setDraftsOpen(false)}
          onResumeDraft={handleResumeDraft}
          ownerKey={ownerKey}
          cardSurface={cardSurface}
          subCardSurface={subCardSurface}
          outlineBtnSurface={outlineBtnSurface}
        />

        {/* LIVE SLIDE DECK PRESENTATION FOR HOST & PLAYERS */}
        {isSessionActive && currentSlide && (
          <div
            ref={slideStageRef}
            className={cn(
              "mx-auto flex w-full max-w-5xl flex-col justify-between gap-4 rounded-3xl border border-[#14111F]/12 bg-[#f5f0ff] p-4 shadow-2xl sm:p-6 dark:border-white/10 dark:bg-[#0c0a12]",
              isFullscreen &&
                "h-screen max-w-none justify-between rounded-none border-0 p-6 sm:p-10",
            )}
          >
            {/* Top Deck Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleExitSessionEarly}
                  className="text-slate-700 hover:bg-black/5 hover:text-[#14111F] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Back to Studio
                </Button>

                <span className="hidden text-sm font-medium text-slate-600 sm:inline dark:text-slate-400">
                  {deckTitle}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-purple-600 px-3 py-1 text-xs font-semibold text-white hover:bg-purple-600">
                  {isIntroDeckSlide
                    ? "Game Intro"
                    : `${currentSlide.round.name} • Round ${currentSlide.roundIndex + 1} of ${sessionRounds.length}`}
                </Badge>

                <Badge
                  variant="outline"
                  className="border-[#14111F]/15 bg-white text-xs text-slate-700 dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-300"
                >
                  Slide {slideIndex + 1} / {presentationSlides.length}
                </Badge>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={toggleFullscreen}
                  className={cn(outlineBtnSurface, "h-8 px-2.5 text-xs")}
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="mr-1.5 h-3.5 w-3.5" />
                      Exit Fullscreen
                    </>
                  ) : (
                    <>
                      <Maximize2 className="mr-1.5 h-3.5 w-3.5" />
                      Fullscreen
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Slide Progress Bar */}
            <div className="h-1.5 w-full rounded-full bg-[#14111F]/10 dark:bg-white/10">
              <div
                className="h-1.5 rounded-full bg-purple-600 transition-all duration-300 dark:bg-purple-500"
                style={{ width: `${slideProgress}%` }}
              />
            </div>

            {/* 16:9 WIDESCREEN SLIDE CANVAS */}
            <div
              className={cn(
                cardSurface,
                "flex min-h-[420px] w-full flex-1 flex-col justify-between rounded-3xl p-6 sm:p-10 lg:aspect-video lg:min-h-0",
              )}
            >
              {/* SLIDE 1: START SLIDE */}
              {currentSlide.kind === "session_start" && (
                <div className="my-auto flex flex-col items-center space-y-4 text-center">
                  <Badge className="bg-purple-600/15 px-4 py-1.5 text-xs font-semibold tracking-wider text-purple-800 uppercase hover:bg-purple-600/15 dark:bg-purple-500/20 dark:text-purple-300">
                    Trivia Night
                  </Badge>
                  <h2 className="text-3xl font-extrabold tracking-tight text-[#14111F] sm:text-5xl dark:text-white">
                    {deckTitle}
                  </h2>
                  <p className="text-base text-slate-600 sm:text-lg dark:text-slate-400">
                    {sessionRounds.length}{" "}
                    {sessionRounds.length === 1 ? "Round" : "Rounds"} •{" "}
                    {sessionRounds.reduce(
                      (sum, r) => sum + r.questions.length,
                      0,
                    )}{" "}
                    {sessionRounds.reduce(
                      (sum, r) => sum + r.questions.length,
                      0,
                    ) === 1
                      ? "Question"
                      : "Questions"}
                  </p>
                </div>
              )}

              {/* SLIDE 2: SEPARATE INSTRUCTIONS SLIDE */}
              {currentSlide.kind === "session_instructions" && (
                <div className="my-auto flex flex-col justify-center space-y-5">
                  <div className="flex items-center gap-2 text-sm font-bold tracking-wider text-purple-700 uppercase dark:text-purple-300">
                    <BookOpen className="h-4 w-4" />
                    <span>Instructions</span>
                  </div>

                  <h2 className="text-2xl font-extrabold tracking-tight text-[#14111F] sm:text-4xl dark:text-white">
                    How to Play
                  </h2>

                  <ul className="space-y-3 text-base text-[#14111F] sm:text-lg dark:text-slate-200">
                    {SESSION_INSTRUCTIONS.map((step, idx) => (
                      <li
                        key={step}
                        className={cn(
                          subCardSurface,
                          "flex items-center gap-3.5 px-4 py-3",
                        )}
                      >
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-purple-600 text-xs font-bold text-white">
                          {idx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* SLIDE 3: SEPARATE CATEGORIES SLIDE */}
              {currentSlide.kind === "session_categories" && (
                <div className="my-auto flex flex-col items-center space-y-5 text-center">
                  <Badge className="bg-purple-600/15 px-4 py-1.5 text-xs font-semibold tracking-wider text-purple-800 uppercase hover:bg-purple-600/15 dark:bg-purple-500/20 dark:text-purple-300">
                    <Layers className="mr-1.5 h-3.5 w-3.5" />
                    Categories
                  </Badge>

                  <h2 className="text-2xl font-extrabold tracking-tight text-[#14111F] sm:text-4xl dark:text-white">
                    Featured Categories
                  </h2>

                  <div className="flex max-w-3xl flex-wrap justify-center gap-2.5 pt-1">
                    {allSessionCategories.length > 0 ? (
                      allSessionCategories.map((cat) => (
                        <Badge
                          key={cat}
                          variant="outline"
                          className="border-[#14111F]/15 bg-[#f7f2ff] px-4 py-2 text-sm font-semibold text-purple-900 dark:border-white/15 dark:bg-purple-500/15 dark:text-purple-200"
                        >
                          {cat}
                        </Badge>
                      ))
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-[#14111F]/15 bg-[#f7f2ff] px-4 py-2 text-sm font-medium text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                      >
                        {sessionRounds.map((r) => r.name).join(" • ")}
                      </Badge>
                    )}
                  </div>
                </div>
              )}

              {/* SLIDE TYPE A: ROUND INTRO SLIDE */}
              {currentSlide.kind === "round_intro" && (
                <div className="my-auto flex flex-col items-center space-y-4 text-center">
                  <Badge className="bg-purple-600/15 px-4 py-1.5 text-xs font-semibold tracking-wider text-purple-800 uppercase hover:bg-purple-600/15 dark:bg-purple-500/20 dark:text-purple-300">
                    Round {currentSlide.roundIndex + 1} of{" "}
                    {sessionRounds.length}
                  </Badge>
                  <h2 className="text-3xl font-extrabold tracking-tight text-[#14111F] sm:text-5xl dark:text-white">
                    {currentSlide.round.name}
                  </h2>
                  <p className="text-base text-slate-600 sm:text-lg dark:text-slate-400">
                    {currentSlide.round.questions.length}{" "}
                    {currentSlide.round.questions.length === 1
                      ? "Question"
                      : "Questions"}{" "}
                    • Answers revealed at the end of {currentSlide.round.name}
                  </p>
                  {currentSlide.round.categories.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-2 pt-2">
                      {currentSlide.round.categories.map((cat) => (
                        <Badge
                          key={cat}
                          variant="outline"
                          className="border-[#14111F]/15 bg-[#f7f2ff] px-3 py-1 text-xs text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                        >
                          {cat}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SLIDE TYPE B: QUESTION SLIDE */}
              {currentSlide.kind === "question" && activeQuestion && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold tracking-wider text-purple-700 uppercase sm:text-sm dark:text-purple-300">
                      {currentSlide.round.name} • Question{" "}
                      {(currentSlide.questionIndex ?? 0) + 1} of{" "}
                      {currentSlide.round.questions.length}
                    </span>

                    {currentSlide.questionCategory && (
                      <Badge
                        variant="outline"
                        className="border-[#14111F]/15 bg-[#f7f2ff] px-3 py-1 text-xs font-medium text-purple-800 dark:border-white/15 dark:bg-purple-500/15 dark:text-purple-200"
                      >
                        {currentSlide.questionCategory}
                      </Badge>
                    )}
                  </div>

                  <div className="my-auto space-y-6 py-4">
                    <h2 className="text-2xl font-bold leading-snug text-[#14111F] sm:text-3xl lg:text-4xl dark:text-white">
                      {activeQuestion.prompt}
                    </h2>

                    <div className="grid gap-3.5 sm:grid-cols-2">
                      {activeQuestion.options.map((option, index) => {
                        const optionLabel =
                          activeQuestion.type === "multiple_choice"
                            ? String.fromCharCode(65 + index)
                            : `${index + 1}`;

                        return (
                          <div
                            key={option.id}
                            className="flex min-h-16 items-center rounded-2xl border border-[#14111F]/12 bg-[#faf7ff] px-4 py-3.5 text-base font-medium text-[#14111F] sm:text-lg dark:border-white/10 dark:bg-[#181522] dark:text-slate-100"
                          >
                            <span className="mr-3 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-600/15 text-sm font-bold text-purple-700 dark:bg-purple-500/25 dark:text-purple-300">
                              {optionLabel}
                            </span>
                            <span>{option.text}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{currentSlide.round.name}</span>
                    <span>Round answers appear after the final question</span>
                  </div>
                </>
              )}

              {/* SLIDE TYPE C: END-OF-ROUND ANSWERS SLIDE */}
              {currentSlide.kind === "round_answers" && (
                <div className="flex min-h-0 flex-1 flex-col space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Badge className="mb-1.5 bg-emerald-600/15 text-emerald-800 hover:bg-emerald-600/15 dark:bg-emerald-500/20 dark:text-emerald-300">
                        {currentSlide.round.name} Answer Key
                      </Badge>
                      <h2 className="text-2xl font-bold text-[#14111F] sm:text-3xl dark:text-white">
                        {currentSlide.round.name} Answers
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {answerSlideCategories.map((cat) => (
                        <Badge
                          key={cat}
                          variant="outline"
                          className="border-[#14111F]/15 bg-[#f7f2ff] px-3 py-1 text-xs font-medium text-purple-800 dark:border-white/15 dark:bg-purple-500/15 dark:text-purple-200"
                        >
                          {cat}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div
                    className={cn(
                      subCardSurface,
                      "min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4",
                    )}
                  >
                    {currentSlide.round.questions.map((q, idx) => {
                      const correctOpt = q.options.find(
                        (o) => o.id === q.correctOptionId,
                      );
                      const qCat = resolveQuestionCategory(
                        q,
                        currentSlide.round,
                      );

                      return (
                        <div
                          key={q.id}
                          className="flex flex-col justify-between gap-2 rounded-xl border border-[#14111F]/10 bg-white px-4 py-3 sm:flex-row sm:items-center sm:gap-4 dark:border-white/10 dark:bg-[#110f17]"
                        >
                          <div className="space-y-1">
                            <p className="text-sm font-medium text-[#14111F] sm:text-base dark:text-white">
                              <span className="mr-2 font-bold text-purple-700 dark:text-purple-400">
                                {idx + 1}.
                              </span>
                              {q.prompt}
                            </p>
                            <span className="inline-block text-xs text-slate-500 dark:text-slate-400">
                              Category: {qCat}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>{correctOpt?.text ?? "N/A"}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SLIDE TYPE D: SESSION WRAP-UP SLIDE */}
              {currentSlide.kind === "complete" && (
                <div className="my-auto flex flex-col items-center space-y-5 text-center">
                  <Badge className="bg-purple-600/15 px-4 py-1.5 text-xs font-semibold tracking-wider text-purple-800 uppercase hover:bg-purple-600/15 dark:bg-purple-500/20 dark:text-purple-300">
                    Session Complete
                  </Badge>
                  <h2 className="text-3xl font-extrabold text-[#14111F] sm:text-5xl dark:text-white">
                    {deckTitle}
                  </h2>
                  <p className="max-w-lg text-base text-slate-600 sm:text-lg dark:text-slate-400">
                    All {sessionRounds.length}{" "}
                    {sessionRounds.length === 1 ? "round" : "rounds"} and round
                    answer keys have been presented.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleExitSessionEarly}
                      className={cn(
                        outlineBtnSurface,
                        "h-11 rounded-xl px-5 font-semibold",
                      )}
                    >
                      Keep Questions in Builder
                    </Button>
                    <Button
                      type="button"
                      onClick={handleReturnToBuilder}
                      className={cn(
                        primaryBtnSurface,
                        "h-11 rounded-xl px-6 font-semibold",
                      )}
                    >
                      Clear & Back to Builder
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Presenter Slide Controls */}
            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={slideIndex === 0}
                onClick={handlePrevSlide}
                className={cn(
                  outlineBtnSurface,
                  "h-11 rounded-xl px-4 font-semibold disabled:opacity-40",
                )}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Prev Slide
              </Button>

              <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">
                Use ← and → arrow keys to navigate slides
              </span>

              <Button
                type="button"
                disabled={slideIndex >= presentationSlides.length - 1}
                onClick={handleNextSlide}
                className={cn(
                  primaryBtnSurface,
                  "h-11 rounded-xl px-5 font-semibold disabled:opacity-40",
                )}
              >
                Next Slide
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}