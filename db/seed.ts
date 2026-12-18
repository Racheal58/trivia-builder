import "dotenv/config";
import Papa from "papaparse";
import { db } from "./index";
import { triviaBankQuestions } from "./schema";

interface CsvRow {
  question_id: string;
  category: string;
  region: string;
  difficulty: string;
  round_no: string;
  position_no: string;
  mcq: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: string;
  answer: string;
  tf_statement: string;
  tf_answer: string;
  free_text: string;
  accepted_answers: string;
  host_context: string;
  source_url: string;
}

const DEFAULT_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1H8y0N7vMesOYCTeRPziqEWENev6tOSTv40rBDzxBrO4/edit?usp=sharing";

function parseAcceptedAnswers(raw: string): string[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((item) => String(item).trim()).filter(Boolean)
      : [String(parsed).trim()].filter(Boolean);
  } catch {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

function parseOptionalInt(raw: string): number | null {
  const n = Number(raw);
  return Number.isFinite(n) && raw?.trim() !== "" ? Math.trunc(n) : null;
}

function parseOptionalBool(raw: string): boolean | null {
  if (!raw?.trim()) return null;
  const v = raw.trim().toLowerCase();
  if (v === "true") return true;
  if (v === "false") return false;
  return null;
}

function normalizeGoogleSheetCsvUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const match = trimmed.match(
    /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/
  );
  if (!match) return trimmed;

  const sheetId = match[1];
  const gidMatch = trimmed.match(/[?&#]gid=(\d+)/);
  const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : "";
  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${gidParam}`;
}

async function fetchCsvFromUrl(url: string): Promise<string> {
  const exportUrl = normalizeGoogleSheetCsvUrl(url);
  const response = await fetch(exportUrl);
  if (!response.ok) {
    throw new Error(
      `Failed to download CSV (${response.status} ${response.statusText}) from ${exportUrl}`
    );
  }
  const text = await response.text();
  const trimmed = text.trim();
  if (trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html")) {
    throw new Error(
      "URL returned HTML instead of CSV. Ensure the Google Sheet is shared as 'Anyone with the link can view' and exports as CSV."
    );
  }
  return text;
}

async function seed() {
  const csvUrl = process.env.SEED_CSV_URL || DEFAULT_SHEET_URL;
  const csvContent = await fetchCsvFromUrl(csvUrl);

  const { data, errors } = Papa.parse<CsvRow>(csvContent, {
    header: true,
    skipEmptyLines: true,
  });

  if (errors.length > 0) {
    console.error("CSV parse errors:", errors);
    throw new Error("Failed to parse Trivia_Bank_v2.csv");
  }

  const rows = data.map((row) => ({
    questionId: row.question_id?.trim() || null,
    category: row.category?.trim() || "General",
    region: row.region?.trim() || null,
    difficulty: row.difficulty?.trim() || null,
    roundNo: parseOptionalInt(row.round_no),
    positionNo: parseOptionalInt(row.position_no),
    mcq: row.mcq?.trim() || null,
    optionA: row.option_a?.trim() || null,
    optionB: row.option_b?.trim() || null,
    optionC: row.option_c?.trim() || null,
    optionD: row.option_d?.trim() || null,
    correctOption: row.correct_option?.trim() || null,
    answer: row.answer?.trim() || null,
    tfStatement: row.tf_statement?.trim() || null,
    tfAnswer: parseOptionalBool(row.tf_answer),
    freeText: row.free_text?.trim() || null,
    acceptedAnswers: parseAcceptedAnswers(row.accepted_answers),
    hostContext: row.host_context?.trim() || null,
    sourceUrl: row.source_url?.trim() || null,
    source: "bank_seed",
  }));

  const batchSize = 100;
  let insertedCount = 0;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const inserted = await db
      .insert(triviaBankQuestions)
      .values(batch)
      .onConflictDoNothing({ target: triviaBankQuestions.questionId })
      .returning({ id: triviaBankQuestions.id });

    insertedCount += inserted.length;
  }

  console.log(
    `Seed finished. Processed ${rows.length} rows, inserted ${insertedCount} new rows.`
  );
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });