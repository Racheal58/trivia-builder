import { NextResponse } from "next/server";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { triviaDecks } from "@/db/schema";

const saveDeckSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  ownerKey: z.string().trim().min(1).max(120).optional().nullable(),
  title: z.string().trim().min(1).max(160).default("Trivia Deck"),
  activeRoundId: z.string().trim().min(1).default("round-1"),
  rounds: z.array(z.any()).default([]),
  status: z.enum(["draft", "published"]).optional().default("draft"),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ownerKey = searchParams.get("ownerKey")?.trim();

    // TODO: Scope by session.userId once authentication is enabled
    const whereClause = ownerKey
      ? or(eq(triviaDecks.userId, ownerKey), isNull(triviaDecks.userId))
      : undefined;

    const drafts = await db
      .select({
        id: triviaDecks.id,
        title: triviaDecks.title,
        activeRoundId: triviaDecks.activeRoundId,
        rounds: triviaDecks.rounds,
        status: triviaDecks.status,
        createdAt: triviaDecks.createdAt,
        updatedAt: triviaDecks.updatedAt,
      })
      .from(triviaDecks)
      .where(whereClause)
      .orderBy(desc(triviaDecks.updatedAt))
      .limit(25);

    return NextResponse.json({ drafts });
  } catch (err) {
    console.error("Failed to list decks:", err);
    return NextResponse.json(
      { error: "Failed to load saved drafts." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = saveDeckSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid deck payload.", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { id, ownerKey, title, activeRoundId, rounds, status } = parsed.data;
    const now = new Date();

    // Strict update path: never fall through to insert when an id is supplied
    if (id) {
      const updateWhere = ownerKey
        ? and(
            eq(triviaDecks.id, id),
            or(eq(triviaDecks.userId, ownerKey), isNull(triviaDecks.userId)),
          )
        : eq(triviaDecks.id, id);

      const [updated] = await db
        .update(triviaDecks)
        .set({
          title,
          activeRoundId,
          rounds,
          status,
          ...(ownerKey ? { userId: ownerKey } : {}),
          updatedAt: now,
        })
        .where(updateWhere)
        .returning();

      if (!updated) {
        return NextResponse.json(
          { error: "Draft not found." },
          { status: 404 },
        );
      }

      return NextResponse.json({ deck: updated });
    }

    // TODO: Attach userId from authenticated session once auth is enabled
    const [created] = await db
      .insert(triviaDecks)
      .values({
        userId: ownerKey ?? null,
        title,
        activeRoundId,
        rounds,
        status,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json({ deck: created }, { status: 201 });
  } catch (err) {
    console.error("Failed to save deck draft:", err);
    return NextResponse.json(
      { error: "Could not save draft." },
      { status: 500 },
    );
  }
}