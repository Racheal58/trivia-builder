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
import { difficulties, getCategories, questionTypes } from "@/services/trivia";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { TriviaQuestion } from "@/lib/trivia/schemas";
import { fetchOpenTdbQuestions } from "@/lib/opentdb";
import ManualQuestionForm from "./ManualQuestionForm";
import { Label } from "@/components/ui/label";
import Loader from "./Loader";
import {
  ArrowLeft,
  ArrowRight,
  FileSpreadsheet,
  FileText,
  GripVertical,
  Play,
  Plus,
  Save,
  Search,
  Trash2,
  Trophy,
} from "lucide-react";
import { getCategoryIcon } from "@/utils/categoryIcons";
import { cn } from "@/lib/utils";
import Confetti from "react-confetti";
import { useWindowSize } from "react-use";
import { createPortal } from "react-dom";
import FileUploadForm from "./FileUploadForm";
import AiQuestionForm from "./AiQuestionForm";
import {
  exportDeckToPdf,
  exportDeckToPptx,
  type TriviaRound,
} from "@/lib/exportDeck";
import { useDeckSaving, type BuilderUser } from "./builder/useDeckSaving";
import BuilderSavePanel from "./builder/BuilderSavePanel";
import type { DeckSnapshot } from "@/lib/decks/snapshot";
import type {
  AiDraft,
  BuilderDrafts,
  ManualDraft,
  UploadDraft,
} from "@/lib/decks/transfer";

interface Category {
  id: number;
  name: string;
}

type QuestionSource = "opentdb" | "manual" | "upload" | "ai";

const SOURCE_META: Record<
  QuestionSource,
  { label: string; hint: string; badgeLabel: string }
> = {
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
    label: "Upload File (CSV / PDF / PPTX)",
    hint: "Digitize past trivia decks, slide exports, or spreadsheet banks.",
    badgeLabel: "Upload",
  },
};

const MAX_QUESTIONS_PER_ROUND = 10;

interface QuestionFormProps {
  user?: BuilderUser | null;
  initialTransferId?: string | null;
  initialDeckId?: string | null;
}

export default function QuestionForm({
  user = null,
  initialTransferId = null,
  initialDeckId = null,
}: QuestionFormProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<string>("");
  const [amount, setAmount] = useState<number | "">("");
  const [type, setType] = useState<string>("");

  // Builder, studio & session states
  const [sourceTab, setSourceTab] = useState<QuestionSource>("opentdb");
  const [isPlaying, setIsPlaying] = useState(false);

  const [deckTitle, setDeckTitle] = useState("Trivia Deck");
  const [rounds, setRounds] = useState<TriviaRound[]>([
    {
      id: "round-1",
      name: "Round 1",
      categories: [],
      questions: [],
    },
  ]);
  const [activeRoundId, setActiveRoundId] = useState<string>("round-1");
  const [searchQuery, setSearchQuery] = useState("");

  // In-progress typed input in the manual/AI forms, kept only for the auth hand-off.
  const draftsRef = useRef<BuilderDrafts>({});
  const [restoredDrafts, setRestoredDrafts] = useState<BuilderDrafts>({});
  const [draftsVersion, setDraftsVersion] = useState(0);
  const handleManualDraft = useCallback((draft: ManualDraft) => {
    draftsRef.current = { ...draftsRef.current, manual: draft };
  }, []);
  const handleAiDraft = useCallback((draft: AiDraft) => {
    draftsRef.current = { ...draftsRef.current, ai: draft };
  }, []);
  const handleUploadDraft = useCallback((draft: UploadDraft) => {
    draftsRef.current = { ...draftsRef.current, upload: draft };
  }, []);

  function buildSnapshot(): DeckSnapshot {
    const safeAmount =
      typeof amount === "number" && Number.isFinite(amount) ? amount : "";
    return {
      version: 1,
      title: deckTitle,
      rounds: rounds as unknown as DeckSnapshot["rounds"],
      activeRoundId,
      editor: {
        sourceTab,
        selectedCategories,
        difficulty,
        amount: safeAmount,
        type,
        searchQuery,
      },
    };
  }

  const applySnapshot = useCallback(
    (snapshot: DeckSnapshot, drafts: BuilderDrafts = {}) => {
      setDeckTitle(snapshot.title);
      setRounds(snapshot.rounds as unknown as TriviaRound[]);
      setActiveRoundId(snapshot.activeRoundId);
      setSourceTab(snapshot.editor.sourceTab);
      setSelectedCategories(snapshot.editor.selectedCategories);
      setDifficulty(snapshot.editor.difficulty);
      setAmount(snapshot.editor.amount);
      setType(snapshot.editor.type);
      setSearchQuery(snapshot.editor.searchQuery);
      draftsRef.current = drafts;
      setRestoredDrafts(drafts);
      setDraftsVersion((v) => v + 1);
    },
    [],
  );

  const deckSaving = useDeckSaving({
    user,
    initialTransferId,
    initialDeckId,
    buildSnapshot,
    applySnapshot,
    getDrafts: () => draftsRef.current,
  });
  const { markDirty } = deckSaving;

  // Live play & end-of-round reveal state
  const [playAllRounds, setPlayAllRounds] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answersByQuestionId, setAnswersByQuestionId] = useState<
    Record<string, string>
  >({});
  const [finished, setFinished] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { width, height } = useWindowSize();

  const activeRound = useMemo(
    () => rounds.find((r) => r.id === activeRoundId) ?? rounds[0],
    [rounds, activeRoundId],
  );

  const totalQuestionsCount = useMemo(
    () => rounds.reduce((sum, r) => sum + r.questions.length, 0),
    [rounds],
  );

  const playableQuestions = useMemo(() => {
    if (playAllRounds) {
      return rounds.flatMap((r) => r.questions);
    }
    return activeRound?.questions ?? [];
  }, [playAllRounds, rounds, activeRound]);

  const activeQuestion = playableQuestions[currentQuestion];
  const progress =
    playableQuestions.length > 0
      ? ((currentQuestion + 1) / playableQuestions.length) * 100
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

  const score = useMemo(() => {
    return playableQuestions.reduce((acc, q) => {
      const picked = answersByQuestionId[q.id];
      return picked && q.correctOptionId && picked === q.correctOptionId
        ? acc + 1
        : acc;
    }, 0);
  }, [playableQuestions, answersByQuestionId]);

  useEffect(() => {
    async function loadCategories() {
      setLoading(true);
      try {
        const data = await getCategories();
        setCategories(data);
      } catch (err) {
        console.error("Failed to load categories:", err);
      } finally {
        setLoading(false);
      }
    }
    loadCategories();
  }, []);

  function toggleCategory(catId: string) {
    setSelectedCategories((prev) =>
      prev.includes(catId)
        ? prev.filter((id) => id !== catId)
        : [...prev, catId],
    );
  }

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
    markDirty();
  }

  async function handleGenerate() {
    if (selectedCategories.length === 0 || !amount) return;

    setLoading(true);
    setError("");

    try {
      const perCategoryAmount = Math.max(
        1,
        Math.ceil(Number(amount) / selectedCategories.length),
      );

      const results = await Promise.all(
        selectedCategories.map((catId) =>
          fetchOpenTdbQuestions({
            amount: perCategoryAmount,
            category: catId,
            difficulty:
              difficulty === "easy" ||
              difficulty === "medium" ||
              difficulty === "hard"
                ? difficulty
                : undefined,
            type: type === "multiple" || type === "boolean" ? type : undefined,
          }),
        ),
      );

      const normalizedQuestions = results.flat().slice(0, Number(amount));

      if (normalizedQuestions.length === 0) {
        setError(
          "No questions found. Try changing your category, difficulty, or number of questions.",
        );
        return;
      }

      const categoryNames = selectedCategories
        .map((id) => categories.find((c) => c.id.toString() === id)?.name)
        .filter((name): name is string => Boolean(name));

      addQuestionsToActiveRound(normalizedQuestions, categoryNames);
    } catch (err) {
      console.error("Failed to load questions:", err);
      setError(
        err instanceof Error
          ? err.message
          : "No questions found for selected options.",
      );
    } finally {
      setLoading(false);
    }
  }

  function handleAddManyQuestions(newQuestions: TriviaQuestion[]) {
    addQuestionsToActiveRound(newQuestions);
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
    markDirty();
  }

  function handleClearAll() {
    setRounds((prev) =>
      prev.map((r) => (r.id === activeRound?.id ? { ...r, questions: [] } : r)),
    );
    markDirty();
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
    markDirty();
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

    markDirty();
  }

  function handleSaveDraft() {
    void deckSaving.save();
  }

  function handleStartTrivia(allRounds = false) {
    const pool = allRounds
      ? rounds.flatMap((r) => r.questions)
      : roundQuestions;
    if (pool.length === 0) return;
    setPlayAllRounds(allRounds);
    setCurrentQuestion(0);
    setAnswersByQuestionId({});
    setFinished(false);
    setIsPlaying(true);
  }

  function handleNext() {
    setCurrentQuestion((prev) => prev + 1);
  }

  function handleFinish() {
    setFinished(true);
  }

  function handleAnswer(questionId: string, optionId: string) {
    setAnswersByQuestionId((prev) => ({
      ...prev,
      [questionId]: optionId,
    }));
  }

  function resetBuilderFilters() {
    setSelectedCategories([]);
    setDifficulty("");
    setAmount("");
    setType("");
  }

  function clearPlayedQuestionsFromRounds() {
    if (playAllRounds) {
      setRounds((prev) =>
        prev.map((r) => ({
          ...r,
          questions: [],
          categories: [],
        })),
      );
      return;
    }

    if (!activeRound) return;
    const playedIds = new Set(playableQuestions.map((q) => q.id));

    setRounds((prev) =>
      prev.map((r) => {
        if (r.id !== activeRound.id) return r;
        const remaining = r.questions
          .filter((q) => !playedIds.has(q.id))
          .map((q, idx) => ({ ...q, order: idx }));
        return {
          ...r,
          questions: remaining,
          categories: remaining.length === 0 ? [] : r.categories,
        };
      }),
    );
  }

  function playAgain() {
    clearPlayedQuestionsFromRounds();
    setFinished(false);
    setIsPlaying(false);
    setPlayAllRounds(false);
    setCurrentQuestion(0);
    setAnswersByQuestionId({});
    resetBuilderFilters();
    setError("");
    markDirty();
  }

  function getResultMessage() {
    if (playableQuestions.length === 0) return "";
    const percentage = (score / playableQuestions.length) * 100;
    if (percentage === 100) return "Perfect score! You're a trivia master!";
    if (percentage >= 80) return "Excellent job!";
    if (percentage >= 60) return "Great work!";
    if (percentage >= 40) return "Nice effort!";
    return "Better luck next time!";
  }

  function getMedal() {
    if (playableQuestions.length === 0) return "";
    const percentage = (score / playableQuestions.length) * 100;
    if (percentage === 100) return "🏆";
    if (percentage >= 80) return "🥇";
    if (percentage >= 60) return "🥈";
    if (percentage >= 40) return "🥉";
    return "🎯";
  }

  if ((loading && categories.length === 0) || deckSaving.restoring) {
    return <Loader />;
  }

  const currentSelectedOptionId = activeQuestion
    ? answersByQuestionId[activeQuestion.id]
    : undefined;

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

  const savePanel = (
    <BuilderSavePanel
      isGuest={!user}
      status={user ? deckSaving.status : null}
      saving={deckSaving.saving}
      saveError={deckSaving.saveError}
      notice={deckSaving.notice}
      authPrompt={deckSaving.authPrompt}
      limitDecks={deckSaving.limitDecks}
      onStartAuth={deckSaving.startAuth}
      onDismissAuthPrompt={deckSaving.dismissAuthPrompt}
      onArchiveAndSave={(archiveDeckId) => void deckSaving.save({ archiveDeckId })}
      onCancelLimit={deckSaving.cancelLimit}
    />
  );

  return (
    <>
      {finished &&
        score === playableQuestions.length &&
        playableQuestions.length > 0 &&
        typeof document !== "undefined" &&
        createPortal(
          <Confetti
            width={width}
            height={height}
            recycle={false}
            numberOfPieces={500}
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              width: "100vw",
              height: "100vh",
              zIndex: 9999,
              pointerEvents: "none",
            }}
          />,
          document.body,
        )}

      <div className="w-full">
        <main className="mx-auto w-full py-4 sm:py-6">
          {/* BUILDER SPLIT STUDIO VIEW */}
          {!isPlaying && !finished && (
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
                        {remainingSlotsInRound} of {MAX_QUESTIONS_PER_ROUND}{" "}
                        slots left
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
                    <Label
                      htmlFor="question-source"
                      className="text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Question Source
                    </Label>
                    <Select
                      value={sourceTab}
                      onValueChange={(value) => {
                        if (
                          value === "opentdb" ||
                          value === "manual" ||
                          value === "upload" ||
                          value === "ai"
                        ) {
                          setSourceTab(value);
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
                        <SelectItem value="opentdb">
                          {SOURCE_META.opentdb.label}
                        </SelectItem>
                        <SelectItem value="manual">
                          {SOURCE_META.manual.label}
                        </SelectItem>
                        <SelectItem value="upload">
                          {SOURCE_META.upload.label}
                        </SelectItem>
                        <SelectItem value="ai">
                          {SOURCE_META.ai.label}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {SOURCE_META[sourceTab].hint}
                    </p>
                  </div>

                  <div className="my-3 border-t border-[#14111F]/10 dark:border-white/10" />

                  {sourceTab === "opentdb" && (
                    <div className="flex flex-col gap-3.5">
                      {/* Multi-Category Selection */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label className="text-sm font-medium text-slate-800 dark:text-slate-200">
                            Categories ({selectedCategories.length} selected)
                          </Label>
                          {selectedCategories.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedCategories([])}
                              className="text-xs text-purple-700 hover:underline dark:text-purple-300"
                            >
                              Clear
                            </button>
                          )}
                        </div>

                        <div
                          className={cn(
                            "max-h-40 space-y-1 overflow-y-auto rounded-xl border p-2.5",
                            fieldSurface,
                          )}
                        >
                          {categories.map((item) => {
                            const Icon = getCategoryIcon(item.name);
                            const catId = item.id.toString();
                            const checked = selectedCategories.includes(catId);
                            return (
                              <label
                                key={item.id}
                                className={cn(
                                  "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs transition",
                                  checked
                                    ? "bg-purple-600/15 font-medium text-purple-950 dark:bg-purple-500/20 dark:text-white"
                                    : "text-slate-800 hover:bg-black/5 dark:text-slate-200 dark:hover:bg-white/5",
                                )}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleCategory(catId)}
                                  className="h-3.5 w-3.5 accent-purple-600"
                                />
                                <Icon className="h-4 w-4 shrink-0 text-purple-600 dark:text-purple-300" />
                                <span className="truncate">{item.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label className="text-sm font-medium text-slate-800 dark:text-slate-200">
                            Difficulty
                          </Label>
                          <Select
                            value={difficulty}
                            onValueChange={(val) => setDifficulty(val ?? "")}
                          >
                            <SelectTrigger className={cn("h-11 w-full", fieldSurface)}>
                              <SelectValue placeholder="Select difficulty" />
                            </SelectTrigger>
                            <SelectContent className="border-[#14111F]/15 bg-white text-[#14111F] dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-100">
                              {difficulties.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-sm font-medium text-slate-800 dark:text-slate-200">
                            Type
                          </Label>
                          <Select
                            value={type}
                            onValueChange={(val) => setType(val ?? "")}
                          >
                            <SelectTrigger className={cn("h-11 w-full", fieldSurface)}>
                              <SelectValue placeholder="Select question type" />
                            </SelectTrigger>
                            <SelectContent className="border-[#14111F]/15 bg-white text-[#14111F] dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-100">
                              {questionTypes.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-slate-800 dark:text-slate-200">
                          Number of Questions (Max {remainingSlotsInRound} for{" "}
                          {activeRound?.name})
                        </Label>
                        <Input
                          type="number"
                          min={1}
                          max={Math.max(1, remainingSlotsInRound)}
                          value={amount}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === "") {
                              setAmount("");
                              return;
                            }
                            const parsed = Number(val);
                            setAmount(
                              remainingSlotsInRound > 0
                                ? Math.min(parsed, remainingSlotsInRound)
                                : parsed,
                            );
                          }}
                          placeholder="Enter number of questions"
                          className={cn("h-11", fieldSurface)}
                        />
                      </div>

                      <Button
                        type="button"
                        onClick={handleGenerate}
                        disabled={
                          loading ||
                          selectedCategories.length === 0 ||
                          !amount ||
                          remainingSlotsInRound === 0
                        }
                        className={cn(
                          "h-11 w-full rounded-xl font-semibold disabled:opacity-50",
                          primaryBtnSurface,
                        )}
                      >
                        {loading
                          ? "Loading..."
                          : remainingSlotsInRound === 0
                            ? `${activeRound?.name ?? "Round"} Full (10/10)`
                            : `Add to ${activeRound?.name ?? "Round"}`}
                      </Button>
                    </div>
                  )}

                  {sourceTab === "manual" && (
                    <ManualQuestionForm
                      key={draftsVersion}
                      nextOrder={roundQuestions.length}
                      onAddQuestion={handleAddManualQuestion}
                      initialDraft={restoredDrafts.manual}
                      onDraftChange={handleManualDraft}
                    />
                  )}

                  {sourceTab === "upload" && (
                    <FileUploadForm
                      key={draftsVersion}
                      startOrder={roundQuestions.length}
                      onAddQuestions={handleAddManyQuestions}
                      initialDraft={restoredDrafts.upload}
                      onDraftChange={handleUploadDraft}
                    />
                  )}

                  {sourceTab === "ai" && (
                    <AiQuestionForm
                      key={draftsVersion}
                      startOrder={roundQuestions.length}
                      onAddQuestions={handleAddManyQuestions}
                      initialDraft={restoredDrafts.ai}
                      onDraftChange={handleAiDraft}
                    />
                  )}

                  {error && (
                    <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">
                      {error}
                    </p>
                  )}

                  {totalQuestionsCount === 0 && (
                    <div className="mt-5">{savePanel}</div>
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
                              : `No questions in ${activeRound.name} yet. Add questions on the left or switch rounds.`}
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

                    {/* Export PPTX / PDF, Save Draft & Play Live */}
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
                          onClick={handleSaveDraft}
                          disabled={deckSaving.saving}
                          className={outlineBtnSurface}
                        >
                          <Save className="mr-1.5 h-4 w-4" />
                          {deckSaving.saving ? "Saving…" : "Save Draft"}
                        </Button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {rounds.length > 1 && totalQuestionsCount > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleStartTrivia(true)}
                            className={cn(
                              outlineBtnSurface,
                              "h-11 rounded-xl px-4 font-semibold",
                            )}
                          >
                            Play All Rounds ({totalQuestionsCount})
                          </Button>
                        )}

                        <Button
                          type="button"
                          disabled={roundQuestions.length === 0}
                          onClick={() => handleStartTrivia(false)}
                          className="h-11 rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Play className="mr-2 h-4 w-4" />
                          Play Live ({roundQuestions.length})
                        </Button>
                      </div>
                    </div>
                    <div className="mt-3">{savePanel}</div>
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ACTIVE QUIZ VIEW — ANSWERS NOT REVEALED UNTIL END OF ROUND */}
          {isPlaying && activeQuestion && !finished && (
            <div
              className={cn(
                cardSurface,
                "mx-auto max-w-2xl space-y-6 rounded-3xl p-5 sm:p-6",
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setIsPlaying(false);
                    setPlayAllRounds(false);
                    setCurrentQuestion(0);
                    setAnswersByQuestionId({});
                  }}
                  className="text-slate-700 hover:bg-black/5 hover:text-[#14111F] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Back to Studio
                </Button>

                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                  <span>
                    {playAllRounds
                      ? "All Rounds"
                      : (activeRound?.name ?? "Trivia")}
                  </span>
                  <span>•</span>
                  <span>Answers revealed at round end</span>
                </div>
              </div>

              <div className="flex justify-between text-sm text-slate-600 dark:text-slate-400">
                <span>
                  Question {currentQuestion + 1} of {playableQuestions.length}
                </span>
                <span>
                  Answered:{" "}
                  {
                    playableQuestions.filter((q) =>
                      Boolean(answersByQuestionId[q.id]),
                    ).length
                  }
                  /{playableQuestions.length}
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-[#14111F]/10 dark:bg-white/10">
                <div
                  className="h-2 rounded-full bg-purple-600 transition-all dark:bg-purple-500"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <div className={cn(subCardSurface, "space-y-4 rounded-2xl p-4 sm:p-6")}>
                <h2 className="text-xl font-semibold leading-relaxed text-[#14111F] dark:text-white">
                  {activeQuestion.prompt}
                </h2>

                <div className="grid gap-3">
                  {activeQuestion.options.map((option, index) => {
                    const isSelected = currentSelectedOptionId === option.id;

                    return (
                      <Button
                        key={option.id}
                        type="button"
                        variant="ghost"
                        onClick={() =>
                          handleAnswer(activeQuestion.id, option.id)
                        }
                        className={cn(
                          "h-auto min-h-14 w-full justify-start border px-4 py-3 text-left transition-colors",
                          !isSelected &&
                            "border-[#14111F]/12 bg-white text-[#14111F] hover:bg-[#f3ebff] dark:border-white/10 dark:bg-[#1f1b2c] dark:text-slate-100 dark:hover:bg-white/10",
                          isSelected &&
                            "border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700 dark:border-purple-600 dark:bg-purple-600 dark:hover:bg-purple-700",
                        )}
                      >
                        {activeQuestion.type === "multiple_choice"
                          ? `${String.fromCharCode(65 + index)}. `
                          : ""}
                        {option.text}
                      </Button>
                    );
                  })}
                </div>

                {currentSelectedOptionId &&
                  (currentQuestion === playableQuestions.length - 1 ? (
                    <Button
                      type="button"
                      onClick={handleFinish}
                      className="w-full rounded-xl bg-emerald-600 font-semibold text-white hover:bg-emerald-700"
                    >
                      <Trophy className="mr-2 h-4 w-4" /> Finish Round & Reveal
                      Answers
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      onClick={handleNext}
                      className={cn(
                        "w-full rounded-xl font-semibold",
                        primaryBtnSurface,
                      )}
                    >
                      <ArrowRight className="mr-2 h-4 w-4" /> Next Question
                    </Button>
                  ))}
              </div>
            </div>
          )}

          {/* FINISHED VIEW — ONLY THE ANSWER REVEAL LIST SCROLLS */}
          {finished && (
            <div
              className={cn(
                cardSurface,
                "mx-auto flex max-h-[calc(100vh-140px)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl p-6",
              )}
            >
              {/* Fixed Header & Score Summary */}
              <div className="flex shrink-0 flex-col items-center space-y-3 text-center">
                <div className="text-5xl sm:text-6xl">{getMedal()}</div>
                <h2 className="text-2xl font-bold text-[#14111F] sm:text-3xl dark:text-white">
                  Round Complete!
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  You scored
                </p>
                <div className={cn(subCardSurface, "px-8 py-3")}>
                  <p className="text-4xl font-extrabold text-[#14111F] sm:text-5xl dark:text-white">
                    {score}
                    <span className="text-xl text-slate-500 sm:text-2xl dark:text-slate-400">
                      {" "}
                      / {playableQuestions.length}
                    </span>
                  </p>
                </div>
                <p className="text-sm text-slate-700 sm:text-base dark:text-slate-300">
                  {getResultMessage()}
                </p>
              </div>

              {/* Scrollable Answer Reveal Area Only */}
              <div
                className={cn(
                  subCardSurface,
                  "mt-5 min-h-0 flex-1 space-y-3 overflow-y-auto p-4 pr-2 sm:p-5",
                )}
              >
                <h3 className="sticky top-0 z-10 bg-[#faf7ff] pb-2 text-xs font-semibold tracking-wider text-slate-600 uppercase dark:bg-[#181522] dark:text-slate-400">
                  Answer Reveal
                </h3>
                {playableQuestions.map((q, idx) => {
                  const pickedId = answersByQuestionId[q.id];
                  const pickedOpt = q.options.find((o) => o.id === pickedId);
                  const correctOpt = q.options.find(
                    (o) => o.id === q.correctOptionId,
                  );
                  const isCorrect =
                    Boolean(pickedId && q.correctOptionId) &&
                    pickedId === q.correctOptionId;

                  return (
                    <div
                      key={q.id}
                      className="rounded-xl border border-[#14111F]/10 bg-white p-3.5 text-sm dark:border-white/10 dark:bg-[#110f17]"
                    >
                      <p className="font-medium text-[#14111F] dark:text-white">
                        {idx + 1}. {q.prompt}
                      </p>
                      <p
                        className={cn(
                          "mt-1 text-xs font-medium",
                          isCorrect
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400",
                        )}
                      >
                        Your answer: {pickedOpt?.text ?? "No answer"} (
                        {isCorrect ? "Correct" : "Incorrect"})
                      </p>
                      {!isCorrect && (
                        <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                          Correct answer: {correctOpt?.text ?? "N/A"}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Fixed Footer CTA */}
              <div className="mt-5 flex shrink-0 justify-center">
                <Button
                  type="button"
                  onClick={playAgain}
                  className={cn(
                    "h-11 w-full rounded-xl font-semibold sm:w-auto sm:px-8",
                    primaryBtnSurface,
                  )}
                >
                  Back to Builder
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>
    </>
  );
}