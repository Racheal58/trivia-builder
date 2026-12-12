"use client";

import { useEffect, useState } from "react";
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
import type { TriviaQuestion } from "@/lib/trivia/schemas"; // adjust path if needed
import { fetchOpenTdbQuestions } from "@/lib/opentdb"; // adjust path if needed
import ManualQuestionForm from "./ManualQuestionForm";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import Loader from "./Loader";
import { ArrowRight, Play, Trash2, Trophy } from "lucide-react";
import { getCategoryIcon } from "@/utils/categoryIcons";
import { cn } from "@/lib/utils";
import Confetti from "react-confetti";
import { useWindowSize } from "react-use";
import { createPortal } from "react-dom";
import FileUploadForm from "./FileUploadForm";
import AiQuestionForm from "./AiQuestionForm";

interface Category {
  id: number;
  name: string;
}

export default function QuestionForm() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState<string>("");
  const [difficulty, setDifficulty] = useState<string>("");
  const [amount, setAmount] = useState<number | "">("");
  const [type, setType] = useState<string>("");

  // New builder & session states
  const [sourceTab, setSourceTab] = useState<
    "opentdb" | "manual" | "upload" | "ai"
  >("opentdb");
  const [isPlaying, setIsPlaying] = useState(false);

  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { width, height } = useWindowSize();

  const selectedCategory = categories.find(
    (item) => item.id.toString() === category,
  );
  const activeQuestion = questions[currentQuestion];
  const CategoryIcon = getCategoryIcon(selectedCategory?.name ?? "General");
  const progress =
    questions.length > 0 ? ((currentQuestion + 1) / questions.length) * 100 : 0;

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

  async function handleGenerate() {
    if (!category || !amount) return;

    setLoading(true);
    setError("");

    try {
      const normalizedQuestions = await fetchOpenTdbQuestions({
        amount: Number(amount),
        category,
        difficulty:
          difficulty === "easy" ||
          difficulty === "medium" ||
          difficulty === "hard"
            ? difficulty
            : undefined,
        type: type === "multiple" || type === "boolean" ? type : undefined,
      });

      if (normalizedQuestions.length === 0) {
        setError(
          "No questions found. Try changing your category, difficulty, or number of questions.",
        );
        return;
      }

      // Append to existing round questions and re-index order
      setQuestions((prev) => {
        const combined = [...prev, ...normalizedQuestions];
        return combined.map((q, idx) => ({ ...q, order: idx }));
      });
    } catch (err) {
      console.error("Failed to load questions:", err);
      setError(
        err instanceof Error
          ? err.message
          : "No questions found for those filters. Try fewer or broader options.",
      );
    } finally {
      setLoading(false);
    }
  }

  function handleAddManyQuestions(newQuestions: TriviaQuestion[]) {
    setError("");
    setQuestions((prev) => {
      const updated = [...prev, ...newQuestions];
      return updated.map((q, idx) => ({ ...q, order: idx }));
    });
  }

  function handleAddManualQuestion(newQuestion: TriviaQuestion) {
    setError("");
    setQuestions((prev) => {
      const updated = [...prev, newQuestion];
      return updated.map((q, idx) => ({ ...q, order: idx }));
    });
  }

  function handleRemoveQuestion(questionId: string) {
    setQuestions((prev) =>
      prev
        .filter((q) => q.id !== questionId)
        .map((q, idx) => ({ ...q, order: idx })),
    );
  }

  function handleStartTrivia() {
    if (questions.length === 0) return;
    setCurrentQuestion(0);
    setSelectedOptionId(null);
    setScore(0);
    setFinished(false);
    setIsPlaying(true);
  }

  function handleNext() {
    setCurrentQuestion((prev) => prev + 1);
    setSelectedOptionId(null);
  }

  function handleFinish() {
    setFinished(true);
  }

  function handleAnswer(optionId: string, correctOptionId: string | null) {
    if (selectedOptionId !== null) return;

    setSelectedOptionId(optionId);

    if (correctOptionId && optionId === correctOptionId) {
      setScore((prev) => prev + 1);
    }
  }

  function playAgain() {
    setFinished(false);
    setIsPlaying(false);
    setQuestions([]);
    setCurrentQuestion(0);
    setSelectedOptionId(null);
    setScore(0);
    setCategory("");
    setDifficulty("");
    setAmount("");
    setType("");
    setError("");
  }

  function getResultMessage() {
    if (questions.length === 0) return "";
    const percentage = (score / questions.length) * 100;
    if (percentage === 100) return "Perfect score! You're a trivia master!";
    if (percentage >= 80) return "Excellent job!";
    if (percentage >= 60) return "Great work!";
    if (percentage >= 40) return "Nice effort!";
    return "Better luck next time!";
  }

  function getMedal() {
    if (questions.length === 0) return "";
    const percentage = (score / questions.length) * 100;
    if (percentage === 100) return "🏆";
    if (percentage >= 80) return "🥇";
    if (percentage >= 60) return "🥈";
    if (percentage >= 40) return "🥉";
    return "🎯";
  }

  return (
    <>
      {finished &&
        score === questions.length &&
        questions.length > 0 &&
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

      {loading && categories.length === 0 ? (
        <Loader />
      ) : (
        <Card className="w-full max-w-xl rounded-3xl bg-card p-4 sm:p-6 shadow-xl border-border">
          <CardContent className="space-y-6">
            {/* BUILDER VIEW */}
            {!isPlaying && !finished && (
              <div className="space-y-6">
                {/* Source Switcher */}
                <div className="grid grid-cols-4 gap-4 rounded-xl bg-muted p-1 text-sm">
                  <Button
                    type="button"
                    variant={sourceTab === "opentdb" ? "default" : "ghost"}
                    onClick={() => setSourceTab("opentdb")}
                    className="rounded-lg text-sm"
                  >
                    OpenTDB API
                  </Button>
                  <Button
                    type="button"
                    variant={sourceTab === "manual" ? "default" : "ghost"}
                    onClick={() => setSourceTab("manual")}
                    className="rounded-lg text-sm"
                  >
                    Create Question
                  </Button>
                  <Button
                    type="button"
                    variant={sourceTab === "upload" ? "default" : "ghost"}
                    onClick={() => setSourceTab("upload")}
                    className="rounded-lg text-sm"
                  >
                    Upload Question
                  </Button>
                  <Button
                    type="button"
                    variant={sourceTab === "ai" ? "default" : "ghost"}
                    onClick={() => setSourceTab("ai")}
                    className="rounded-lg text-sm"
                  >
                    AI Generator
                  </Button>
                </div>

                {sourceTab === "opentdb" && (
                  <div className="flex flex-col gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Category</Label>
                      <Select
                        value={category}
                        onValueChange={(val) => setCategory(val ?? "")}
                      >
                        <SelectTrigger className="h-12 w-full">
                          <SelectValue placeholder="Select category">
                            {selectedCategory?.name ?? "Select category"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {categories.map((item) => {
                            const Icon = getCategoryIcon(item.name);
                            return (
                              <SelectItem
                                key={item.id}
                                value={item.id.toString()}
                              >
                                <div className="flex items-center gap-2">
                                  <Icon className="h-4 w-4" />
                                  {item.name}
                                </div>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Difficulty</Label>
                      <Select
                        value={difficulty}
                        onValueChange={(val) => setDifficulty(val ?? "")}
                      >
                        <SelectTrigger className="h-12 w-full">
                          <SelectValue placeholder="Select difficulty" />
                        </SelectTrigger>
                        <SelectContent>
                          {difficulties.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium">
                        Number of Questions
                      </Label>
                      <Input
                        type="number"
                        min={1}
                        max={50}
                        value={amount}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAmount(val === "" ? "" : Number(val));
                        }}
                        placeholder="Enter number of questions"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Type</Label>
                      <Select
                        value={type}
                        onValueChange={(val) => setType(val ?? "")}
                      >
                        <SelectTrigger className="h-12 w-full">
                          <SelectValue placeholder="Select question type" />
                        </SelectTrigger>
                        <SelectContent>
                          {questionTypes.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <Button
                      onClick={handleGenerate}
                      disabled={loading || !category || !amount}
                      className="w-full h-12 rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 text-white font-semibold hover:opacity-90"
                    >
                      {loading ? "Loading..." : "Add OpenTDB Questions"}
                    </Button>
                  </div>
                )}

                {sourceTab === "manual" && (
                  <ManualQuestionForm
                    nextOrder={questions.length}
                    onAddQuestion={handleAddManualQuestion}
                  />
                )}

                {sourceTab === "upload" && (
                  <FileUploadForm
                    startOrder={questions.length}
                    onAddQuestions={handleAddManyQuestions}
                  />
                )}

                {sourceTab === "ai" && (
                  <AiQuestionForm
                    startOrder={questions.length}
                    onAddQuestions={handleAddManyQuestions}
                  />
                )}

                {error && <p className="text-sm text-red-500">{error}</p>}

                {/* Current Round Staging List */}
                <div className="border-t pt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">
                      Round Questions ({questions.length})
                    </h3>
                    {questions.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setQuestions([])}
                        className="text-muted-foreground"
                      >
                        Clear all
                      </Button>
                    )}
                  </div>

                  {questions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Fetch questions from OpenTDB or create your own to build
                      your round.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {questions.map((q, idx) => (
                        <div
                          key={q.id}
                          className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-medium truncate">
                              {idx + 1}. {q.prompt}
                            </p>
                            <p className="text-xs text-muted-foreground capitalize">
                              Source: {q.source} • {q.options.length} options
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleRemoveQuestion(q.id)}
                            aria-label="Remove question"
                          >
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  <Button
                    type="button"
                    disabled={questions.length === 0}
                    onClick={handleStartTrivia}
                    className="w-full h-12 rounded-xl bg-green-600 text-white font-semibold hover:bg-green-700"
                  >
                    <Play className="mr-2 h-4 w-4" /> Start Trivia (
                    {questions.length})
                  </Button>
                </div>
              </div>
            )}

            {/* FINISHED VIEW */}
            {finished && (
              <div className="mt-4 w-full rounded-3xl border bg-card p-6 shadow-xl">
                <div className="flex flex-col items-center space-y-6 p-6 sm:p-8">
                  <div className="text-6xl sm:text-7xl">{getMedal()}</div>
                  <div className="space-y-2 text-center">
                    <h2 className="text-2xl font-bold sm:text-3xl">
                      Trivia Complete!
                    </h2>
                    <p className="text-muted-foreground">You scored</p>
                    <div className="rounded-2xl bg-muted px-8 py-4">
                      <p className="text-5xl font-extrabold sm:text-6xl">
                        {score}
                        <span className="text-muted-foreground text-2xl sm:text-3xl">
                          {" "}
                          / {questions.length}
                        </span>
                      </p>
                    </div>
                    <p className="text-base text-muted-foreground sm:text-lg">
                      {getResultMessage()}
                    </p>
                  </div>
                  <Button
                    onClick={playAgain}
                    className="w-full h-12 rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 text-white font-semibold hover:opacity-90 sm:w-auto sm:px-8"
                  >
                    Play Again
                  </Button>
                </div>
              </div>
            )}

            {/* ACTIVE QUIZ VIEW */}
            {isPlaying && activeQuestion && !finished && (
              <div className="rounded-2xl border-border bg-card text-card-foreground p-2 space-y-6">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CategoryIcon className="h-4 w-4" />
                  <span>{selectedCategory?.name ?? "Trivia"}</span>
                  <span>•</span>
                  <span className="capitalize">{activeQuestion.source}</span>
                </div>

                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>
                    Question {currentQuestion + 1} of {questions.length}
                  </span>
                  <span>
                    Score: {score}/{questions.length}
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-muted">
                  <div
                    className="h-2 rounded-full bg-linear-to-r from-indigo-500 to-purple-500 transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <div className="rounded-xl border-border bg-card text-card-foreground p-4 sm:p-6 shadow-sm space-y-4">
                  <h2 className="text-xl font-semibold leading-relaxed">
                    {activeQuestion.prompt}
                  </h2>

                  <div className="grid gap-3">
                    {activeQuestion.options.map((option, index) => {
                      const isSelected = selectedOptionId === option.id;
                      const isCorrect =
                        option.id === activeQuestion.correctOptionId;

                      return (
                        <Button
                          key={option.id}
                          variant="ghost"
                          disabled={selectedOptionId !== null}
                          onClick={() =>
                            handleAnswer(
                              option.id,
                              activeQuestion.correctOptionId,
                            )
                          }
                          className={cn(
                            "justify-start min-h-14 h-auto w-full border text-left py-3 px-4 transition-colors",
                            selectedOptionId === null &&
                              "bg-muted hover:bg-muted/80",
                            selectedOptionId !== null &&
                              isCorrect &&
                              "border-green-500 bg-green-500 text-white hover:bg-green-500",
                            selectedOptionId !== null &&
                              isSelected &&
                              !isCorrect &&
                              "border-red-500 bg-red-500 text-white hover:bg-red-500",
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

                  {selectedOptionId !== null &&
                    (currentQuestion === questions.length - 1 ? (
                      <Button
                        onClick={handleFinish}
                        className="w-full rounded-xl bg-green-600 text-white font-semibold hover:bg-green-700"
                      >
                        <Trophy className="mr-2 h-4 w-4" /> Finish Trivia
                      </Button>
                    ) : (
                      <Button
                        onClick={handleNext}
                        className="w-full rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                      >
                        <ArrowRight className="mr-2 h-4 w-4" /> Next Question
                      </Button>
                    ))}
                </div>
              </div>
            )}

            {error && <p className="text-sm text-red-500 py-2">{error}</p>}
          </CardContent>
        </Card>
      )}
    </>
  );
}
