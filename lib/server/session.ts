import { getAuth, isAuthConfigured } from "./auth";

export interface SessionUser {
  id: string;
  email: string;
  username: string | null;
}

/** Validates the session cookie against the database. Throws on DB errors. */
export async function getSessionUser(headers: Headers): Promise<SessionUser | null> {
  if (!isAuthConfigured()) return null;
  const session = await getAuth().api.getSession({ headers });
  if (!session) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    username: (session.user.username as string | null | undefined) ?? null,
  };
}

/** For page chrome: an unavailable database is treated as signed out. */
export async function getOptionalSessionUser(headers: Headers) {
  try {
    return await getSessionUser(headers);
  } catch (err) {
    console.error(
      "Session lookup failed:",
      err instanceof Error ? err.name : "unknown error",
    );
    return null;
  }
}
