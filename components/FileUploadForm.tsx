"use client";

import { useEffect, useState } from "react";
import type { UploadDraft } from "@/lib/decks/transfer";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Upload, FileSpreadsheet, FileText, Presentation } from "lucide-react";
import type { TriviaQuestion } from "@/lib/trivia/schemas"; // adjust path if needed
import {
  extractPdfText,
  extractPptxText,
  parseCsvTriviaFile,
  parseQuestionsFromExtractedText,
} from "@/lib/parsers/triviaFileParser"; // adjust path if needed

interface FileUploadFormProps {
  startOrder: number;
  onAddQuestions: (questions: TriviaQuestion[]) => void;
  initialDraft?: UploadDraft;
  onDraftChange?: (draft: UploadDraft) => void;
}

const SAMPLE_CSV = `question,type,option1,option2,option3,option4,correct,explanation
"Which planet is closest to the Sun?",multiple_choice,Mercury,Venus,Earth,Mars,Mercury,"Mercury orbits closest to the Sun."
"Bananas grow on trees.",true_false,True,False,,,False,"Bananas grow on large herbaceous plants, not woody trees."`;

export default function FileUploadForm({
  startOrder,
  onAddQuestions,
  initialDraft,
  onDraftChange,
}: FileUploadFormProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [restoredFileName, setRestoredFileName] = useState<string | null>(
    initialDraft?.fileName ?? null
  );
  const [previewQuestions, setPreviewQuestions] = useState<TriviaQuestion[]>(
    (initialDraft?.previewQuestions as TriviaQuestion[] | undefined) ?? []
  );
  const [parseErrors, setParseErrors] = useState<string[]>(
    initialDraft?.parseErrors ?? []
  );
  const fileName = selectedFile?.name ?? restoredFileName;

  useEffect(() => {
    onDraftChange?.({ fileName, previewQuestions, parseErrors });
  }, [onDraftChange, fileName, previewQuestions, parseErrors]);
  const [extractedText, setExtractedText] = useState<string>("");
  const [aiLoading, setAiLoading] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setRestoredFileName(null);
    setPreviewQuestions([]);
    setParseErrors([]);
    setExtractedText("");

    if (!file) return;

    setLoading(true);
    try {
      const fileName = file.name.toLowerCase();

      if (fileName.endsWith(".csv")) {
        const result = await parseCsvTriviaFile(file, startOrder);
        setPreviewQuestions(result.questions);
        setParseErrors(result.errors);
      } else if (fileName.endsWith(".pptx")) {
        const text = await extractPptxText(file);
        setExtractedText(text);
        const result = parseQuestionsFromExtractedText(text, startOrder);
        setPreviewQuestions(result.questions);
        setParseErrors(result.errors);
      } else if (fileName.endsWith(".pdf")) {
        const text = await extractPdfText(file);
        setExtractedText(text);
        const result = parseQuestionsFromExtractedText(text, startOrder);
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

  function handleImport() {
    if (previewQuestions.length === 0) return;
    onAddQuestions(previewQuestions);
    setSelectedFile(null);
    setRestoredFileName(null);
    setPreviewQuestions([]);
    setParseErrors([]);
    setExtractedText("");
  }

  async function handleExtractWithAi() {
  if (!extractedText.trim()) return;

  setAiLoading(true);
  setParseErrors([]);

  try {
    const res = await fetch("/api/generate-trivia", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceText: extractedText,
        amount: 20,
        difficulty: "medium",
        type: "mixed",
        startOrder,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to parse deck with AI.");
    }

    if (!Array.isArray(data.questions) || data.questions.length === 0) {
      setParseErrors([
        "AI could not extract trivia questions from that file text.",
      ]);
      return;
    }

    setPreviewQuestions(data.questions);
  } catch (err) {
    setParseErrors([
      err instanceof Error
        ? err.message
        : "Something went wrong while parsing with AI.",
    ]);
  } finally {
    setAiLoading(false);
  }
}

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm font-medium">
          Upload Trivia File (.csv, .pdf, .pptx)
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
          {fileName ?? "Choose a CSV, PDF, or PPTX file"}
        </span>
        <span className="text-xs text-muted-foreground mt-1">
          Past trivia nights, spreadsheets, slide decks, or handouts
        </span>
        <input
          type="file"
          accept=".csv,.pdf,.pptx"
          onChange={handleFileChange}
          className="hidden"
        />
      </label>

      {loading && (
        <p className="text-sm text-muted-foreground">Reading file...</p>
      )}

      {previewQuestions.length > 0 && (
        <div className="rounded-xl border p-3 space-y-2">
          <p className="text-sm font-medium text-green-600">
            Ready to import {previewQuestions.length} question(s)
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
            onClick={handleImport}
            className="w-full h-11 rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 text-white font-semibold hover:opacity-90"
          >
            Add {previewQuestions.length} Question(s) to Round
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
      chars), but it isn&apos;t in a simple single-block Q&amp;A format. Use
      AI to match questions with their answer slides!
    </p>
    <Button
      type="button"
      disabled={aiLoading}
      onClick={handleExtractWithAi}
      className="w-full h-10 rounded-xl bg-linear-to-r from-indigo-600 to-purple-600 text-white font-semibold hover:opacity-90"
    >
      {aiLoading ? "Extracting with AI..." : "Extract Questions with AI"}
    </Button>
  </div>
)}
    </div>
  );
}