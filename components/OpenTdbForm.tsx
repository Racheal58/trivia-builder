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
import { difficulties, questionTypes } from "@/services/trivia";
import { fetchOpenTdbQuestions } from "@/lib/opentdb";
import type { TriviaQuestion } from "@/lib/trivia/schemas";
import { getCategoryIcon } from "@/utils/categoryIcons";
import { cn } from "@/lib/utils";

interface Category {
  id: number;
  name: string;
}

interface OpenTdbFormProps {
  categories: Category[];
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

export default function OpenTdbForm({
  categories,
  activeRoundName,
  remainingSlotsInRound,
  fieldSurface,
  primaryBtnSurface,
  onAddQuestions,
  onError,
}: OpenTdbFormProps) {
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<string>("");
  const [amount, setAmount] = useState<number | "">("");
  const [type, setType] = useState<string>("");
  const [loading, setLoading] = useState(false);

  function toggleCategory(catId: string) {
    setSelectedCategories((prev) =>
      prev.includes(catId)
        ? prev.filter((id) => id !== catId)
        : [...prev, catId],
    );
  }

  async function handleGenerate() {
    if (selectedCategories.length === 0 || !amount) return;

    setLoading(true);
    onError("");

    try {
      const perCategoryAmount = Math.max(
        1,
        Math.ceil(Number(amount) / selectedCategories.length),
      );

      const categoryResults = await Promise.all(
        selectedCategories.map(async (catId) => {
          const catName =
            categories.find((c) => c.id.toString() === catId)?.name ?? "";
          const qs = await fetchOpenTdbQuestions({
            amount: perCategoryAmount,
            category: catId,
            difficulty:
              difficulty === "easy" ||
              difficulty === "medium" ||
              difficulty === "hard"
                ? difficulty
                : undefined,
            type: type === "multiple" || type === "boolean" ? type : undefined,
          });
          return qs.map((q) =>
            catName ? ({ ...q, category: catName } as TriviaQuestion) : q,
          );
        }),
      );

      const normalizedQuestions = categoryResults
        .flat()
        .slice(0, Number(amount));

      if (normalizedQuestions.length === 0) {
        onError(
          "No questions found. Try changing your category, difficulty, or number of questions.",
        );
        return;
      }

      const categoryNames = selectedCategories
        .map((id) => categories.find((c) => c.id.toString() === id)?.name)
        .filter((name): name is string => Boolean(name));

      onAddQuestions(normalizedQuestions, categoryNames);
    } catch (err) {
      console.error("Failed to load questions:", err);
      onError(
        err instanceof Error
          ? err.message
          : "No questions found for selected options.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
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

      <div className="grid grid-cols-1 items-end gap-3.5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Difficulty
          </Label>
          <Select
            value={difficulty}
            onValueChange={(val) => setDifficulty(val ?? "")}
          >
            <SelectTrigger className={cn("!h-11 w-full", fieldSurface)}>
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
          <Select value={type} onValueChange={(val) => setType(val ?? "")}>
            <SelectTrigger className={cn("!h-11 w-full", fieldSurface)}>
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
          Number of Questions (Max {remainingSlotsInRound} for {activeRoundName})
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
          className={cn("!h-11", fieldSurface)}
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
            ? `${activeRoundName} Full (10/10)`
            : `Add to ${activeRoundName}`}
      </Button>
    </div>
  );
}