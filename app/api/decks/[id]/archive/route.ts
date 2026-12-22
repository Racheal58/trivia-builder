import { getPool } from "@/lib/server/db";
import { json, jsonError, requireProfile } from "@/lib/server/api";
import { archiveDeck } from "@/lib/server/decks";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const guard = await requireProfile(request, { write: true });
  if (!guard.ok) return guard.response;
  const { id } = await ctx.params;
  const archived = await archiveDeck(getPool(), guard.user.id, id);
  return archived
    ? json({ archived: true })
    : jsonError(404, "NOT_FOUND", "This deck isn't in your saved decks.");
}
