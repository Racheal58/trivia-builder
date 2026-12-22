import { afterAll, describe, expect, it } from "vitest";
import * as authRoute from "@/app/api/auth/[...all]/route";
import * as decksRoute from "@/app/api/decks/route";
import * as deckRoute from "@/app/api/decks/[id]/route";
import { getPool } from "@/lib/server/db";
import { MAX_SNAPSHOT_BYTES, type DeckSnapshot } from "@/lib/decks/snapshot";
import { prepareAuthTransfer, readAuthTransfer } from "@/lib/decks/transfer";
import { makeSnapshot, mergeCookies, request, unique } from "./helpers";

afterAll(async () => {
  await getPool().end();
  globalThis.__trivsPgPool = undefined;
  globalThis.__trivsAuth = undefined;
});

/** Builds a deck with long AI/PDF-style text in every field. */
function bigDeck(
  roundCount: number,
  promptLength: number,
  { optionCount = 4, explanationLength = 1000 } = {},
): DeckSnapshot {
  const base = makeSnapshot();
  const rounds = Array.from({ length: roundCount }, (_, r) => ({
    id: `round-${r}`,
    name: `Round ${r + 1} — ${"Long round name ".repeat(10)}`,
    categories: Array.from({ length: 8 }, (_, c) => `Category ${c}`),
    questions: Array.from({ length: 10 }, (_, i) => ({
      id: `q-${r}-${i}`,
      prompt: `${"P".repeat(promptLength)} ${r}/${i}?`,
      type: "multiple_choice" as const,
      options: Array.from({ length: optionCount }, (_, o) => ({ id: `o-${r}-${i}-${o}`, text: "Option ".repeat(40) })),
      correctOptionId: `o-${r}-${i}-1`,
      acceptedAnswers: [],
      explanation: "E".repeat(explanationLength),
      source: "upload",
      points: 25000,
      order: i,
    })),
  }));
  return { ...base, rounds, activeRoundId: `round-${roundCount - 1}` };
}

async function signUp() {
  const username = unique("Big_");
  const res = await authRoute.POST(
    request("/api/auth/sign-up/email", {
      method: "POST",
      body: { username, name: username, email: `${username.toLowerCase()}@example.test`, password: "correct-horse-1" },
    }),
  );
  return mergeCookies("", res);
}

describe("legitimate large decks", () => {
  it("saves more than 30 rounds with long text intact (no round cap, no truncation)", async () => {
    const cookie = await signUp();
    const snapshot = bigDeck(45, 5000);
    const body = { snapshot, clientKey: crypto.randomUUID() };
    const bytes = Buffer.byteLength(JSON.stringify(body));
    expect(bytes).toBeGreaterThan(3 * 1024 * 1024);

    const res = await decksRoute.POST(request("/api/decks", { method: "POST", cookie, body }));
    expect(res.status).toBe(201);
    const { deck } = await res.json();
    expect(deck).toMatchObject({ roundCount: 45, questionCount: 450 });

    const loaded = await (
      await deckRoute.GET(request(`/api/decks/${deck.id}`, { cookie }), { params: Promise.resolve({ id: deck.id }) })
    ).json();
    expect(loaded.deck.snapshot).toEqual(snapshot);
  });

  it("refuses an oversized save with a clear 413 and stores nothing", async () => {
    const cookie = await signUp();
    const snapshot = bigDeck(150, 5000, { optionCount: 12, explanationLength: 3000 });
    const body = { snapshot, clientKey: crypto.randomUUID() };
    expect(Buffer.byteLength(JSON.stringify(body))).toBeGreaterThan(MAX_SNAPSHOT_BYTES);

    const res = await decksRoute.POST(request("/api/decks", { method: "POST", cookie, body }));
    expect(res.status).toBe(413);
    const data = await res.json();
    expect(data.code).toBe("DECK_TOO_LARGE");
    expect(data.error).toMatch(/still here/);
    const list = await (await decksRoute.GET(request("/api/decks", { cookie }))).json();
    expect(list.decks).toEqual([]);
  });
});

describe("guest transfer keeps unfinished work", () => {
  it("round-trips partly typed questions, unimported upload previews and every selected setting", () => {
    const store = new Map<string, string>();
    const tab = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    const snapshot: DeckSnapshot = {
      ...makeSnapshot(),
      editor: {
        sourceTab: "upload",
        selectedCategories: ["9", "12", "17"],
        difficulty: "medium",
        amount: 7,
        type: "boolean",
        searchQuery: "afro",
      },
    };
    const drafts = {
      manual: {
        prompt: "What did Uncle Tunde cook at the 2019 reunion",
        type: "multiple_choice" as const,
        choices: ["Jollof", "Egusi", "", ""],
        correctIndex: 1,
        explanation: "He still talks about it",
      },
      ai: { topic: "Nollywood in the 2000s", difficulty: "hard" as const, amount: 8, type: "mixed" as const },
      upload: {
        fileName: "old-quiz-night.pdf",
        previewQuestions: makeSnapshot().rounds[0].questions,
        parseErrors: ["Block 4: Could not parse question"],
      },
    };
    const prepared = prepareAuthTransfer({ snapshot, deckId: null, drafts }, tab);
    if (!prepared.ok) throw new Error(prepared.error);

    const restored = readAuthTransfer(prepared.transferId, tab)!;
    expect(restored.snapshot.editor).toEqual(snapshot.editor);
    expect(restored.drafts).toEqual(drafts);
  });
});
