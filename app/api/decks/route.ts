import { z } from "zod";
import { getPool } from "@/lib/server/db";
import {
  BadRequest,
  json,
  jsonError,
  readJson,
  requireProfile,
} from "@/lib/server/api";
import {
  DeckArchivedError,
  DeckLimitError,
  DeckNotFoundError,
  createDeck,
  listActiveDecks,
} from "@/lib/server/decks";
import {
  MAX_ACTIVE_DECKS,
  MAX_SNAPSHOT_BYTES,
  deckSnapshotSchema,
} from "@/lib/decks/snapshot";

const createSchema = z.object({
  snapshot: deckSnapshotSchema,
  clientKey: z.uuid(),
  archiveDeckId: z.uuid().nullish(),
});

export async function GET(request: Request) {
  const guard = await requireProfile(request);
  if (!guard.ok) return guard.response;
  const decks = await listActiveDecks(getPool(), guard.user.id);
  return json({ decks, limit: MAX_ACTIVE_DECKS, username: guard.user.username });
}

export async function POST(request: Request) {
  const guard = await requireProfile(request, { write: true });
  if (!guard.ok) return guard.response;

  let input: z.infer<typeof createSchema>;
  try {
    const parsed = createSchema.safeParse(await readJson(request, MAX_SNAPSHOT_BYTES));
    if (!parsed.success) {
      return jsonError(400, "INVALID_DECK", parsed.error.issues[0]?.message ?? "Invalid deck.");
    }
    input = parsed.data;
  } catch (err) {
    if (err instanceof BadRequest) return jsonError(err.status, err.code, err.message);
    throw err;
  }

  try {
    const result = await createDeck(getPool(), guard.user.id, input);
    return json(result, result.created ? 201 : 200);
  } catch (err) {
    if (err instanceof DeckLimitError) {
      return jsonError(409, "DECK_LIMIT", err.message, { decks: err.activeDecks, limit: MAX_ACTIVE_DECKS });
    }
    if (err instanceof DeckNotFoundError) return jsonError(404, "NOT_FOUND", err.message);
    if (err instanceof DeckArchivedError) return jsonError(410, "DECK_ARCHIVED", err.message);
    throw err;
  }
}
