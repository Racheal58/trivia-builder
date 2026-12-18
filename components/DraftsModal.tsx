"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FolderOpen, Trash2, X } from "lucide-react";
import type { TriviaRound } from "@/lib/exportDeck";
import { cn } from "@/lib/utils";

export interface SavedDeckDraft {
  id: string;
  title: string;
  activeRoundId: string;
  rounds: TriviaRound[];
  status: string;
  updatedAt: string;
}

interface DraftsModalProps {
  open: boolean;
  onClose: () => void;
  onResumeDraft: (draft: SavedDeckDraft) => void;
  ownerKey?: string | null;
  cardSurface?: string;
  subCardSurface?: string;
  outlineBtnSurface?: string;
}

function buildDraftsUrl(ownerKey?: string | null): string {
  return ownerKey
    ? `/api/decks?ownerKey=${encodeURIComponent(ownerKey)}`
    : "/api/decks";
}

export default function DraftsModal({
  open,
  onClose,
  onResumeDraft,
  ownerKey,
  cardSurface = "rounded-2xl border border-[#14111F]/12 bg-white text-[#14111F] shadow-2xl dark:border-white/10 dark:bg-[#110f17] dark:text-slate-100",
  subCardSurface = "rounded-xl border border-[#14111F]/12 bg-[#faf7ff] dark:border-white/10 dark:bg-[#181522]",
  outlineBtnSurface = "border-[#14111F]/15 bg-white text-[#14111F] hover:bg-[#f3ebff] hover:text-[#14111F] dark:border-white/15 dark:bg-[#1a1724] dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white",
}: DraftsModalProps) {
  const [drafts, setDrafts] = useState<SavedDeckDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadDrafts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(buildDraftsUrl(ownerKey));
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to load drafts.");
      }
      setDrafts(Array.isArray(data.drafts) ? data.drafts : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load drafts.");
    } finally {
      setLoading(false);
    }
  }, [ownerKey]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    fetch(buildDraftsUrl(ownerKey))
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Failed to load drafts.");
        }
        return Array.isArray(data.drafts)
          ? (data.drafts as SavedDeckDraft[])
          : [];
      })
      .then((nextDrafts) => {
        if (cancelled) return;
        setDrafts(nextDrafts);
        setError("");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Could not load drafts.",
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, ownerKey]);

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/decks/${id}`, { method: "DELETE" });
      if (!res.ok) return;
      setDrafts((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      console.error("Failed to delete draft:", err);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14111F]/50 p-4 backdrop-blur-[2px] dark:bg-black/70">
      <div className={cn("w-full max-w-lg p-5", cardSurface)}>
        <div className="mb-4 flex items-center justify-between border-b border-[#14111F]/10 pb-3 dark:border-white/10">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-purple-600 dark:text-purple-400" />
            <h3 className="text-base font-semibold text-[#14111F] dark:text-white">
              Saved Drafts
            </h3>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close drafts modal"
            className="text-slate-600 hover:bg-[#f3ebff] hover:text-[#14111F] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {loading && (
          <p className="py-8 text-center text-sm text-slate-600 dark:text-slate-400">
            Loading drafts...
          </p>
        )}

        {error && (
          <div className="space-y-2.5 py-4 text-center">
            <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadDrafts}
              className={outlineBtnSurface}
            >
              Retry
            </Button>
          </div>
        )}

        {!loading && !error && drafts.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-600 dark:text-slate-400">
            No saved drafts yet. Add questions and click Save Draft.
          </p>
        )}

        <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
          {drafts.map((draft) => {
            const questionCount = Array.isArray(draft.rounds)
              ? draft.rounds.reduce(
                  (sum, r) => sum + (r.questions?.length ?? 0),
                  0,
                )
              : 0;
            const roundCount = Array.isArray(draft.rounds)
              ? draft.rounds.length
              : 0;

            return (
              <div
                key={draft.id}
                className={cn(
                  "flex items-center justify-between gap-3 p-3.5",
                  subCardSurface,
                )}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#14111F] dark:text-white">
                    {draft.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {roundCount} {roundCount === 1 ? "round" : "rounds"} •{" "}
                    {questionCount}{" "}
                    {questionCount === 1 ? "question" : "questions"} • Updated{" "}
                    {new Date(draft.updatedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      onResumeDraft(draft);
                      onClose();
                    }}
                    className="bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-purple-600 dark:hover:bg-purple-700"
                  >
                    Resume
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(draft.id)}
                    aria-label={`Delete ${draft.title}`}
                    className="hover:bg-rose-500/10 dark:hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}