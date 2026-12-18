"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  questionSchema,
  type AnswerOption,
  type TriviaQuestion,
} from "@/lib/trivia/schemas";
import { CheckCircle2, Info, Shuffle } from "lucide-react";

type ManualQuestionType = "multiple_choice" | "true_false" | "mixed";

interface ManualQuestionFormProps {
  nextOrder: number;
  activeRoundName: string;
  onAddQuestion: (question: TriviaQuestion) => void;
}

function getRandomIndex(length: number): number {
  if (length <= 1) return 0;
  return Math.floor(Math.random() * length);
}

export default function ManualQuestionForm({
  nextOrder,
  activeRoundName,
  onAddQuestion,
}: ManualQuestionFormProps) {
  const [prompt, setPrompt] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState<ManualQuestionType>("multiple_choice");
  const [choices, setChoices] = useState<string[]>(["", "", "", ""]);
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [explanation, setExplanation] = useState("");
  const [formError, setFormError] = useState("");

  function handleTypeChange(val: string | null) {
    const nextType: ManualQuestionType =
      val === "true_false" || val === "mixed" ? val : "multiple_choice";
    setType(nextType);
    setFormError("");

    if (nextType === "true_false") {
      setChoices(["True", "False"]);
      setCorrectIndex(getRandomIndex(2));
    } else {
      setChoices(["", "", "", ""]);
      setCorrectIndex(0);
    }
  }

  function handleChoiceChange(index: number, value: string) {
    setChoices((prev) => prev.map((item, i) => (i === index ? value : item)));
  }

  function handleRandomizeCorrectAnswer() {
    if (type === "true_false") {
      setCorrectIndex(getRandomIndex(2));
      return;
    }

    const filledIndices = choices
      .map((text, idx) => (text.trim().length > 0 ? idx : -1))
      .filter((idx) => idx !== -1);

    if (filledIndices.length === 0) {
      setCorrectIndex(getRandomIndex(choices.length));
      return;
    }

    const pickedIdx = filledIndices[getRandomIndex(filledIndices.length)];
    setCorrectIndex(pickedIdx);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");

    // Randomize the correct slot among non-empty choices (or True/False) on submit
    let activeCorrectIndex = correctIndex;
    if (type === "true_false") {
      activeCorrectIndex = getRandomIndex(2);
    } else {
      const filledIndices = choices
        .map((text, idx) => (text.trim().length > 0 ? idx : -1))
        .filter((idx) => idx !== -1);
      if (filledIndices.length > 0) {
        activeCorrectIndex =
          filledIndices[getRandomIndex(filledIndices.length)];
      }
    }

    const builtOptions: AnswerOption[] = choices
      .map((text) => text.trim())
      .filter((text) => text.length > 0)
      .map((text) => ({
        id: crypto.randomUUID(),
        text,
      }));

    const rawCorrectText = choices[activeCorrectIndex]?.trim();
    const matchedCorrect = builtOptions.find(
      (opt) => opt.text === rawCorrectText,
    );

    const resolvedCategory = category.trim() || "Custom";
    const schemaType = type === "true_false" ? "true_false" : "multiple_choice";

    const candidate = {
      id: crypto.randomUUID(),
      prompt: prompt.trim(),
      type: schemaType,
      options: builtOptions,
      correctOptionId: matchedCorrect ? matchedCorrect.id : null,
      acceptedAnswers: [],
      explanation: explanation.trim() || undefined,
      source: "manual" as const,
      points: 10,
      order: nextOrder,
    };

    const parsed = questionSchema.safeParse(candidate);

    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? "Please check your inputs.",
      );
      return;
    }

    onAddQuestion({
      ...parsed.data,
      type:
        type === "mixed"
          ? ("mixed" as TriviaQuestion["type"])
          : parsed.data.type,
      category: resolvedCategory,
    } as TriviaQuestion);

    setPrompt("");
    setExplanation("");
    setCorrectIndex(
      type === "true_false" ? getRandomIndex(2) : getRandomIndex(4),
    );
    setChoices(type === "true_false" ? ["True", "False"] : ["", "", "", ""]);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label>Question Type</Label>
        <Select value={type} onValueChange={handleTypeChange}>
          <SelectTrigger className="h-11 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="multiple_choice">Multiple Choice</SelectItem>
            <SelectItem value="true_false">True / False</SelectItem>
            <SelectItem value="mixed">Mixed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>Category (optional)</Label>
        <Input
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="e.g., Music, Sports, Pop Culture"
        />
      </div>

      <div className="space-y-2">
        <Label>Question</Label>
        <Input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="e.g., Which Nigerian artist released 'Essence' in 2020?"
        />
      </div>

      <div className="space-y-2">
        <div className="flex justify-between gap-2">
          <div className="flex items-center gap-2">
            <Label>Answer Options </Label>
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
                  {type === "mixed"
                    ? "Fill 2–4 choices — e.g., True/False or A–D — and mark the answer"
                    : "Click a circle or randomize which option is correct"}
                </p>
              </div>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRandomizeCorrectAnswer}
            className="h-7 shrink-0 gap-1.5 text-xs"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Randomize
          </Button>
        </div>
        <div className="space-y-2">
          {choices.map((choice, index) => {
            const isCorrect = correctIndex === index;
            const letter = String.fromCharCode(65 + index);
            return (
              <div key={index} className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={isCorrect ? "default" : "outline"}
                  size="icon"
                  onClick={() => setCorrectIndex(index)}
                  className={
                    isCorrect
                      ? "shrink-0 bg-green-600 text-white hover:bg-green-700"
                      : "shrink-0"
                  }
                  title={`Mark Option ${letter} as correct answer`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                </Button>

                <Input
                  value={choice}
                  disabled={type === "true_false"}
                  onChange={(e) => handleChoiceChange(index, e.target.value)}
                  placeholder={`Option ${letter}`}
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Fun Fact / Explanation (optional)</Label>
        <Input
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
          placeholder="Shown after players answer (optional)"
        />
      </div>

      {formError && <p className="text-sm text-red-500">{formError}</p>}

      <Button
        type="submit"
        className="h-11 w-full rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 font-semibold text-white hover:opacity-90"
      >
        {`Add Question to ${activeRoundName}`}
      </Button>
    </form>
  );
}
