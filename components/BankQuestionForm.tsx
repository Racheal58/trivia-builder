"use client";

import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TriviaQuestion } from "@/lib/trivia/schemas";
import { cn } from "@/lib/utils";

interface BankQuestionFormProps {
  bankCategories: string[];
  activeRoundName: string;
  remainingSlotsInRound: number;
  fieldSurface: string;
  primaryBtnSurface: string;
  onAddQuestions: (
    questions: TriviaQuestion[],
    addedCategoryNames?: string[],
  ) => void;
  onError: (message: string) => void;
}

export default function BankQuestionForm({
  bankCategories,
  activeRoundName,
  remainingSlotsInRound,
  fieldSurface,
  primaryBtnSurface,
  onAddQuestions,
  onError,
}: BankQuestionFormProps) {
  const [bankCategory, setBankCategory] = useState<string>("all");
  const [bankDifficulty, setBankDifficulty] = useState<string>("all");
  const [bankSearch, setBankSearch] = useState<string>("");
  const [bankAmount, setBankAmount] = useState<number | "">(10);
  const [bankResultsCount, setBankResultsCount] = useState<number>(0);
  const [bankLoading, setBankLoading] = useState(false);

  async function handleFetchFromBank() {
    setBankLoading(true);
    onError("");

    try {
      const params = new URLSearchParams();
      if (bankCategory && bankCategory !== "all") {
        params.set("category", bankCategory);
      }
      if (bankDifficulty && bankDifficulty !== "all") {
        params.set("difficulty", bankDifficulty);
      }
      if (bankSearch.trim()) {
        params.set("q", bankSearch.trim());
      }
      const requestedLimit =
        typeof bankAmount === "number" && bankAmount > 0
          ? Math.min(bankAmount, remainingSlotsInRound || 10)
          : remainingSlotsInRound || 10;
      params.set("limit", String(requestedLimit));

      const res = await fetch(`/api/bank-questions?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch from question bank.");
      }

      const qs: (TriviaQuestion & { category?: string })[] = Array.isArray(
        data?.questions,
      )
        ? data.questions
        : [];

      if (qs.length === 0) {
        setBankResultsCount(0);
        onError("No matching questions found in the bank for those filters.");
        return;
      }

      setBankResultsCount(qs.length);

      const uniqueIds = qs.map((item, i) => ({
        ...item,
        id: `${item.id}-${Date.now()}-${i}`,
      }));
      const cats = Array.from(
        new Set(
          qs
            .map((item) => item.category?.trim())
            .filter((c): c is string => Boolean(c)),
        ),
      );
      onAddQuestions(uniqueIds, cats);
    } catch (err) {
      console.error("Failed to fetch bank questions:", err);
      onError(
        err instanceof Error
          ? err.message
          : "Could not load questions from the bank.",
      );
    } finally {
      setBankLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-slate-800 dark:text-slate-200">
          Category
        </Label>
        <Select
          value={bankCategory}
          onValueChange={(val) => setBankCategory(val ?? "all")}
        >
          <SelectTrigger className={cn("!h-11 w-full", fieldSurface)}>
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent className="border-[#14111F]/15 bg-white text-[#14111F] dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-100">
            <SelectItem value="all">All Categories</SelectItem>
            {bankCategories.map((cat) => (
              <SelectItem key={cat} value={cat}>
                {cat}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 items-start gap-3.5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Difficulty
          </Label>
          <Select
            value={bankDifficulty}
            onValueChange={(val) => setBankDifficulty(val ?? "all")}
          >
            <SelectTrigger className={cn("!h-11 w-full", fieldSurface)}>
              <SelectValue placeholder="All difficulties" />
            </SelectTrigger>
            <SelectContent className="border-[#14111F]/15 bg-white text-[#14111F] dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-100">
              <SelectItem value="all">All Difficulties</SelectItem>
              <SelectItem value="easy">Easy</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="hard">Hard</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Questions (Max {remainingSlotsInRound})
          </Label>
          <Input
            type="number"
            min={1}
            max={Math.max(1, remainingSlotsInRound)}
            value={bankAmount}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "") {
                setBankAmount("");
                return;
              }
              const parsed = Number(val);
              setBankAmount(
                remainingSlotsInRound > 0
                  ? Math.min(parsed, remainingSlotsInRound)
                  : parsed,
              );
            }}
            placeholder="5"
            className={cn("!h-11", fieldSurface)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-sm font-medium text-slate-800 dark:text-slate-200">
          Keyword Filter (optional)
        </Label>
        <Input
          value={bankSearch}
          onChange={(e) => setBankSearch(e.target.value)}
          placeholder="Search bank prompts or topics..."
          className={cn("!h-11", fieldSurface)}
        />
      </div>

      <Button
        type="button"
        onClick={handleFetchFromBank}
        disabled={bankLoading || remainingSlotsInRound === 0}
        className={cn(
          "h-11 w-full rounded-xl font-semibold disabled:opacity-50",
          primaryBtnSurface,
        )}
      >
        {bankLoading
          ? "Loading from Bank..."
          : remainingSlotsInRound === 0
            ? `${activeRoundName} Full (10/10)`
            : `Add to ${activeRoundName}`}
      </Button>

      {bankResultsCount > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Last pulled {bankResultsCount} question(s) from the Question Bank.
        </p>
      )}
    </div>
  );
}