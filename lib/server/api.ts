import { isAuthConfigured } from "./auth";
import { getSessionUser, type SessionUser } from "./session";

const NO_STORE = { "Cache-Control": "private, no-store" };

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: NO_STORE });
}

export function jsonError(status: number, code: string, message: string, extra?: object) {
  return json({ error: message, code, ...extra }, status);
}

/** Rejects cross-origin state-changing requests (defence in depth on top of SameSite cookies). */
export function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const allowed = new Set([new URL(request.url).origin]);
  if (process.env.BETTER_AUTH_URL) allowed.add(new URL(process.env.BETTER_AUTH_URL).origin);
  return allowed.has(origin);
}

type Guard =
  | { ok: true; user: SessionUser & { username: string } }
  | { ok: false; response: Response };

/**
 * Validates the session on the server for every private read/write.
 * Ownership always comes from the session, never from the request body.
 */
export async function requireProfile(request: Request, { write = false } = {}): Promise<Guard> {
  if (!isAuthConfigured()) {
    return {
      ok: false,
      response: jsonError(503, "AUTH_NOT_CONFIGURED", "Accounts are not available right now, so this deck was not saved."),
    };
  }
  if (write && !isSameOrigin(request)) {
    return { ok: false, response: jsonError(403, "BAD_ORIGIN", "Request blocked.") };
  }
  let user: SessionUser | null;
  try {
    user = await getSessionUser(request.headers);
  } catch (err) {
    console.error("Session validation failed:", err instanceof Error ? err.name : "unknown error");
    return {
      ok: false,
      response: jsonError(503, "SERVICE_UNAVAILABLE", "We couldn't reach your account just now. Your deck was not saved."),
    };
  }
  if (!user) {
    return { ok: false, response: jsonError(401, "UNAUTHENTICATED", "Sign up or log in to save decks.") };
  }
  if (!user.username) {
    return { ok: false, response: jsonError(403, "PROFILE_INCOMPLETE", "Choose a username to finish setting up your profile.") };
  }
  return { ok: true, user: user as SessionUser & { username: string } };
}

export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) throw new BadRequest("Expected JSON.");
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > maxBytes) {
    throw new BadRequest(
      "This deck is too large to save. It's still here, and you can keep editing, download or play it.",
      413,
      "DECK_TOO_LARGE",
    );
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new BadRequest("Invalid JSON.");
  }
}

export class BadRequest extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = "INVALID_DECK",
  ) {
    super(message);
  }
}
