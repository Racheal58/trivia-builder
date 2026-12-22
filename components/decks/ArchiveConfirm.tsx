"use client";

import type { DeckSummary } from "@/lib/server/decks";
import { describeDeck } from "./deck-format";
import { primaryButton, secondaryButton } from "@/components/site/styles";

export default function ArchiveConfirm({
  deck,
  pending,
  confirmLabel = "Archive deck",
  onConfirm,
  onCancel,
}: {
  deck: DeckSummary;
  pending: boolean;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-labelledby={`archive-${deck.id}-title`}
      aria-describedby={`archive-${deck.id}-desc`}
      className="rounded-xl border border-purple-700/30 bg-[#f3ebff] p-4 text-[#14111F] dark:border-purple-300/30 dark:bg-white/5 dark:text-slate-100"
    >
      <p id={`archive-${deck.id}-title`} className="font-semibold">
        Archive &ldquo;{deck.title}&rdquo;?
      </p>
      <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{describeDeck(deck)}</p>
      <p id={`archive-${deck.id}-desc`} className="mt-2 text-sm">
        It will disappear from My Decks and can&apos;t be restored in this version.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onConfirm} disabled={pending} className={primaryButton} autoFocus>
          {pending ? "Archiving…" : confirmLabel}
        </button>
        <button type="button" onClick={onCancel} disabled={pending} className={secondaryButton}>
          Cancel
        </button>
      </div>
    </div>
  );
}
