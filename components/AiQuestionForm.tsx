"use client";

import { useEffect, useState } from "react";
import type { AiDraft } from "@/lib/decks/transfer";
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
import { Sparkles } from "lucide-react";
import type { TriviaQuestion } from "@/lib/trivia/schemas"; // adjust path if needed

interface AiQuestionFormProps {
  startOrder: number;
  onAddQuestions: (questions: TriviaQuestion[]) => void;
  initialDraft?: AiDraft;
  onDraftChange?: (draft: AiDraft) => void;
}

export default function AiQuestionForm({
  startOrder,
  onAddQuestions,
  initialDraft,
  onDraftChange,
}: AiQuestionFormProps) {
  const [topic, setTopic] = useState(initialDraft?.topic ?? "");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">(
    initialDraft?.difficulty ?? "medium"
  );
  const [amount, setAmount] = useState<number>(initialDraft?.amount ?? 5);
  const [type, setType] = useState<"multiple_choice" | "true_false" | "mixed">(
    initialDraft?.type ?? "multiple_choice"
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    onDraftChange?.({ topic, difficulty, amount, type });
  }, [onDraftChange, topic, difficulty, amount, type]);

  async function handleGenerateAi(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/generate-trivia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          difficulty,
          amount,
          type,
          startOrder,
        }),
      });

      const rawText = await res.text();
      let data: { error?: string; questions?: TriviaQuestion[] } = {};

      try {
        data = JSON.parse(rawText);
      } catch {
        console.error("Non-JSON response from /api/generate-trivia:", rawText);
        throw new Error(
          `Server returned non-JSON (status ${res.status}). Check your VS Code terminal logs for server errors.`
        );
      }
      
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate AI questions.");
      }

      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        setError("No valid questions were returned. Try a slightly broader topic.");
        return;
      }

      onAddQuestions(data.questions);
      setTopic("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while generating AI questions."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleGenerateAi} className="space-y-4">
      <div className="space-y-2">
        <Label>Topic or Theme</Label>
        <Input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g., Afrobeats history, Space exploration, World capitals"
        />
      </div>

      <div className="space-y-2">
        <Label>Difficulty</Label>
        <Select
          value={difficulty}
          onValueChange={(val) =>
            setDifficulty(
              val === "easy" || val === "hard" ? val : "medium"
            )
          }
        >
          <SelectTrigger className="h-11 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="easy">Easy</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="hard">Hard</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>Number of Questions</Label>
        <Input
          type="number"
          min={1}
          max={20}
          value={amount}
          onChange={(e) => setAmount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
        />
      </div>

      <div className="space-y-2">
        <Label>Question Type</Label>
        <Select
          value={type}
          onValueChange={(val) =>
            setType(
              val === "true_false" || val === "mixed"
                ? val
                : "multiple_choice"
            )
          }
        >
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

      {error && <p className="text-sm text-red-500">{error}</p>}

      <Button
        type="submit"
        disabled={loading || !topic.trim()}
        className="w-full h-12 rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 text-white font-semibold hover:opacity-90"
      >
        <Sparkles className="mr-2 h-4 w-4" />
        {loading ? "Generating with AI..." : "Generate AI Questions"}
      </Button>
    </form>
  );
}