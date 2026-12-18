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
import { Sparkles } from "lucide-react";
import type { TriviaQuestion } from "@/lib/trivia/schemas";

interface AiQuestionFormProps {
  startOrder: number;
  onAddQuestions: (questions: TriviaQuestion[]) => void;
}

export default function AiQuestionForm({
  startOrder,
  onAddQuestions,
}: AiQuestionFormProps) {
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">(
    "medium"
  );
  const [amount, setAmount] = useState<number>(10);
  const [type, setType] = useState<"multiple_choice" | "true_false" | "mixed">(
    "multiple_choice"
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleGenerateAi(e: React.FormEvent) {
    e.preventDefault();
    const cleanTopic = topic.trim();
    if (!cleanTopic) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/generate-trivia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: cleanTopic,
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
        setError(
          "No valid questions were returned. Try a slightly broader topic."
        );
        return;
      }

      const taggedQuestions = data.questions.map((q) => {
        const existingCategory = (q as TriviaQuestion & { category?: unknown })
          .category;
        const resolvedCategory =
          typeof existingCategory === "string" && existingCategory.trim().length > 0
            ? existingCategory.trim()
            : cleanTopic;

        return {
          ...q,
          category: resolvedCategory,
        } as TriviaQuestion;
      });

      onAddQuestions(taggedQuestions);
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
        <Label>Topic or Category</Label>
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
          onChange={(e) =>
            setAmount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
          }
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
        className="h-12 w-full rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 font-semibold text-white hover:opacity-90"
      >
        <Sparkles className="mr-2 h-4 w-4" />
        {loading ? "Generating with AI..." : "Generate AI Questions"}
      </Button>
    </form>
  );
}