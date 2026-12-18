import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { triviaDecks } from "@/db/schema";

const uuidSchema = z.string().uuid();

const patchDeckSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  activeRoundId: z.string().trim().min(1).optional(),
  rounds: z.array(z.any()).optional(),
  status: z.enum(["draft", "published"]).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid deck ID." }, { status: 400 });
  }

  const [deck] = await db
    .select()
    .from(triviaDecks)
    .where(eq(triviaDecks.id, id));

  if (!deck) {
    return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  }

  return NextResponse.json({ deck });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid deck ID." }, { status: 400 });
  }

  const body = await request.json();
  const parsed = patchDeckSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update payload." },
      { status: 400 },
    );
  }

  const [updated] = await db
    .update(triviaDecks)
    .set({
      ...parsed.data,
      updatedAt: new Date(),
    })
    .where(eq(triviaDecks.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  }

  return NextResponse.json({ deck: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid deck ID." }, { status: 400 });
  }

  const [deleted] = await db
    .delete(triviaDecks)
    .where(eq(triviaDecks.id, id))
    .returning({ id: triviaDecks.id });

  if (!deleted) {
    return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  }

  return NextResponse.json({ deletedId: deleted.id });
}