import { z } from "zod";
import { deckSnapshotSchema, draftQuestionSchema, type DeckSnapshot } from "./snapshot";

/**
 * The only durable copy of builder work: a tab-scoped (sessionStorage),
 * expiring, single-use hand-off that survives the sign-up/login journey
 * (including the Google redirect and username step). Deck contents never go
 * in URLs; only the random transfer ID does. Raw upload files and credentials
 * are never stored.
 */
export const TRANSFER_KEY = "trivs:auth-transfer";
export const TRANSFER_TTL_MS = 30 * 60 * 1000;

const draftsSchema = z
  .object({
    manual: z
      .object({
        prompt: z.string(),
        type: z.enum(["multiple_choice", "true_false"]),
        choices: z.array(z.string()),
        correctIndex: z.number().int().min(0),
        explanation: z.string(),
      })
      .optional(),
    ai: z
      .object({
        topic: z.string(),
        difficulty: z.enum(["easy", "medium", "hard"]),
        amount: z.number(),
        type: z.enum(["multiple_choice", "true_false", "mixed"]),
      })
      .optional(),
    // Parsed-but-not-yet-imported questions from an upload. The raw file and
    // its full extracted text are never stored.
    upload: z
      .object({
        fileName: z.string().nullable(),
        previewQuestions: z.array(draftQuestionSchema),
        parseErrors: z.array(z.string()),
      })
      .optional(),
  })
  .default({});

const transferSchema = z.object({
  transferId: z.uuid(),
  createdAt: z.number(),
  expiresAt: z.number(),
  snapshot: deckSnapshotSchema,
  deckId: z.uuid().nullable(),
  drafts: draftsSchema,
  claimedBy: z.string().optional(),
});

export type BuilderDrafts = z.infer<typeof draftsSchema>;
export type ManualDraft = NonNullable<BuilderDrafts["manual"]>;
export type AiDraft = NonNullable<BuilderDrafts["ai"]>;
export type UploadDraft = NonNullable<BuilderDrafts["upload"]>;
export type AuthTransfer = z.infer<typeof transferSchema>;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function prepareAuthTransfer(
  input: { snapshot: DeckSnapshot; deckId: string | null; drafts?: BuilderDrafts },
  storage: StorageLike | null = defaultStorage(),
  now = Date.now(),
): { ok: true; transferId: string } | { ok: false; error: string } {
  const failure = {
    ok: false as const,
    error:
      "We couldn't prepare your deck for sign-in, so you're still here. Your deck hasn't changed — download it or try again.",
  };
  if (!storage) return failure;
  const transfer: AuthTransfer = {
    transferId: crypto.randomUUID(),
    createdAt: now,
    expiresAt: now + TRANSFER_TTL_MS,
    snapshot: input.snapshot,
    deckId: input.deckId,
    drafts: input.drafts ?? {},
  };
  const parsed = transferSchema.safeParse(transfer);
  if (!parsed.success) return failure;
  try {
    const raw = JSON.stringify(parsed.data);
    storage.setItem(TRANSFER_KEY, raw);
    if (storage.getItem(TRANSFER_KEY) !== raw) return failure;
  } catch {
    return failure;
  }
  return { ok: true, transferId: transfer.transferId };
}

/** Returns the matching, unexpired transfer or null (expired/mismatched copies are discarded). */
export function readAuthTransfer(
  transferId: string,
  storage: StorageLike | null = defaultStorage(),
  now = Date.now(),
): AuthTransfer | null {
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(TRANSFER_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed: AuthTransfer;
  try {
    const result = transferSchema.safeParse(JSON.parse(raw));
    if (!result.success) throw new Error("invalid");
    parsed = result.data;
  } catch {
    clearAuthTransfer(storage);
    return null;
  }
  if (parsed.expiresAt <= now) {
    clearAuthTransfer(storage);
    return null;
  }
  return parsed.transferId === transferId ? parsed : null;
}

/**
 * Binds the transfer to the first account that picks it up. Any other account
 * (e.g. after logging out and in as someone else) gets nothing and the copy is
 * discarded.
 */
export function claimAuthTransfer(
  transferId: string,
  userId: string,
  storage: StorageLike | null = defaultStorage(),
  now = Date.now(),
): AuthTransfer | null {
  const transfer = readAuthTransfer(transferId, storage, now);
  if (!transfer || !storage) return null;
  if (transfer.claimedBy && transfer.claimedBy !== userId) {
    clearAuthTransfer(storage);
    return null;
  }
  const claimed = { ...transfer, claimedBy: userId };
  try {
    storage.setItem(TRANSFER_KEY, JSON.stringify(claimed));
  } catch {
    // Still usable in memory for this page.
  }
  return claimed;
}

export function clearAuthTransfer(storage: StorageLike | null = defaultStorage()) {
  try {
    storage?.removeItem(TRANSFER_KEY);
  } catch {
    // Nothing else to clean up.
  }
}
