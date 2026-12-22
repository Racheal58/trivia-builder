"use client";

import { useState } from "react";
import type { DeckSummary } from "@/lib/server/decks";
import ArchiveConfirm from "./ArchiveConfirm";
import { describeDeck } from "./deck-format";
import { secondaryButton } from "@/components/site/styles";

/** Shown when a save would exceed the active-deck limit. Never picks a deck automatically. */
export default function DeckLimitDialog({
  decks,
  pending,
  onArchiveAndSave,
  onCancel,
}: {
  decks: DeckSummary[];
  pending: boolean;
  onArchiveAndSave: (deckId: string) => void;
  onCancel: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const selected = decks.find((d) => d.id === selectedId) ?? null;

  return (
    <section
      role="dialog"
      aria-labelledby="deck-limit-title"
      className="rounded-xl border border-purple-700/30 bg-[#f3ebff] p-4 text-[#14111F] dark:border-purple-300/30 dark:bg-white/5 dark:text-slate-100"
    >
      <h3 id="deck-limit-title" className="font-semibold">
        You have three saved decks. Archive one to save this deck.
      </h3>
      <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
        This deck stays open here either way, and you can still download or play it.
      </p>

      {confirming && selected ? (
        <div className="mt-3">
          <ArchiveConfirm
            deck={selected}
            pending={pending}
            confirmLabel="Archive and save"
            onConfirm={() => onArchiveAndSave(selected.id)}
            onCancel={() => setConfirming(false)}
          />
        </div>
      ) : (
        <>
          <fieldset className="mt-3 space-y-2">
            <legend className="sr-only">Choose a deck to archive</legend>
            {decks.map((deck) => (
              <label
                key={deck.id}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#14111F]/15 bg-white p-3 text-sm focus-within:ring-2 focus-within:ring-purple-700 dark:border-white/15 dark:bg-[#1a1724] dark:focus-within:ring-purple-300"
              >
                <input
                  type="radio"
                  name="archive-deck"
                  value={deck.id}
                  checked={selectedId === deck.id}
                  onChange={() => setSelectedId(deck.id)}
                  className="mt-1 accent-purple-700"
                />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{deck.title}</span>
                  <span className="block text-xs text-slate-700 dark:text-slate-300">
                    {describeDeck(deck)}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!selected || pending}
              onClick={() => setConfirming(true)}
              className={secondaryButton}
            >
              Archive selected deck…
            </button>
            <button type="button" onClick={onCancel} disabled={pending} className={secondaryButton}>
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  );
}
