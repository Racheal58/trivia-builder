// db/schema.ts
import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import type { TriviaRound } from "@/lib/exportDeck";

export const triviaBankQuestions = pgTable("trivia_bank_questions", {
  id: uuid("id").defaultRandom().primaryKey(),
  questionId: text("question_id").unique(),
  category: text("category").notNull().default("General"),
  region: text("region"),
  difficulty: text("difficulty"),
  roundNo: integer("round_no"),
  positionNo: integer("position_no"),
  mcq: text("mcq"),
  optionA: text("option_a"),
  optionB: text("option_b"),
  optionC: text("option_c"),
  optionD: text("option_d"),
  correctOption: text("correct_option"),
  answer: text("answer"),
  tfStatement: text("tf_statement"),
  tfAnswer: boolean("tf_answer"),
  freeText: text("free_text"),
  acceptedAnswers: jsonb("accepted_answers").$type<string[]>().notNull().default([]),
  hostContext: text("host_context"),
  sourceUrl: text("source_url"),
  source: text("source").notNull().default("bank_seed"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const triviaDecks = pgTable("trivia_decks", {
  id: uuid("id").defaultRandom().primaryKey(),
  // Nullable until auth is wired; index/filter by this once logged-in users are enforced
  userId: text("user_id"),
  title: text("title").notNull().default("Trivia Deck"),
  activeRoundId: text("active_round_id").notNull().default("round-1"),
  rounds: jsonb("rounds").$type<TriviaRound[]>().notNull().default([]),
  status: text("status").notNull().default("draft"), // "draft" | "published"
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});