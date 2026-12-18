import { questionSchema, type AnswerOption, type TriviaQuestion } from "./trivia/schemas";

// Shape of a single question coming back from OpenTDB
export interface OpenTdbRawQuestion {
  type: "multiple" | "boolean";
  difficulty: "easy" | "medium" | "hard";
  category: string;
  question: string;
  correct_answer: string;
  incorrect_answers: string[];
}

interface OpenTdbApiResponse {
  response_code: number;
  results: OpenTdbRawQuestion[];
}

function getOpenTdbApiUrl(): string {
  const apiUrl = process.env.OPENTDB_API_URL?.trim();
  if (!apiUrl) {
    throw new Error("OPENTDB_API_URL is not configured.");
  }
  return apiUrl;
}

// Decodes HTML entities like &quot; or &#039; into normal characters
function decodeHtml(text: string): string {
  if (typeof window === "undefined") {
    return text
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");
  }

  const textarea = document.createElement("textarea");
  textarea.innerHTML = text;
  return textarea.value;
}

// Shuffles an array so the right answer isn't always in the same spot
function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function mapOpenTdbQuestion(
  raw: OpenTdbRawQuestion,
  index: number
): TriviaQuestion {
  const mappedType = raw.type === "boolean" ? "true_false" : "multiple_choice";

  // Build answer options with unique IDs
  const allChoices: { option: AnswerOption; isCorrect: boolean }[] = [
    {
      option: {
        id: crypto.randomUUID(),
        text: decodeHtml(raw.correct_answer),
      },
      isCorrect: true,
    },
    ...raw.incorrect_answers.map((wrongText) => ({
      option: {
        id: crypto.randomUUID(),
        text: decodeHtml(wrongText),
      },
      isCorrect: false,
    })),
  ];

  const shuffled =
    mappedType === "true_false"
      ? allChoices.sort((a, b) => b.option.text.localeCompare(a.option.text)) // "True" then "False"
      : shuffleArray(allChoices);

  const options = shuffled.map((item) => item.option);
  const correctOption = shuffled.find((item) => item.isCorrect);

  const normalized: TriviaQuestion = {
    id: crypto.randomUUID(),
    prompt: decodeHtml(raw.question),
    type: mappedType,
    options,
    correctOptionId: correctOption ? correctOption.option.id : null,
    acceptedAnswers: [],
    source: "opentdb",
    points: 10,
    order: index,
  };

  // Validates that our converted object matches questionSchema
  return questionSchema.parse(normalized);
}

export async function fetchOpenTdbQuestions(params: {
  amount: number;
  category?: string;
  difficulty?: "easy" | "medium" | "hard";
  type?: "multiple" | "boolean";
}): Promise<TriviaQuestion[]> {
  const url = new URL(getOpenTdbApiUrl());
  url.searchParams.set("amount", String(params.amount));

  if (params.category) {
    url.searchParams.set("category", params.category);
  }
  if (params.difficulty) {
    url.searchParams.set("difficulty", params.difficulty);
  }
  if (params.type) {
    url.searchParams.set("type", params.type);
  }

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error("Failed to fetch questions from OpenTDB.");
  }

  const data: OpenTdbApiResponse = await response.json();

  if (data.response_code !== 0) {
    throw new Error("No questions found for those filters. Try fewer or broader options.");
  }

  return data.results.map((item, idx) => mapOpenTdbQuestion(item, idx));
}