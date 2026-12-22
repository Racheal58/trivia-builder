import type { DeckSummary } from "@/lib/server/decks";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Distinguishes similarly named decks without a naming workflow. */
export function describeDeck(deck: Pick<DeckSummary, "roundCount" | "questionCount" | "updatedAt">) {
  const edited = new Date(deck.updatedAt).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return `${plural(deck.roundCount, "round")} · ${plural(deck.questionCount, "question")} · Last edited ${edited}`;
}
