"use client";

import { createAuthClient } from "better-auth/client";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { clearAuthTransfer } from "@/lib/decks/transfer";

export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields({
      user: { username: { type: "string", required: false } },
    }),
  ],
});

/** Invalidates the server session, then drops all in-memory and tab-scoped deck data. */
export async function logOut() {
  try {
    await authClient.signOut();
  } finally {
    clearAuthTransfer();
    window.location.replace("/");
  }
}

const MESSAGES: Record<string, string> = {
  USERNAME_TAKEN: "That username is already taken. Try another one.",
  USER_ALREADY_EXISTS: "An account with this email already exists. Log in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "An account with this email already exists. Log in instead.",
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match. Please try again.",
  INVALID_EMAIL: "Enter a valid email address.",
  PASSWORD_TOO_SHORT: "Passwords must be at least 8 characters.",
  PASSWORD_TOO_LONG: "Passwords must be 128 characters or fewer.",
  TOO_MANY_REQUESTS: "Too many attempts. Wait a moment and try again.",
  AUTH_NOT_CONFIGURED: "Accounts are not available right now.",
};

export function authErrorMessage(
  error: { code?: string; message?: string; status?: number } | null | undefined,
  fallback = "Something went wrong. Please try again.",
) {
  if (!error) return fallback;
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code];
  if (error.status === 429) return MESSAGES.TOO_MANY_REQUESTS;
  if (error.code === "INVALID_USERNAME" && error.message) return error.message;
  return fallback;
}

/** Errors Better Auth appends to the Google error redirect. */
export function oauthErrorMessage(code: string | undefined) {
  if (!code) return "";
  if (code === "access_denied") return "Google sign-in was cancelled. Your deck is still safe here.";
  if (code === "account_not_linked") {
    return "This email already has a Trivs account that uses a password. Log in with your email and password instead.";
  }
  return "Google sign-in didn't complete. Please try again.";
}
