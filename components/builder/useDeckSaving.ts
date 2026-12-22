"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { DeckSummary } from "@/lib/server/decks";
import { isMeaningfulDeck, type DeckSnapshot } from "@/lib/decks/snapshot";
import {
  claimAuthTransfer,
  clearAuthTransfer,
  prepareAuthTransfer,
  readAuthTransfer,
  type BuilderDrafts,
} from "@/lib/decks/transfer";
import { registerBuilderAuthHandler } from "@/lib/decks/builder-bridge";

export interface BuilderUser {
  id: string;
  username: string | null;
}

type AuthTarget = "signup" | "login" | "complete";

const GENERIC_SAVE_ERROR =
  "We couldn't save your deck. It's still here — try Save Draft again.";

function replaceUrl(url: string) {
  window.history.replaceState(null, "", url);
}

/**
 * Manual saving, the guest → account hand-off and resuming saved decks.
 * There is no autosave: the only automatic save is the single save of a deck
 * transferred through sign-up/login, protected server-side by its transfer ID.
 */
export function useDeckSaving({
  user,
  initialTransferId,
  initialDeckId,
  buildSnapshot,
  applySnapshot,
  getDrafts,
}: {
  user: BuilderUser | null;
  initialTransferId: string | null;
  initialDeckId: string | null;
  buildSnapshot: () => DeckSnapshot;
  applySnapshot: (snapshot: DeckSnapshot, drafts?: BuilderDrafts) => void;
  getDrafts: () => BuilderDrafts;
}) {
  const router = useRouter();
  const [savedDeckId, setSavedDeckId] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [savedRevision, setSavedRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [limitDecks, setLimitDecks] = useState<DeckSummary[] | null>(null);
  const [authPrompt, setAuthPrompt] = useState(false);
  const [restoring, setRestoring] = useState(
    Boolean(initialTransferId || initialDeckId),
  );

  const savingRef = useRef(false);
  const clientKeyRef = useRef<string | null>(null);
  const pendingTransferRef = useRef<string | null>(null);
  const restoreStartedRef = useRef(false);

  const markDirty = useCallback(() => setRevision((r) => r + 1), []);

  function startAuth(target: AuthTarget) {
    const snapshot = buildSnapshot();
    let next = "/builder";
    if (savedDeckId || isMeaningfulDeck(snapshot)) {
      const prepared = prepareAuthTransfer({
        snapshot,
        deckId: savedDeckId,
        drafts: getDrafts(),
      });
      if (!prepared.ok) {
        setSaveError(prepared.error);
        return;
      }
      next = `/builder?transfer=${prepared.transferId}`;
    }
    const base = target === "complete" ? "/auth/continue" : `/${target}`;
    router.push(`${base}?next=${encodeURIComponent(next)}`);
  }

  const startAuthRef = useRef(startAuth);
  useEffect(() => {
    startAuthRef.current = startAuth;
  });
  useEffect(
    () => registerBuilderAuthHandler((mode) => startAuthRef.current(mode)),
    [],
  );

  async function save(
    opts: {
      archiveDeckId?: string;
      snapshot?: DeckSnapshot;
      rev?: number;
      deckId?: string | null;
    } = {},
  ) {
    if (!user) {
      setAuthPrompt(true);
      return;
    }
    if (!user.username) {
      startAuth("complete");
      return;
    }
    if (savingRef.current) return;

    const snapshot = opts.snapshot ?? buildSnapshot();
    const rev = opts.rev ?? revision;
    const deckId = opts.deckId !== undefined ? opts.deckId : savedDeckId;
    clientKeyRef.current ??= crypto.randomUUID();

    savingRef.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const res = await fetch(deckId ? `/api/decks/${deckId}` : "/api/decks", {
        method: deckId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(
          deckId
            ? { snapshot }
            : { snapshot, clientKey: clientKeyRef.current, archiveDeckId: opts.archiveDeckId },
        ),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.deck?.id) {
        setSavedDeckId(data.deck.id);
        setSavedRevision(rev);
        setLimitDecks(null);
        setAuthPrompt(false);
        if (pendingTransferRef.current) {
          clearAuthTransfer();
          pendingTransferRef.current = null;
        }
        replaceUrl(`/builder?deck=${data.deck.id}`);
        return;
      }

      if (res.status === 409 && data.code === "DECK_LIMIT") {
        setLimitDecks(data.decks ?? []);
      } else if (res.status === 401) {
        setSaveError("Your session has ended. Log in again to save this deck.");
        setAuthPrompt(true);
      } else if (res.status === 403 && data.code === "PROFILE_INCOMPLETE") {
        setSaveError("Choose a username to finish setting up your profile, then save again.");
      } else if ((res.status === 404 && deckId) || res.status === 410) {
        // The saved record was archived elsewhere; keep the work and save it as a new deck next time.
        setSavedDeckId(null);
        clientKeyRef.current = crypto.randomUUID();
        setSaveError(
          "This deck is no longer in My Decks. Use Save Draft to save it as a new deck.",
        );
      } else {
        setSaveError(data.error ?? GENERIC_SAVE_ERROR);
      }
    } catch {
      setSaveError(GENERIC_SAVE_ERROR);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  useEffect(() => {
    if (restoreStartedRef.current) return;
    restoreStartedRef.current = true;

    void (async () => {
      if (initialTransferId) {
        const transfer = user?.username
          ? claimAuthTransfer(initialTransferId, user.id)
          : readAuthTransfer(initialTransferId);
        if (!transfer) {
          setNotice(
            "We couldn't find the deck from before you signed in. It may have expired.",
          );
          replaceUrl("/builder");
          setRestoring(false);
          return;
        }
        applySnapshot(transfer.snapshot, transfer.drafts);
        clientKeyRef.current = transfer.transferId;
        setSavedDeckId(transfer.deckId);
        setRevision(1);
        setSavedRevision(0);
        setRestoring(false);

        if (user?.username) {
          pendingTransferRef.current = transfer.transferId;
          await saveRef.current({ snapshot: transfer.snapshot, rev: 1, deckId: transfer.deckId });
        } else if (!user) {
          // Back from a cancelled or failed sign-in: continue as a guest.
          clearAuthTransfer();
          replaceUrl("/builder");
        }
        return;
      }

      if (initialDeckId) {
        if (!user?.username) {
          setNotice("Log in to open your saved deck.");
          replaceUrl("/builder");
          setRestoring(false);
          return;
        }
        try {
          const res = await fetch(`/api/decks/${initialDeckId}`, { cache: "no-store" });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.deck) throw new Error(data.error);
          applySnapshot(data.deck.snapshot);
          setSavedDeckId(data.deck.id);
          setRevision(0);
          setSavedRevision(0);
        } catch (err) {
          setNotice(
            err instanceof Error && err.message
              ? err.message
              : "We couldn't open that deck. Please try again from My Decks.",
          );
          replaceUrl("/builder");
        }
        setRestoring(false);
      }
    })();
  }, [applySnapshot, initialDeckId, initialTransferId, user]);

  const isSaved = savedDeckId !== null && revision === savedRevision;
  const status: "saving" | "saved" | "unsaved" | null = saving
    ? "saving"
    : isSaved
      ? "saved"
      : savedDeckId || revision > 0
        ? "unsaved"
        : null;

  return {
    restoring,
    status,
    saving,
    saveError,
    notice,
    limitDecks,
    authPrompt,
    markDirty,
    save,
    startAuth,
    dismissAuthPrompt: () => setAuthPrompt(false),
    cancelLimit: () => setLimitDecks(null),
  };
}
