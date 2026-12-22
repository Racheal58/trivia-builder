"use client";

import type { DeckSummary } from "@/lib/server/decks";
import DeckLimitDialog from "@/components/decks/DeckLimitDialog";
import { secondaryButton, textLink } from "@/components/site/styles";

type AuthTarget = "signup" | "login";

const STATUS_LABEL = {
  saving: "Saving…",
  saved: "Saved",
  unsaved: "Unsaved changes",
} as const;

export default function BuilderSavePanel({
  isGuest,
  status,
  saving,
  saveError,
  notice,
  authPrompt,
  limitDecks,
  onStartAuth,
  onDismissAuthPrompt,
  onArchiveAndSave,
  onCancelLimit,
}: {
  isGuest: boolean;
  status: keyof typeof STATUS_LABEL | null;
  saving: boolean;
  saveError: string;
  notice: string;
  authPrompt: boolean;
  limitDecks: DeckSummary[] | null;
  onStartAuth: (target: AuthTarget) => void;
  onDismissAuthPrompt: () => void;
  onArchiveAndSave: (deckId: string) => void;
  onCancelLimit: () => void;
}) {
  const authLink = (target: AuthTarget, label: string) => (
    <button type="button" onClick={() => onStartAuth(target)} className={textLink}>
      {label}
    </button>
  );

  return (
    <div className="space-y-3">
      {status && (
        <p
          role="status"
          aria-live="polite"
          className="text-sm font-medium text-slate-700 dark:text-slate-300"
        >
          {STATUS_LABEL[status]}
        </p>
      )}

      {notice && (
        <p role="status" className="text-sm text-slate-700 dark:text-slate-300">
          {notice}
        </p>
      )}

      {saveError && (
        <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
          {saveError}
        </p>
      )}

      {limitDecks && (
        <DeckLimitDialog
          decks={limitDecks}
          pending={saving}
          onArchiveAndSave={onArchiveAndSave}
          onCancel={onCancelLimit}
        />
      )}

      {isGuest && authPrompt && (
        <div
          role="dialog"
          aria-labelledby="guest-save-title"
          className="rounded-xl border border-purple-700/30 bg-white p-4 text-sm text-[#14111F] dark:border-purple-300/30 dark:bg-[#1a1724] dark:text-slate-100"
        >
          <p id="guest-save-title" className="font-semibold">
            Save this deck to a free Trivs profile
          </p>
          <p className="mt-1 text-slate-700 dark:text-slate-300">
            Your deck comes with you, and we&apos;ll save it as soon as you&apos;re in.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => onStartAuth("signup")} className={secondaryButton}>
              Sign up
            </button>
            <button type="button" onClick={() => onStartAuth("login")} className={secondaryButton}>
              Log in
            </button>
            <button type="button" onClick={onDismissAuthPrompt} className={secondaryButton}>
              Not now
            </button>
          </div>
        </div>
      )}

      {isGuest && (
        <p className="rounded-xl bg-[#e6d7ff] px-4 py-3 text-sm leading-relaxed text-[#14111F] dark:bg-[#2a2140] dark:text-slate-100">
          You&apos;re building as a guest. Leaving or refreshing this page will clear your
          deck. {authLink("signup", "Sign up")} or {authLink("login", "log in")} to save it.
        </p>
      )}
    </div>
  );
}
