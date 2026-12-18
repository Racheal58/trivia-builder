"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Upload,
  FileSpreadsheet,
  FileText,
  Presentation,
  CheckCircle2,
} from "lucide-react";
import type { TriviaQuestion } from "@/lib/trivia/schemas";
import {
  extractPdfText,
  extractPptxText,
  parseCsvTriviaFile,
  parseQuestionsFromExtractedText,
} from "@/lib/parsers/triviaFileParser";

interface FileUploadFormProps {
  defaultCategory?: string;
  defaultRoundName?: string;
  onBankUpdated?: () => void;
}

const SAMPLE_CSV = `question,type,option1,option2,option3,option4,correct,explanation
"Which planet is closest to the Sun?",multiple_choice,Mercury,Venus,Earth,Mars,Mercury,"Mercury orbits closest to the Sun."
"Bananas grow on trees.",true_false,True,False,,,False,"Bananas grow on large herbaceous plants, not woody trees."`;

export default function FileUploadForm({
  defaultCategory,
  defaultRoundName,
  onBankUpdated,
}: FileUploadFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewQuestions, setPreviewQuestions] = useState<TriviaQuestion[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [extractedText, setExtractedText] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [aiLoading, setAiLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [savingToBank, setSavingToBank] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setPreviewQuestions([]);
    setParseErrors([]);
    setExtractedText("");
    setStatusMessage("");

    if (!file) return;

    setLoading(true);
    try {
      const fileName = file.name.toLowerCase();

      if (fileName.endsWith(".csv")) {
        const result = await parseCsvTriviaFile(file, 0);
        setPreviewQuestions(result.questions);
        setParseErrors(result.errors);
      } else if (fileName.endsWith(".pptx")) {
        const text = await extractPptxText(file);
        setExtractedText(text);
        const result = parseQuestionsFromExtractedText(text, 0);
        setPreviewQuestions(result.questions);
        setParseErrors(result.errors);
      } else if (fileName.endsWith(".pdf")) {
        const text = await extractPdfText(file);
        setExtractedText(text);
        const result = parseQuestionsFromExtractedText(text, 0);
        setPreviewQuestions(result.questions);
        setParseErrors(result.errors);
      } else {
        setParseErrors([
          "Unsupported file type. Please upload a .csv, .pdf, or .pptx file.",
        ]);
      }
    } catch (err) {
      setParseErrors([
        err instanceof Error
          ? err.message
          : "Could not read that file. Please try another one.",
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleDownloadTemplate() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "trivia-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleSaveToBank() {
    if (previewQuestions.length === 0) return;

    setSavingToBank(true);
    setParseErrors([]);
    setStatusMessage("");

    try {
      const res = await fetch("/api/bank-questions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questions: previewQuestions,
          defaultCategory,
          defaultRoundName,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error || "Failed to save uploaded questions to the bank.",
        );
      }

      setStatusMessage(
        `Saved ${data.inserted ?? 0} new question(s) to the Question Bank` +
          (data.skippedDuplicates ? ` (${data.skippedDuplicates} duplicates skipped)` : "") +
          ".",
      );
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setPreviewQuestions([]);
      setExtractedText("");
      onBankUpdated?.();
    } catch (err) {
      setParseErrors([
        err instanceof Error
          ? err.message
          : "Could not save questions to the bank.",
      ]);
    } finally {
      setSavingToBank(false);
    }
  }

  async function handleExtractWithAi() {
    if (!extractedText.trim()) return;

    setAiLoading(true);
    setParseErrors([]);
    setStatusMessage("");

    try {
      const res = await fetch("/api/generate-trivia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceText: extractedText,
          amount: 20,
          difficulty: "medium",
          type: "mixed",
          startOrder: 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to parse deck.");
      }

      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        setParseErrors([
          "Could not extract trivia questions from that file text.",
        ]);
        return;
      }

      setPreviewQuestions(data.questions);
    } catch (err) {
      setParseErrors([
        err instanceof Error
          ? err.message
          : "Something went wrong while parsing.",
      ]);
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm font-medium">
          Upload Deck to Question Bank (.csv, .pdf, .pptx)
        </Label>
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={handleDownloadTemplate}
          className="h-auto p-0 text-xs"
        >
          Download CSV template
        </Button>
      </div>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
        </span>
        <span className="inline-flex items-center gap-1">
          <FileText className="h-3.5 w-3.5" /> PDF
        </span>
        <span className="inline-flex items-center gap-1">
          <Presentation className="h-3.5 w-3.5" /> PowerPoint (.pptx)
        </span>
      </div>

      <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center hover:bg-muted/40 transition-colors">
        <Upload className="h-6 w-6 mb-2 text-muted-foreground" />
        <span className="text-sm font-medium">
          {selectedFile ? selectedFile.name : "Choose a CSV, PDF, or PPTX file"}
        </span>
        <span className="text-xs text-muted-foreground mt-1">
          Extracted questions will be stored in your database bank
        </span>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.pdf,.pptx"
          onChange={handleFileChange}
          className="hidden"
        />
      </label>

      {loading && (
        <p className="text-sm text-muted-foreground">Reading file...</p>
      )}

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {previewQuestions.length > 0 && (
        <div className="rounded-xl border p-3 space-y-2">
          <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
            Found {previewQuestions.length} question(s) ready for the bank
          </p>
          <ul className="space-y-1 text-xs text-muted-foreground max-h-36 overflow-y-auto">
            {previewQuestions.map((q, i) => (
              <li key={q.id} className="truncate">
                {i + 1}. {q.prompt}
              </li>
            ))}
          </ul>
          <Button
            type="button"
            disabled={savingToBank}
            onClick={handleSaveToBank}
            className="w-full h-11 rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 text-white font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {savingToBank
              ? "Saving to Question Bank..."
              : `Save ${previewQuestions.length} Question(s) to Bank`}
          </Button>
        </div>
      )}

      {parseErrors.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-1">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
            Some items needed attention:
          </p>
          {parseErrors.map((err, i) => (
            <p key={i} className="text-xs text-muted-foreground">
              {err}
            </p>
          ))}
        </div>
      )}

      {extractedText && previewQuestions.length === 0 && !loading && (
        <div className="rounded-xl border p-3 space-y-2">
          <p className="text-xs text-muted-foreground">
            Extracted text from your file ({extractedText.length.toLocaleString()}{" "}
            chars), but it isn&apos;t in a simple single-block Q&amp;A format.
            Extract questions before saving to the bank!
          </p>
          <Button
            type="button"
            disabled={aiLoading}
            onClick={handleExtractWithAi}
            className="w-full h-10 rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 text-white font-semibold hover:opacity-90"
          >
            {aiLoading ? "Extracting..." : "Extract Questions"}
          </Button>
        </div>
      )}
    </div>
  );
}