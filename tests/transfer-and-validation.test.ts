import { describe, expect, it } from "vitest";
import {
  TRANSFER_KEY,
  TRANSFER_TTL_MS,
  claimAuthTransfer,
  clearAuthTransfer,
  prepareAuthTransfer,
  readAuthTransfer,
} from "@/lib/decks/transfer";
import { deckSnapshotSchema, isMeaningfulDeck } from "@/lib/decks/snapshot";
import { safeReturnPath } from "@/lib/safe-redirect";
import { validateUsername } from "@/lib/username";
import { makeSnapshot, twoRoundSnapshot } from "./helpers";

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

const drafts = {
  manual: {
    prompt: "Half-typed question about Aunty Bisi",
    type: "multiple_choice" as const,
    choices: ["Lagos", "", "", ""],
    correctIndex: 0,
    explanation: "",
  },
};

describe("auth transfer (tab-scoped deck hand-off)", () => {
  it("round-trips the exact deck, editor selections and typed drafts", () => {
    const storage = new MemoryStorage();
    const snapshot = twoRoundSnapshot();
    const prepared = prepareAuthTransfer({ snapshot, deckId: null, drafts }, storage, 1000);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;

    const raw = storage.getItem(TRANSFER_KEY)!;
    expect(raw).not.toContain("password");

    const restored = readAuthTransfer(prepared.transferId, storage, 2000);
    expect(restored?.snapshot).toEqual(snapshot);
    expect(restored?.snapshot.activeRoundId).toBe("round-2");
    expect(restored?.drafts).toEqual(drafts);
  });

  it("does not navigate when storage is unavailable or throws", () => {
    expect(prepareAuthTransfer({ snapshot: makeSnapshot(), deckId: null }, null).ok).toBe(false);
    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {},
    };
    expect(prepareAuthTransfer({ snapshot: makeSnapshot(), deckId: null }, broken).ok).toBe(false);
  });

  it("expires and discards stale copies", () => {
    const storage = new MemoryStorage();
    const prepared = prepareAuthTransfer({ snapshot: makeSnapshot(), deckId: null }, storage, 0);
    if (!prepared.ok) throw new Error("prepare failed");
    expect(readAuthTransfer(prepared.transferId, storage, TRANSFER_TTL_MS + 1)).toBeNull();
    expect(storage.getItem(TRANSFER_KEY)).toBeNull();
  });

  it("only matches its own transfer ID", () => {
    const storage = new MemoryStorage();
    prepareAuthTransfer({ snapshot: makeSnapshot(), deckId: null }, storage);
    expect(readAuthTransfer(crypto.randomUUID(), storage)).toBeNull();
  });

  it("binds to the first account and never attaches to a different later account", () => {
    const storage = new MemoryStorage();
    const prepared = prepareAuthTransfer({ snapshot: makeSnapshot(), deckId: null }, storage);
    if (!prepared.ok) throw new Error("prepare failed");
    expect(claimAuthTransfer(prepared.transferId, "user-a", storage)?.claimedBy).toBe("user-a");
    // Retry by the same account (e.g. refresh after a failed save) still works.
    expect(claimAuthTransfer(prepared.transferId, "user-a", storage)).not.toBeNull();
    // A different account in the same tab gets nothing, and the copy is gone.
    expect(claimAuthTransfer(prepared.transferId, "user-b", storage)).toBeNull();
    expect(storage.getItem(TRANSFER_KEY)).toBeNull();
  });

  it("is single-use once cleared after persistence", () => {
    const storage = new MemoryStorage();
    const prepared = prepareAuthTransfer({ snapshot: makeSnapshot(), deckId: null }, storage);
    if (!prepared.ok) throw new Error("prepare failed");
    clearAuthTransfer(storage);
    expect(readAuthTransfer(prepared.transferId, storage)).toBeNull();
  });
});

describe("safeReturnPath", () => {
  it.each([
    ["/builder?transfer=abc-123", "/builder?transfer=abc-123"],
    ["/builder?deck=1b4e28ba-2fa1-11d2-883f-0016d3cca427", "/builder?deck=1b4e28ba-2fa1-11d2-883f-0016d3cca427"],
    ["/my-decks", "/my-decks"],
    ["/builder?transfer=x&evil=1", "/builder?transfer=x"],
  ])("allows %s", (input, expected) => {
    expect(safeReturnPath(input)).toBe(expected);
  });

  it.each([
    "https://evil.example/builder",
    "//evil.example/builder",
    "/\\evil.example",
    "/api/decks",
    "javascript:alert(1)",
    "/builder\n",
    "",
    null,
  ])("rejects %s", (input) => {
    expect(safeReturnPath(input as string | null)).toBe("/my-decks");
  });
});

describe("deck snapshot schema", () => {
  it("accepts partially built rounds and keeps unknown question metadata", () => {
    const snapshot = makeSnapshot();
    const withExtra = {
      ...snapshot,
      rounds: [
        { ...snapshot.rounds[0], questions: [{ ...snapshot.rounds[0].questions[0], difficulty: "hard", category: "Music" }] },
        { id: "round-2", name: "Round 2", categories: [], questions: [] },
      ],
    };
    const parsed = deckSnapshotSchema.parse(withExtra);
    expect(parsed.rounds[0].questions[0]).toMatchObject({ difficulty: "hard", category: "Music" });
    expect(parsed.rounds[1].questions).toEqual([]);
  });

  it("enforces the ten-question round limit and a valid active round", () => {
    const snapshot = makeSnapshot();
    const q = snapshot.rounds[0].questions[0];
    const eleven = Array.from({ length: 11 }, (_, i) => ({ ...q, id: `q${i}`, order: i }));
    expect(
      deckSnapshotSchema.safeParse({ ...snapshot, rounds: [{ ...snapshot.rounds[0], questions: eleven }] }).success,
    ).toBe(false);
    expect(deckSnapshotSchema.safeParse({ ...snapshot, activeRoundId: "nope" }).success).toBe(false);
  });

  it("treats an untouched default builder as not meaningful", () => {
    const empty = makeSnapshot({ rounds: [{ id: "round-1", name: "Round 1", categories: [], questions: [] }] });
    expect(isMeaningfulDeck(empty)).toBe(false);
    expect(isMeaningfulDeck(makeSnapshot())).toBe(true);
  });
});

describe("validateUsername", () => {
  it("accepts reasonable names and rejects bad ones", () => {
    expect(validateUsername("  ada_lovelace ")).toEqual({ ok: true, username: "ada_lovelace" });
    for (const bad of ["ab", "has space", "_lead", "trail.", "a__b", "x".repeat(25), 42]) {
      expect(validateUsername(bad).ok).toBe(false);
    }
  });
});
