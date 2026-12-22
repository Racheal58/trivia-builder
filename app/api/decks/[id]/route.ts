import { z } from "zod";
import { getPool } from "@/lib/server/db";
import { BadRequest, json, jsonError, readJson, requireProfile } from "@/lib/server/api";
import { getActiveDeck, updateDeck } from "@/lib/server/decks";
import { MAX_SNAPSHOT_BYTES, deckSnapshotSchema } from "@/lib/decks/snapshot";

type Ctx = { params: Promise<{ id: string }> };

const NOT_FOUND = "This deck isn't in your saved decks.";

export async function GET(request: Request, ctx: Ctx) {
  const guard = await requireProfile(request);
  if (!guard.ok) return guard.response;
  const { id } = await ctx.params;
  const deck = await getActiveDeck(getPool(), guard.user.id, id);
  return deck ? json({ deck }) : jsonError(404, "NOT_FOUND", NOT_FOUND);
}

const updateSchema = z.object({ snapshot: deckSnapshotSchema });

export async function PUT(request: Request, ctx: Ctx) {
  const guard = await requireProfile(request, { write: true });
  if (!guard.ok) return guard.response;
  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await readJson(request, MAX_SNAPSHOT_BYTES);
  } catch (err) {
    if (err instanceof BadRequest) return jsonError(err.status, err.code, err.message);
    throw err;
  }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "INVALID_DECK", parsed.error.issues[0]?.message ?? "Invalid deck.");
  }

  const deck = await updateDeck(getPool(), guard.user.id, id, parsed.data.snapshot);
  return deck ? json({ deck }) : jsonError(404, "NOT_FOUND", NOT_FOUND);
}
