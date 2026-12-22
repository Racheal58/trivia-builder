export const USERNAME_MIN = 3;
export const USERNAME_MAX = 24;
const USERNAME_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9_.]*[a-zA-Z0-9])?$/;

export type UsernameResult =
  | { ok: true; username: string }
  | { ok: false; error: string };

/** Shared client/server username rules. The server is the source of truth. */
export function validateUsername(raw: unknown): UsernameResult {
  if (typeof raw !== "string") {
    return { ok: false, error: "Choose a username." };
  }
  const username = raw.trim();
  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) {
    return {
      ok: false,
      error: `Usernames must be ${USERNAME_MIN}–${USERNAME_MAX} characters.`,
    };
  }
  if (!USERNAME_PATTERN.test(username) || /[_.]{2}/.test(username)) {
    return {
      ok: false,
      error:
        "Use letters, numbers, underscores or dots. Start and end with a letter or number.",
    };
  }
  return { ok: true, username };
}

export const USERNAME_TAKEN_MESSAGE =
  "That username is already taken. Try another one.";
