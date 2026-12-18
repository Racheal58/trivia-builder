import Papa from "papaparse";
import JSZip from "jszip";
import {
  questionSchema,
  type AnswerOption,
  type TriviaQuestion,
} from "@/lib/trivia/schemas"; // adjust path if needed

interface CsvRow {
  question?: string;
  prompt?: string;
  type?: string;
  option1?: string;
  option2?: string;
  option3?: string;
  option4?: string;
  correct?: string;
  correct_answer?: string;
  explanation?: string;
}

export interface ParseFileResult {
  questions: TriviaQuestion[];
  errors: string[];
  rawExtractedText?: string;
}

function buildQuestionFromFields(params: {
  prompt: string;
  rawType?: string;
  rawChoices: string[];
  correctValue?: string;
  explanation?: string;
  order: number;
}): TriviaQuestion {
  const normalizedType =
    params.rawType?.toLowerCase().includes("true") ||
    params.rawType?.toLowerCase().includes("bool")
      ? "true_false"
      : "multiple_choice";

  const choiceTexts =
    normalizedType === "true_false"
      ? ["True", "False"]
      : params.rawChoices.map((c) => c.trim()).filter(Boolean);

  const options: AnswerOption[] = choiceTexts.map((text) => ({
    id: crypto.randomUUID(),
    text,
  }));

  const targetCorrect = (params.correctValue ?? "").trim().toLowerCase();

  // Support matching either option text ("India") or letter ("A", "1", etc.)
  let matchedOption = options.find(
    (opt) => opt.text.toLowerCase() === targetCorrect
  );

  if (!matchedOption && targetCorrect.length === 1) {
    const letterIndex = targetCorrect.charCodeAt(0) - 97; // 'a' -> 0
    if (letterIndex >= 0 && letterIndex < options.length) {
      matchedOption = options[letterIndex];
    }
  }

  if (!matchedOption && options.length > 0) {
    matchedOption = options[0];
  }

  return questionSchema.parse({
    id: crypto.randomUUID(),
    prompt: params.prompt.trim(),
    type: normalizedType,
    options,
    correctOptionId: matchedOption ? matchedOption.id : null,
    acceptedAnswers: [],
    explanation: params.explanation?.trim() || undefined,
    source: "manual", // or extend questionSourceSchema with "upload" in schemas.ts
    points: 10,
    order: params.order,
  });
}

export async function parseCsvTriviaFile(
  file: File,
  startOrder: number
): Promise<ParseFileResult> {
  const text = await file.text();
  const parsed = Papa.parse<CsvRow>(text, {
    header: true,
    skipEmptyLines: true,
  });

  const questions: TriviaQuestion[] = [];
  const errors: string[] = [];

  parsed.data.forEach((row, idx) => {
    const rowNum = idx + 2; // accounts for header row
    const prompt = (row.question ?? row.prompt ?? "").trim();
    const choices = [
      row.option1 ?? "",
      row.option2 ?? "",
      row.option3 ?? "",
      row.option4 ?? "",
    ];
    const correct = row.correct ?? row.correct_answer ?? "";

    try {
      const q = buildQuestionFromFields({
        prompt,
        rawType: row.type,
        rawChoices: choices,
        correctValue: correct,
        explanation: row.explanation,
        order: startOrder + questions.length,
      });
      questions.push(q);
    } catch (err) {
      errors.push(
        `Row ${rowNum}: ${err instanceof Error ? err.message : "Invalid question data"}`
      );
    }
  });

  return { questions, errors };
}

export async function extractPptxText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? "0", 10);
      const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? "0", 10);
      return numA - numB;
    });

  const slidesText: string[] = [];

  for (let i = 0; i < slideFiles.length; i++) {
    const xml = await zip.files[slideFiles[i]].async("string");
    // Extract text inside <a:t> tags
    const matches = [...xml.matchAll(/<a:t[^>]*>(.*?)<\/a:t>/g)];
    const slideLines = matches
      .map((m) => m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim())
      .filter(Boolean);

    if (slideLines.length > 0) {
      slidesText.push(`--- Slide ${i + 1} ---\n${slideLines.join("\n")}`);
    }
  }

  return slidesText.join("\n\n");
}

export async function extractPdfText(file: File): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");

  // Point pdfjs to a matching local worker file in the browser
  if (typeof window !== "undefined") {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/legacy/build/pdf.worker.mjs",
      import.meta.url
    ).toString();
  }

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

  const pages: string[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .filter(Boolean);
    pages.push(`--- Page ${pageNum} ---\n${strings.join(" ")}`);
  }

  return pages.join("\n\n");
}

// Basic text-block parser for structured Q/Options/Answer text from PDFs or slides
export function parseQuestionsFromExtractedText(
  rawText: string,
  startOrder: number
): ParseFileResult {
  const blocks = rawText
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const questions: TriviaQuestion[] = [];
  const errors: string[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i]
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    // Look for a line ending with '?' or starting with Q: / number.
    const questionLine = lines.find(
      (l) => l.endsWith("?") || /^(q\d*[:.)]|\d+[.)])\s+/i.test(l)
    );
    if (!questionLine) continue;

    const cleanPrompt = questionLine
      .replace(/^(q\d*[:.)]|\d+[.)])\s+/i, "")
      .trim();

    const answerLine = lines.find((l) => /^(answer|ans|correct)[:\s-]/i.test(l));
    const correctValue = answerLine
      ? answerLine.replace(/^(answer|ans|correct)[:\s-]*/i, "").trim()
      : undefined;

    const optionLines = lines
      .filter(
        (l) =>
          l !== questionLine &&
          l !== answerLine &&
          !/^---\s*(slide|page)\s*\d+\s*---$/i.test(l)
      )
      .map((l) => l.replace(/^([a-dA-D][.)]|[-*•])\s*/, "").trim())
      .filter(Boolean);

    if (optionLines.length >= 2) {
      try {
        const q = buildQuestionFromFields({
          prompt: cleanPrompt,
          rawChoices: optionLines.slice(0, 4),
          correctValue,
          order: startOrder + questions.length,
        });
        questions.push(q);
      } catch (err) {
        errors.push(
          `Block ${i + 1}: ${err instanceof Error ? err.message : "Could not parse question"}`
        );
      }
    }
  }

  return {
    questions,
    errors,
    rawExtractedText: rawText,
  };
}