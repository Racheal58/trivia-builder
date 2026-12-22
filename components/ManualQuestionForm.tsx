"use client";

import { useEffect, useState } from "react";
import type { ManualDraft } from "@/lib/decks/transfer";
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
} from "@/lib/trivia/schemas"; // adjust path if needed
import { Plus, CheckCircle2 } from "lucide-react";

interface ManualQuestionFormProps {
  nextOrder: number;
  onAddQuestion: (question: TriviaQuestion) => void;
  initialDraft?: ManualDraft;
  onDraftChange?: (draft: ManualDraft) => void;
}

export default function ManualQuestionForm({
  nextOrder,
  onAddQuestion,
  initialDraft,
  onDraftChange,
}: ManualQuestionFormProps) {
  const [prompt, setPrompt] = useState(initialDraft?.prompt ?? "");
  const [type, setType] = useState<"multiple_choice" | "true_false">(
    initialDraft?.type ?? "multiple_choice"
  );
  const [choices, setChoices] = useState<string[]>(
    initialDraft?.choices ?? ["", "", "", ""]
  );
  const [correctIndex, setCorrectIndex] = useState<number>(
    initialDraft?.correctIndex ?? 0
  );
  const [explanation, setExplanation] = useState(initialDraft?.explanation ?? "");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    onDraftChange?.({ prompt, type, choices, correctIndex, explanation });
  }, [onDraftChange, prompt, type, choices, correctIndex, explanation]);

  function handleTypeChange(val: string | null) {
    const nextType =
      val === "true_false" ? "true_false" : "multiple_choice";
    setType(nextType);
    setCorrectIndex(0);
    setFormError("");

    if (nextType === "true_false") {
      setChoices(["True", "False"]);
    } else {
      setChoices(["", "", "", ""]);
    }
  }

  function handleChoiceChange(index: number, value: string) {
    setChoices((prev) => prev.map((item, i) => (i === index ? value : item)));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");

    const builtOptions: AnswerOption[] = choices
      .map((text) => text.trim())
      .filter((text) => text.length > 0)
      .map((text) => ({
        id: crypto.randomUUID(),
        text,
      }));

    // Match the selected correct index to the filtered options
    const rawCorrectText = choices[correctIndex]?.trim();
    const matchedCorrect = builtOptions.find(
      (opt) => opt.text === rawCorrectText
    );

    const candidate = {
      id: crypto.randomUUID(),
      prompt: prompt.trim(),
      type,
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
      setFormError(parsed.error.issues[0]?.message ?? "Please check your inputs.");
      return;
    }

    onAddQuestion(parsed.data);

    // Reset form for the next question
    setPrompt("");
    setExplanation("");
    setCorrectIndex(0);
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
          </SelectContent>
        </Select>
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
        <Label>Answer Options (click the circle to mark the right answer)</Label>
        <div className="space-y-2">
          {choices.map((choice, index) => {
            const isCorrect = correctIndex === index;
            return (
              <div key={index} className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={isCorrect ? "default" : "outline"}
                  size="icon"
                  onClick={() => setCorrectIndex(index)}
                  className={
                    isCorrect
                      ? "bg-green-600 hover:bg-green-700 text-white shrink-0"
                      : "shrink-0"
                  }
                  title="Mark as correct answer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                </Button>

                <Input
                  value={choice}
                  disabled={type === "true_false"}
                  onChange={(e) => handleChoiceChange(index, e.target.value)}
                  placeholder={`Option ${String.fromCharCode(65 + index)}`}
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
        className="w-full h-11 rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 text-white font-semibold hover:opacity-90"
      >
        <Plus className="mr-2 h-4 w-4" /> Add Question to Round
      </Button>
    </form>
  );
}