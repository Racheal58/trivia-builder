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
import {
  difficulties,
  getCategories,
  getQuestions,
  questionTypes,
} from "@/services/trivia";
import { Input } from "@/components/ui/input";
import { Difficulty, TriviaQuestion } from "@/types/trivia";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { decode } from "he";
import Loader from "./Loader";
import { ArrowRight, Trophy } from "lucide-react";
import { getCategoryIcon } from "@/utils/categoryIcons";
import { cn } from "@/lib/utils";
import Confetti from "react-confetti";
import { useWindowSize } from "react-use";
import { createPortal } from "react-dom";


interface Category {
  id: number;
  name: string;
}

export default function QuestionForm() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState<string | null>("");
  const [difficulty, setDifficulty] = useState<string | null>("");
  const [amount, setAmount] = useState<number | "">("");
  const [type, setType] = useState<string | null>("");

  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { width, height } = useWindowSize();


  // Load categories when page opens
  useEffect(() => {
    async function loadCategories() {
      setLoading(true);

      try {
        const data = await getCategories();

        setCategories(data);
      } catch (error) {
        console.error("Failed to load categories:", error);
      } finally {
        setLoading(false);
      }
    }

    loadCategories();
  }, []);

  async function handleGenerate() {
    if (!category) {
      return;
    }
    if (!amount) return;

    setLoading(true);

    try {
      setError("");

      const data = await getQuestions({
        amount: Number(amount),
        category: Number(category),
        difficulty: difficulty as Difficulty,
        type: type as "boolean" | "multiple" | undefined,
      });

      if (data.length === 0) {
        setError(
          "No questions found. Try changing your category, difficulty, or number of questions.",
        );
        return;
      }

      const questionsWithOptions = data.map((question) => ({
        ...question,
        options: shuffleOptions(question),
      }));

      setQuestions(questionsWithOptions);
    } catch (error) {
      console.error("Failed to load questions:", error);
    } finally {
      setLoading(false);
    }
  }

  const selectedCategory = categories.find(
    (item) => item.id.toString() === category,
  );

  const progress = ((currentQuestion + 1) / questions.length) * 100;

  function handleNext() {
    setCurrentQuestion((prev) => prev + 1);
    setSelectedAnswer(null);
  }

  function handleFinish() {
    setFinished(true);
  }

  function handleAnswer(option: string, correctAnswer: string) {
    if (selectedAnswer) return; // prevent changing answer

    setSelectedAnswer(option);

    if (option === correctAnswer) {
      setScore((prev) => prev + 1);
    }
  }

  function shuffleOptions(question: TriviaQuestion) {
    return question.type === "multiple"
      ? [...question.incorrect_answers, question.correct_answer].sort(
          () => Math.random() - 0.5,
        )
      : ["True", "False"];
  }

  function playAgain() {
    setFinished(false);
    setQuestions([]);
    setCurrentQuestion(0);
    setSelectedAnswer(null);
    setScore(0);

    setCategory("");
    setDifficulty("");
    setAmount("");
    setType("");
  }

  function getResultMessage() {
  if (questions.length === 0) return "";

  const percentage = (score / questions.length) * 100;

  if (percentage === 100)
    return "Perfect score! You're a trivia master!";
  if (percentage >= 80)
    return "Excellent job!";
  if (percentage >= 60)
    return "Great work!";
  if (percentage >= 40)
    return "Nice effort!";
  return "Better luck next time!";
}


  function getMedal() {
  if (questions.length === 0) return "";

  const percentage = (score / questions.length) * 100;

  if (percentage === 100) return "🏆";
  if (percentage >= 80) return "🥇";
  if (percentage >= 60) return "🥈";
  if (percentage >= 40) return "🥉";

  return "💪";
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
          <CardContent>
            {questions.length === 0 && !finished && (
              <div className="flex flex-col gap-2">
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Category</Label>

                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger className="h-12 w-full max-w-l">
                      <SelectValue>
                        {selectedCategory?.name ?? "Select category"}
                      </SelectValue>
                    </SelectTrigger>

                    <SelectContent>
                      {categories.map((item) => (
                        <SelectItem key={item.id} value={item.id.toString()}>
                          <div className="flex items-center gap-2">
                            {(() => {
                              const Icon = getCategoryIcon(item.name);
                              return <Icon className="h-4 w-4" />;
                            })()}

                            {item.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {/* Difficulty */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Difficulty</Label>

                  <Select value={difficulty} onValueChange={setDifficulty}>
                    <SelectTrigger className="h-12 w-full max-w-l">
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
                {/* Amount */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">
                    Number of Questions
                  </Label>

                  <Input
                    className="h-"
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

                  <Select value={type} onValueChange={setType}>
                    <SelectTrigger className="h-12 w-full max-w-l">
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

                <div className="space-y-2">
                  <Button
                    onClick={handleGenerate}
                    disabled={loading || !category}
                    className="w-full h-12 rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 text-white font-semibold hover:opacity-90"
                  >
                    {loading ? "Generating..." : "Generate Trivia"}
                  </Button>
                </div>
              </div>
            )}
            {finished && (
  <div className="relative">
    

    <div className="mt-4 w-full rounded-3xl border bg-card p-6 shadow-xl">
      <div className="flex flex-col items-center space-y-6 p-6 sm:p-8">

        <div className="text-6xl sm:text-7xl">
          {getMedal()}
        </div>

        <div className="space-y-2 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">
            Trivia Complete!
          </h2>

          <p className="text-muted-foreground">
            You scored
          </p>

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
          className="w-full h-12 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold hover:opacity-90 sm:w-auto sm:px-8"
        >
          Play Again
        </Button>
      </div>
    </div>
  </div>
)}


            {/* Question display */}
            {questions.length > 0 && !finished && (
              <div className="rounded-2xl border-border bg-card text-card-foreground p-2 space-y-6">
                <h2 className="text-base sm:text-xl font-semibold leading-relaxed">
                  Questions
                </h2>

                {questions.length > 0 && (
                  <>
                    {(() => {
                      const question = questions[currentQuestion];

                      const options = question.options;

                      const CategoryIcon = getCategoryIcon(question.category);

                      return (
                        <div className="space-y-6">
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <CategoryIcon className="h-4 w-4" />

                            <span>{decode(question.category)}</span>

                            <span>•</span>

                            <span>{question.difficulty}</span>
                          </div>

                          <div className="flex justify-between text-sm text-muted-foreground">
                            <span>
                              Question {currentQuestion + 1} of{" "}
                              {questions.length}
                            </span>
                            Score: {score}/{questions.length}
                          </div>

                          <div className="h-2 w-full rounded-full bg-muted">
                            <div
                              className="h-2 rounded-full bg-linear-to-r from-indigo-500 to-purple-500 transition-all"
                              style={{
                                width: `${progress}%`,
                              }}
                            />
                          </div>
                          <div className="rounded-xl border-border bg-card text-card-foreground p-4 sm:p-6 shadow-sm space-y-4">
                            <h2 className="text-xl font-semibold leading-relaxed">
                              {decode(question.question)}
                            </h2>

                            <div className="grid gap-3">
                              {options.map((option, index) => {
                                const isSelected = selectedAnswer === option;
                                const isCorrect =
                                  decode(option) ===
                                  decode(question.correct_answer);

                                return (
                                  <Button
                                    key={option}
                                    variant="ghost"
                                    disabled={selectedAnswer !== null}
                                    onClick={() =>
                                      handleAnswer(
                                        option,
                                        question.correct_answer,
                                      )
                                    }
                                    className={cn(
                                      "justify-start min-h-14 h-auto w-full border text-left py-3 px-4 transition-colors",

                                      !selectedAnswer &&
                                        "bg-muted hover:bg-muted/80",

                                      selectedAnswer &&
                                        isCorrect &&
                                        "border-green-500 bg-green-500 text-white hover:bg-green-500",

                                      selectedAnswer &&
                                        isSelected &&
                                        !isCorrect &&
                                        "border-red-500 bg-red-500 text-white hover:bg-red-500",
                                    )}
                                  >
                                    {question.type === "multiple"
                                      ? `${String.fromCharCode(65 + index)}. `
                                      : ""}
                                    {decode(option)}
                                  </Button>
                                );
                              })}
                            </div>

                            {selectedAnswer &&
                              (currentQuestion === questions.length - 1 ? (
                                <Button
                                  onClick={handleFinish}
                                  className="w-full rounded-xl bg-green-600 text-white font-semibold hover:bg-green-700"
                                >
                                  <Trophy /> Finish Trivia
                                </Button>
                              ) : (
                                <Button
                                  onClick={handleNext}
                                  className="w-full rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                                >
                                  <ArrowRight /> Next Question
                                </Button>
                              ))}
                          </div>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            )}

            {error && <p className="text-sm text-red-500 py-2">{error}</p>}
          </CardContent>
        </Card>
      )}
    </>
  );
}
