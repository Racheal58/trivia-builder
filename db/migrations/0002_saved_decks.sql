-- Saved trivia decks. Additive only.

create table "trivs_deck" (
  "id" uuid primary key default gen_random_uuid(),
  "owner_id" text not null references "user" ("id") on delete cascade,
  "title" text not null,
  -- Versioned builder snapshot (rounds, questions, answers, editor selections).
  "snapshot" jsonb not null,
  "round_count" integer not null check ("round_count" >= 0),
  "question_count" integer not null check ("question_count" >= 0),
  -- Stable key sent by the builder for a deck's first save (or the guest
  -- transfer ID). Prevents duplicate records on retries and repeated callbacks.
  "client_key" uuid not null,
  "status" text not null default 'active' check ("status" in ('active', 'archived')),
  "archived_at" timestamptz,
  "created_at" timestamptz not null default now(),
  "updated_at" timestamptz not null default now()
);

create unique index "trivs_deck_owner_client_key" on "trivs_deck" ("owner_id", "client_key");
create index "trivs_deck_owner_active_idx" on "trivs_deck" ("owner_id", "updated_at" desc) where "status" = 'active';
