import { getPool } from "@/lib/server/db";
import { isAuthConfigured, isUsernameTaken } from "@/lib/server/auth";
import { getSessionUser } from "@/lib/server/session";
import { isSameOrigin, json, jsonError } from "@/lib/server/api";
import { USERNAME_TAKEN_MESSAGE, validateUsername } from "@/lib/username";

/** One-time username step for Google sign-ups. Not an account-settings endpoint. */
export async function POST(request: Request) {
  if (!isAuthConfigured()) {
    return jsonError(503, "AUTH_NOT_CONFIGURED", "Accounts are not available right now.");
  }
  if (!isSameOrigin(request)) return jsonError(403, "BAD_ORIGIN", "Request blocked.");

  const user = await getSessionUser(request.headers);
  if (!user) return jsonError(401, "UNAUTHENTICATED", "Your sign-in expired. Please log in again.");
  if (user.username) return jsonError(409, "USERNAME_SET", "Your username is already set.");

  const body = (await request.json().catch(() => ({}))) as { username?: unknown };
  const result = validateUsername(body.username);
  if (!result.ok) return jsonError(400, "INVALID_USERNAME", result.error);

  const pool = getPool();
  if (await isUsernameTaken(pool, result.username)) {
    return jsonError(409, "USERNAME_TAKEN", USERNAME_TAKEN_MESSAGE);
  }
  try {
    const { rowCount } = await pool.query(
      `UPDATE "user" SET "username" = $2, "name" = $2, "updatedAt" = now()
       WHERE "id" = $1 AND "username" IS NULL`,
      [user.id, result.username],
    );
    if (rowCount === 0) return jsonError(409, "USERNAME_SET", "Your username is already set.");
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      return jsonError(409, "USERNAME_TAKEN", USERNAME_TAKEN_MESSAGE);
    }
    throw err;
  }
  return json({ username: result.username });
}
