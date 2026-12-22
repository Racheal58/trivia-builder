import type { Pool } from "pg";
import { withTransaction, type Queryable } from "./db";
import {
  MAX_ACTIVE_DECKS,
  countQuestions,
  type DeckSnapshot,
} from "@/lib/decks/snapshot";

export interface DeckSummary {
  id: string;
  title: string;
  roundCount: number;
  questionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SavedDeck extends DeckSummary {
  snapshot: DeckSnapshot;
}

export class DeckLimitError extends Error {
  constructor(public activeDecks: DeckSummary[]) {
    super("You have three saved decks. Archive one to save this deck.");
    this.name = "DeckLimitError";
  }
}

export class DeckNotFoundError extends Error {
  constructor(message = "Deck not found.") {
    super(message);
    this.name = "DeckNotFoundError";
  }
}

export class DeckArchivedError extends Error {
  constructor() {
    super("This deck was archived and can no longer be updated.");
    this.name = "DeckArchivedError";
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);

const SUMMARY_COLUMNS = `"id", "title", "round_count", "question_count", "created_at", "updated_at"`;

interface DeckRow {
  id: string;
  title: string;
  round_count: number;
  question_count: number;
  created_at: Date;
  updated_at: Date;
  snapshot?: DeckSnapshot;
}

function toSummary(row: DeckRow): DeckSummary {
  return {
    id: row.id,
    title: row.title,
    roundCount: row.round_count,
    questionCount: row.question_count,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function listActiveDecks(
  db: Queryable,
  ownerId: string,
): Promise<DeckSummary[]> {
  const { rows } = await db.query<DeckRow>(
    `SELECT ${SUMMARY_COLUMNS} FROM "trivs_deck"
     WHERE "owner_id" = $1 AND "status" = 'active'
     ORDER BY "updated_at" DESC`,
    [ownerId],
  );
  return rows.map(toSummary);
}

export async function getActiveDeck(
  db: Queryable,
  ownerId: string,
  deckId: string,
): Promise<SavedDeck | null> {
  if (!isUuid(deckId)) return null;
  const { rows } = await db.query<DeckRow>(
    `SELECT ${SUMMARY_COLUMNS}, "snapshot" FROM "trivs_deck"
     WHERE "id" = $1 AND "owner_id" = $2 AND "status" = 'active'`,
    [deckId, ownerId],
  );
  const row = rows[0];
  return row ? { ...toSummary(row), snapshot: row.snapshot as DeckSnapshot } : null;
}

/**
 * Creates a saved deck, enforcing the active-deck limit per owner.
 * The owner's user row is locked so concurrent creates are serialised.
 * A repeated clientKey returns (and refreshes) the existing record instead of
 * creating a duplicate. When archiveDeckId is given, archiving and saving
 * happen in the same transaction.
 */
export async function createDeck(
  pool: Pool,
  ownerId: string,
  input: { snapshot: DeckSnapshot; clientKey: string; archiveDeckId?: string | null },
): Promise<{ deck: DeckSummary; created: boolean; archivedDeckId: string | null }> {
  const { snapshot, clientKey, archiveDeckId } = input;
  return withTransaction(pool, async (client) => {
    const owner = await client.query(
      `SELECT "id" FROM "user" WHERE "id" = $1 FOR UPDATE`,
      [ownerId],
    );
    if (owner.rowCount === 0) throw new DeckNotFoundError("Account not found.");

    const existing = await client.query<DeckRow & { status: string }>(
      `SELECT "id", "status" FROM "trivs_deck" WHERE "owner_id" = $1 AND "client_key" = $2`,
      [ownerId, clientKey],
    );
    if (existing.rows[0]) {
      if (existing.rows[0].status !== "active") throw new DeckArchivedError();
      const deck = await writeSnapshot(client, ownerId, existing.rows[0].id, snapshot);
      if (!deck) throw new DeckArchivedError();
      return { deck, created: false, archivedDeckId: null };
    }

    let archivedDeckId: string | null = null;
    if (archiveDeckId) {
      if (!isUuid(archiveDeckId)) throw new DeckNotFoundError("The deck to archive was not found.");
      const archived = await client.query(
        `UPDATE "trivs_deck" SET "status" = 'archived', "archived_at" = now()
         WHERE "id" = $1 AND "owner_id" = $2 AND "status" = 'active'`,
        [archiveDeckId, ownerId],
      );
      if (archived.rowCount === 0) {
        throw new DeckNotFoundError("The deck to archive was not found.");
      }
      archivedDeckId = archiveDeckId;
    }

    const active = await listActiveDecks(client, ownerId);
    if (active.length >= MAX_ACTIVE_DECKS) throw new DeckLimitError(active);

    const { rows } = await client.query<DeckRow>(
      `INSERT INTO "trivs_deck"
         ("owner_id", "title", "snapshot", "round_count", "question_count", "client_key")
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${SUMMARY_COLUMNS}`,
      [
        ownerId,
        snapshot.title,
        JSON.stringify(snapshot),
        snapshot.rounds.length,
        countQuestions(snapshot),
        clientKey,
      ],
    );
    return { deck: toSummary(rows[0]), created: true, archivedDeckId };
  });
}

async function writeSnapshot(
  db: Queryable,
  ownerId: string,
  deckId: string,
  snapshot: DeckSnapshot,
): Promise<DeckSummary | null> {
  const { rows } = await db.query<DeckRow>(
    `UPDATE "trivs_deck"
     SET "title" = $3, "snapshot" = $4, "round_count" = $5, "question_count" = $6, "updated_at" = now()
     WHERE "id" = $1 AND "owner_id" = $2 AND "status" = 'active'
     RETURNING ${SUMMARY_COLUMNS}`,
    [
      deckId,
      ownerId,
      snapshot.title,
      JSON.stringify(snapshot),
      snapshot.rounds.length,
      countQuestions(snapshot),
    ],
  );
  return rows[0] ? toSummary(rows[0]) : null;
}

export async function updateDeck(
  db: Queryable,
  ownerId: string,
  deckId: string,
  snapshot: DeckSnapshot,
): Promise<DeckSummary | null> {
  if (!isUuid(deckId)) return null;
  return writeSnapshot(db, ownerId, deckId, snapshot);
}

export async function archiveDeck(
  db: Queryable,
  ownerId: string,
  deckId: string,
): Promise<boolean> {
  if (!isUuid(deckId)) return false;
  const { rowCount } = await db.query(
    `UPDATE "trivs_deck" SET "status" = 'archived', "archived_at" = now()
     WHERE "id" = $1 AND "owner_id" = $2 AND "status" = 'active'`,
    [deckId, ownerId],
  );
  return (rowCount ?? 0) > 0;
}
