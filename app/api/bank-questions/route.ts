import { NextResponse } from "next/server";
import { and, ilike, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { triviaBankQuestions } from "@/db/schema";
import type { AnswerOption, TriviaQuestion } from "@/lib/trivia/schemas";

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    // Fast path for loading all distinct bank categories into the dropdown
    if (searchParams.get("meta") === "categories") {
      const catRows = await db
        .selectDistinct({ category: triviaBankQuestions.category })
        .from(triviaBankQuestions)
        .where(isNotNull(triviaBankQuestions.category));

      const categories = Array.from(
        new Set(
          catRows
            .map((r) => r.category?.trim())
            .filter((c): c is string => Boolean(c)),
        ),
      ).sort((a, b) => a.localeCompare(b));

      return NextResponse.json({ categories });
    }

    const category = searchParams.get("category")?.trim();
    const difficulty = searchParams.get("difficulty")?.trim();
    const region = searchParams.get("region")?.trim();
    const q = searchParams.get("q")?.trim();
    const limit = Math.min(
      Math.max(Number(searchParams.get("limit")) || 25, 1),
      100,
    );

    const conditions: SQL[] = [];

    if (category && category.toLowerCase() !== "all") {
      conditions.push(ilike(triviaBankQuestions.category, category));
    }
    if (difficulty && difficulty.toLowerCase() !== "all") {
      conditions.push(ilike(triviaBankQuestions.difficulty, difficulty));
    }
    if (region && region.toLowerCase() !== "all") {
      conditions.push(ilike(triviaBankQuestions.region, region));
    }
    if (q) {
      const pattern = `%${q}%`;
      const searchCond = or(
        ilike(triviaBankQuestions.mcq, pattern),
        ilike(triviaBankQuestions.tfStatement, pattern),
        ilike(triviaBankQuestions.freeText, pattern),
        ilike(triviaBankQuestions.category, pattern),
      );
      if (searchCond) conditions.push(searchCond);
    }

    const rows = await db
      .select()
      .from(triviaBankQuestions)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(sql`random()`)
      .limit(limit);

    const questions: (TriviaQuestion & { category?: string })[] = rows.map(
      (row, idx) => {
        const baseId = row.questionId || row.id;
        const accepted = Array.isArray(row.acceptedAnswers)
          ? row.acceptedAnswers.filter(
              (a): a is string => typeof a === "string" && a.trim().length > 0,
            )
          : [];

        if (row.tfStatement) {
          const trueOpt: AnswerOption = { id: `${baseId}-true`, text: "True" };
          const falseOpt: AnswerOption = { id: `${baseId}-false`, text: "False" };
          const correctOptionId =
            row.tfAnswer === true
              ? trueOpt.id
              : row.tfAnswer === false
                ? falseOpt.id
                : trueOpt.id;

          return {
            id: baseId,
            prompt: row.tfStatement,
            type: "true_false",
            options: [trueOpt, falseOpt],
            correctOptionId,
            acceptedAnswers: accepted,
            explanation: row.hostContext ?? undefined,
            source: "opentdb",
            sourceQuestionId: row.questionId ?? undefined,
            points: 10,
            order: idx,
            category: row.category,
          };
        }

        if (!row.mcq && !row.optionA && !row.optionB && row.freeText) {
          return {
            id: baseId,
            prompt: row.freeText,
            type: "open_ended",
            options: [],
            correctOptionId: null,
            acceptedAnswers:
              accepted.length > 0
                ? accepted
                : row.answer
                  ? [row.answer]
                  : [],
            explanation: row.hostContext ?? undefined,
            source: "opentdb",
            sourceQuestionId: row.questionId ?? undefined,
            points: 10,
            order: idx,
            category: row.category,
          };
        }

        const rawOptions = [row.optionA, row.optionB, row.optionC, row.optionD];
        const options: AnswerOption[] = rawOptions
          .map((text, optIdx) =>
            text && text.trim()
              ? { id: `${baseId}-${OPTION_LETTERS[optIdx]}`, text: text.trim() }
              : null,
          )
          .filter((o): o is AnswerOption => o !== null);

        const letterIdx = row.correctOption
          ? OPTION_LETTERS.indexOf(
              row.correctOption
                .trim()
                .toUpperCase() as (typeof OPTION_LETTERS)[number],
            )
          : -1;

        const matchedByAnswer =
          letterIdx === -1 && row.answer
            ? options.find(
                (o) => o.text.toLowerCase() === row.answer!.trim().toLowerCase(),
              )
            : undefined;

        const correctOptionId =
          letterIdx >= 0 && rawOptions[letterIdx]
            ? `${baseId}-${OPTION_LETTERS[letterIdx]}`
            : (matchedByAnswer?.id ?? options[0]?.id ?? null);

        return {
          id: baseId,
          prompt: row.mcq || row.freeText || "",
          type: "multiple_choice",
          options,
          correctOptionId,
          acceptedAnswers: accepted,
          explanation: row.hostContext ?? undefined,
          source: "opentdb",
          sourceQuestionId: row.questionId ?? undefined,
          points: 10,
          order: idx,
          category: row.category,
        };
      },
    );

    return NextResponse.json({ questions });
  } catch (err) {
    console.error("Error fetching bank questions:", err);
    return NextResponse.json(
      { error: "Failed to load questions from the bank." },
      { status: 500 },
    );
  }
}