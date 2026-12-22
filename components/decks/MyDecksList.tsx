"use client";

import Link from "next/link";
import { useState } from "react";
import type { DeckSummary } from "@/lib/server/decks";
import ArchiveConfirm from "./ArchiveConfirm";
import { describeDeck } from "./deck-format";
import { card, primaryButton, secondaryButton } from "@/components/site/styles";

export default function MyDecksList({
  username,
  initialDecks,
  limit,
}: {
  username: string;
  initialDecks: DeckSummary[] | null;
  limit: number;
}) {
  const [decks, setDecks] = useState(initialDecks);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function archive(id: string) {
    setPending(true);
    setError("");
    try {
      const res = await fetch(`/api/decks/${id}/archive`, { method: "POST", cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 404) throw new Error(data.error);
      setDecks((prev) => prev?.filter((d) => d.id !== id) ?? null);
      setConfirmingId(null);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "We couldn't archive that deck. Nothing was changed.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-purple-800 dark:text-purple-300">@{username}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#14111F] dark:text-white">
            My Decks
          </h1>
          {decks && (
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
              {decks.length} of {limit} decks
            </p>
          )}
        </div>
        <Link href="/builder" className={primaryButton}>
          Create a Trivia Deck
        </Link>
      </div>

      {error && (
        <p role="alert" className="mt-6 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      {decks === null ? (
        <p role="alert" className={`${card} mt-8 p-6 text-sm`}>
          We couldn&apos;t load your decks right now. Please refresh to try again.
        </p>
      ) : decks.length === 0 ? (
        <div className={`${card} mt-8 p-8 text-center`}>
          <p className="font-semibold">No saved decks yet</p>
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
            Build a deck, then use Save Draft to keep it here. You can save up to {limit}.
          </p>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {decks.map((deck) => (
            <li key={deck.id} className={`${card} p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{deck.title}</h2>
                  <p suppressHydrationWarning className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                    {describeDeck(deck)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/builder?deck=${deck.id}`} className={primaryButton}>
                    Resume
                  </Link>
                  <button
                    type="button"
                    onClick={() => setConfirmingId(deck.id)}
                    disabled={pending}
                    className={secondaryButton}
                  >
                    Archive
                  </button>
                </div>
              </div>
              {confirmingId === deck.id && (
                <div className="mt-4">
                  <ArchiveConfirm
                    deck={deck}
                    pending={pending}
                    onConfirm={() => archive(deck.id)}
                    onCancel={() => setConfirmingId(null)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
