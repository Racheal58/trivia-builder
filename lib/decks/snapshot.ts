import { z } from "zod";

export const MAX_QUESTIONS_PER_ROUND = 10;
export const MAX_ACTIVE_DECKS = 3;
export const DEFAULT_DECK_TITLE = "Trivia Deck";
/**
 * Request-size guard for saves (abuse protection, not a product limit).
 * Measured builder rounds are ~6 KB (OpenTDB) to ~21 KB (long AI/PDF text),
 * so 4 MB fits roughly 190–650 rounds. It stays under common serverless
 * request-body limits (e.g. Vercel's 4.5 MB). Oversized saves are refused
 * with a clear message and the deck stays in the editor; nothing is truncated.
 */
export const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024;

/**
 * Saved decks store what the real builder holds (TriviaRound from
 * lib/exportDeck.ts plus editor selections), not the completed-game sample
 * schema in lib/trivia/schemas.ts. Partially built rounds are valid, and loose
 * objects keep any extra question metadata instead of silently stripping it.
 * Only structure is validated; there are no extra length or count limits
 * beyond the builder's own ten-questions-per-round rule.
 */
export const draftOptionSchema = z.looseObject({
  id: z.string().min(1),
  text: z.string(),
});

export const draftQuestionSchema = z.looseObject({
  id: z.string().min(1),
  prompt: z.string(),
  type: z.enum(["multiple_choice", "true_false", "open_ended"]),
  options: z.array(draftOptionSchema),
  correctOptionId: z.string().nullable(),
  acceptedAnswers: z.array(z.string()).default([]),
  explanation: z.string().optional(),
  source: z.string().min(1),
  sourceQuestionId: z.string().optional(),
  points: z.number().int().min(0).default(10),
  order: z.number().int().min(0),
});

export const draftRoundSchema = z.looseObject({
  id: z.string().min(1),
  name: z.string(),
  categories: z.array(z.string()),
  questions: z.array(draftQuestionSchema).max(MAX_QUESTIONS_PER_ROUND),
});

export const editorStateSchema = z.object({
  sourceTab: z.enum(["opentdb", "manual", "upload", "ai"]).default("opentdb"),
  selectedCategories: z.array(z.string()).default([]),
  difficulty: z.string().default(""),
  amount: z.union([z.number().finite(), z.literal("")]).default(""),
  type: z.string().default(""),
  searchQuery: z.string().default(""),
});

export const deckSnapshotSchema = z
  .object({
    version: z.literal(1),
    title: z.string().trim().min(1).catch(DEFAULT_DECK_TITLE),
    rounds: z.array(draftRoundSchema).min(1),
    activeRoundId: z.string().min(1),
    editor: editorStateSchema.default(() => editorStateSchema.parse({})),
  })
  .superRefine((deck, ctx) => {
    const ids = new Set<string>();
    for (const round of deck.rounds) {
      if (ids.has(round.id)) {
        ctx.addIssue({ code: "custom", path: ["rounds"], message: "Duplicate round ID." });
      }
      ids.add(round.id);
    }
    if (!ids.has(deck.activeRoundId)) {
      ctx.addIssue({
        code: "custom",
        path: ["activeRoundId"],
        message: "Active round must be one of the deck's rounds.",
      });
    }
  });

export type DraftQuestion = z.infer<typeof draftQuestionSchema>;
export type DraftRound = z.infer<typeof draftRoundSchema>;
export type EditorState = z.infer<typeof editorStateSchema>;
export type DeckSnapshot = z.infer<typeof deckSnapshotSchema>;

export function countQuestions(snapshot: Pick<DeckSnapshot, "rounds">) {
  return snapshot.rounds.reduce((sum, r) => sum + r.questions.length, 0);
}

/** True when the builder holds anything worth keeping. */
export function isMeaningfulDeck(snapshot: Pick<DeckSnapshot, "rounds" | "title">) {
  return (
    countQuestions(snapshot) > 0 ||
    snapshot.rounds.length > 1 ||
    snapshot.title.trim() !== DEFAULT_DECK_TITLE
  );
}
