import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import {
  questionSchema,
  type AnswerOption,
  type TriviaQuestion,
} from "@/lib/trivia/schemas"; // adjust path if needed

interface AiGeneratedRawQuestion {
  prompt: string;
  type: "multiple_choice" | "true_false";
  options: string[];
  correctAnswer: string;
  explanation?: string;
}

function isTransient503(err: unknown): boolean {
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? (err as { status?: unknown }).status
      : undefined;
  const message = err instanceof Error ? err.message : String(err);

  return (
    status === 503 ||
    message.includes("503") ||
    message.includes("UNAVAILABLE") ||
    message.toLowerCase().includes("high demand") ||
    message.toLowerCase().includes("overloaded")
  );
}

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured in .env.local." },
        { status: 500 },
      );
    }

    const body = await req.json();
    const {
      topic,
      difficulty = "medium",
      amount = 5,
      type = "multiple_choice",
      sourceText,
      startOrder = 0,
    } = body as {
      topic?: string;
      difficulty?: "easy" | "medium" | "hard";
      amount?: number;
      type?: "multiple_choice" | "true_false" | "mixed";
      sourceText?: string;
      startOrder?: number;
    };

    if (!topic && !sourceText) {
      return NextResponse.json(
        { error: "Please provide a topic or extracted file text." },
        { status: 400 },
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const safeAmount = Math.min(Math.max(Number(amount) || 5, 1), 30);

    const promptInstruction = sourceText
      ? `Extract up to ${safeAmount} trivia questions from the following document/slide text.
If explicit answers aren't stated in the text, use accurate general knowledge grounded in the text.
Difficulty preference: ${difficulty}.
Question type preference: ${type}.

Document text:
${sourceText.slice(0, 16000)}`
      : `Create ${safeAmount} engaging, accurate trivia questions about "${topic}".
Difficulty: ${difficulty}.
Question type: ${type}.
For multiple_choice questions, always provide 4 distinct options and set correctAnswer to one of those exact option strings.
For true_false questions, provide ["True", "False"] as options and set correctAnswer to "True" or "False".`;

    const modelsToTry = ["gemini-2.5-flash", "gemini-3.5-flash-lite"];
    let lastError: unknown;
    let response;

    for (const model of modelsToTry) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          response = await ai.models.generateContent({
            model,
            contents: promptInstruction,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    prompt: { type: "STRING" },
                    type: {
                      type: "STRING",
                      enum: ["multiple_choice", "true_false"],
                    },
                    options: {
                      type: "ARRAY",
                      items: { type: "STRING" },
                    },
                    correctAnswer: { type: "STRING" },
                    explanation: { type: "STRING" },
                  },
                  required: ["prompt", "type", "options", "correctAnswer"],
                },
              },
            },
          });
          break;
        } catch (err) {
          lastError = err;
          if (!isTransient503(err)) {
            throw err;
          }
          await new Promise((resolve) =>
            setTimeout(resolve, (attempt + 1) * 1000),
          );
        }
      }
      if (response) break;
    }

    if (!response) {
      throw lastError ?? new Error("All Gemini models returned no response.");
    }

    const rawJson = response.text;
    if (!rawJson) {
      return NextResponse.json(
        { error: "AI returned an empty response." },
        { status: 502 },
      );
    }

    const parsedItems = JSON.parse(rawJson) as AiGeneratedRawQuestion[];
    const normalizedQuestions: TriviaQuestion[] = [];

    for (let i = 0; i < parsedItems.length; i++) {
      const item = parsedItems[i];
      const optionTexts =
        item.type === "true_false"
          ? ["True", "False"]
          : item.options
              .map((o) => o.trim())
              .filter(Boolean)
              .slice(0, 4);

      if (optionTexts.length < 2) continue;

      const options: AnswerOption[] = optionTexts.map((text) => ({
        id: crypto.randomUUID(),
        text,
      }));

      const matchedCorrect =
        options.find(
          (opt) =>
            opt.text.toLowerCase() === item.correctAnswer.trim().toLowerCase(),
        ) ?? options[0];

      const candidate = {
        id: crypto.randomUUID(),
        prompt: item.prompt.trim(),
        type: item.type,
        options,
        correctOptionId: matchedCorrect ? matchedCorrect.id : null,
        acceptedAnswers: [],
        explanation: item.explanation?.trim() || undefined,
        source: "ai" as const,
        points: 10,
        order: startOrder + normalizedQuestions.length,
      };

      const validated = questionSchema.safeParse(candidate);
      if (validated.success) {
        normalizedQuestions.push(validated.data);
      }
    }

    return NextResponse.json({ questions: normalizedQuestions });
  } catch (err) {
    console.error("AI trivia generation error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate trivia questions with AI.",
      },
      { status: 500 },
    );
  }
}