"use client";

export type AuthMode = "signup" | "login";

type Handler = (mode: AuthMode) => void;
let handler: Handler | null = null;

/**
 * Lets header auth links hand off to the mounted builder so it can capture the
 * working deck before navigating to sign-up/login.
 */
export function registerBuilderAuthHandler(fn: Handler) {
  handler = fn;
  return () => {
    if (handler === fn) handler = null;
  };
}

export function getBuilderAuthHandler() {
  return handler;
}
