import { afterAll, describe, expect, it } from "vitest";
import { getPool } from "@/lib/server/db";
import {
  DeckLimitError,
  DeckNotFoundError,
  archiveDeck,
  createDeck,
  getActiveDeck,
  listActiveDecks,
  updateDeck,
} from "@/lib/server/decks";
import { makeSnapshot, unique } from "./helpers";

const pool = getPool();

async function makeUser() {
  const id = unique("u_");
  await pool.query(
    `INSERT INTO "user" ("id", "name", "email", "emailVerified", "username") VALUES ($1, $1, $2, false, $1)`,
    [id, `${id}@example.test`],
  );
  return id;
}

const titled = (title: string) => makeSnapshot({ title });
const save = (owner: string, title: string, extra: { archiveDeckId?: string; clientKey?: string } = {}) =>
  createDeck(pool, owner, {
    snapshot: titled(title),
    clientKey: extra.clientKey ?? crypto.randomUUID(),
    archiveDeckId: extra.archiveDeckId,
  });

afterAll(async () => {
  await pool.end();
  globalThis.__trivsPgPool = undefined;
});

describe("saved deck repository", () => {
  it("creates once per clientKey, then updates the same record", async () => {
    const owner = await makeUser();
    const clientKey = crypto.randomUUID();
    const first = await save(owner, "Deck A", { clientKey });
    const retry = await save(owner, "Deck A (retry)", { clientKey });
    expect(first.created).toBe(true);
    expect(retry.created).toBe(false);
    expect(retry.deck.id).toBe(first.deck.id);
    expect(await listActiveDecks(pool, owner)).toHaveLength(1);

    const updated = await updateDeck(pool, owner, first.deck.id, titled("Deck A v2"));
    expect(updated?.title).toBe("Deck A v2");
    expect((await getActiveDeck(pool, owner, first.deck.id))?.snapshot.title).toBe("Deck A v2");
  });

  it("enforces three active decks, allows updates at the limit, and never auto-archives", async () => {
    const owner = await makeUser();
    const decks = [await save(owner, "One"), await save(owner, "Two"), await save(owner, "Three")];
    expect(await updateDeck(pool, owner, decks[1].deck.id, titled("Two (edited)"))).not.toBeNull();

    await expect(save(owner, "Four")).rejects.toBeInstanceOf(DeckLimitError);
    const active = await listActiveDecks(pool, owner);
    expect(active.map((d) => d.title).sort()).toEqual(["One", "Three", "Two (edited)"]);
  });

  it("archives and saves atomically; a failed archive leaves everything unchanged", async () => {
    const owner = await makeUser();
    const [a] = [await save(owner, "A"), await save(owner, "B"), await save(owner, "C")];

    await expect(save(owner, "D", { archiveDeckId: crypto.randomUUID() })).rejects.toBeInstanceOf(
      DeckNotFoundError,
    );
    expect(await listActiveDecks(pool, owner)).toHaveLength(3);

    const result = await save(owner, "D", { archiveDeckId: a.deck.id });
    expect(result.created).toBe(true);
    expect(result.archivedDeckId).toBe(a.deck.id);
    const titles = (await listActiveDecks(pool, owner)).map((d) => d.title).sort();
    expect(titles).toEqual(["B", "C", "D"]);

    const { rows } = await pool.query(`SELECT "status" FROM "trivs_deck" WHERE "id" = $1`, [a.deck.id]);
    expect(rows[0].status).toBe("archived");
    expect(await getActiveDeck(pool, owner, a.deck.id)).toBeNull();
    expect(await updateDeck(pool, owner, a.deck.id, titled("zombie"))).toBeNull();
  });

  it("serialises concurrent creates so an owner never exceeds three", async () => {
    const owner = await makeUser();
    const attempts = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) => save(owner, `Race ${i}`)),
    );
    const ok = attempts.filter((r) => r.status === "fulfilled");
    const limited = attempts.filter(
      (r) => r.status === "rejected" && r.reason instanceof DeckLimitError,
    );
    expect(ok).toHaveLength(3);
    expect(limited).toHaveLength(5);
    const { rows } = await pool.query(
      `SELECT count(*)::int AS n FROM "trivs_deck" WHERE "owner_id" = $1 AND "status" = 'active'`,
      [owner],
    );
    expect(rows[0].n).toBe(3);
  });

  it("dedupes concurrent repeats of the same clientKey (double-click / repeated callback)", async () => {
    const owner = await makeUser();
    const clientKey = crypto.randomUUID();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => save(owner, "Same deck", { clientKey })),
    );
    expect(new Set(results.map((r) => r.deck.id)).size).toBe(1);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(await listActiveDecks(pool, owner)).toHaveLength(1);
  });

  it("scopes every read and write to the owner", async () => {
    const alice = await makeUser();
    const mallory = await makeUser();
    const { deck } = await save(alice, "Alice's deck");

    expect(await getActiveDeck(pool, mallory, deck.id)).toBeNull();
    expect(await updateDeck(pool, mallory, deck.id, titled("pwned"))).toBeNull();
    expect(await archiveDeck(pool, mallory, deck.id)).toBe(false);
    await expect(save(mallory, "x", { archiveDeckId: deck.id })).rejects.toBeInstanceOf(DeckNotFoundError);
    expect(await listActiveDecks(pool, mallory)).toEqual([]);
    expect((await getActiveDeck(pool, alice, deck.id))?.title).toBe("Alice's deck");
    expect(await getActiveDeck(pool, alice, "not-a-uuid")).toBeNull();
  });
});
