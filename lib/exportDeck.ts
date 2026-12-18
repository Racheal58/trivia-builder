"use client";

import PptxGenJS from "pptxgenjs";
import { jsPDF } from "jspdf";
import type { TriviaQuestion } from "@/lib/trivia/schemas";

export interface TriviaRound {
  id: string;
  name: string;
  categories: string[];
  questions: TriviaQuestion[];
}

const PALETTE = {
  creamBg: "FBF7EE",
  lilacFrame: "E6D7FF",
  periwinkle: "9BB4E6",
  amberAccent: "F59E0B",
  ink: "14111F",
  mutedInk: "475569",
  white: "FFFFFF",
};

const DECK_INSTRUCTIONS = [
  "1. Each player or team writes down or locks in their answer before moving to the next question.",
  "2. Questions are presented one at a time by round.",
  "3. Answers are revealed at the end of each round — highest score wins!",
];

function getQuestionCategoryLabel(
  question: TriviaQuestion,
  round: TriviaRound,
): string {
  const rawCategory = (question as TriviaQuestion & { category?: unknown })
    .category;
  if (typeof rawCategory === "string" && rawCategory.trim().length > 0) {
    return rawCategory.trim();
  }
  if (round.categories.length === 1) {
    return round.categories[0];
  }
  if (round.categories.length > 0) {
    return round.categories[0];
  }
  return round.name;
}

function getAllDeckCategories(rounds: TriviaRound[]): string[] {
  const set = new Set<string>();
  rounds.forEach((round) => {
    round.categories.forEach((cat) => {
      if (cat && cat.trim()) set.add(cat.trim());
    });
    round.questions.forEach((q) => {
      const rawCategory = (q as TriviaQuestion & { category?: unknown })
        .category;
      if (typeof rawCategory === "string" && rawCategory.trim().length > 0) {
        set.add(rawCategory.trim());
      }
    });
  });
  return Array.from(set);
}

export async function exportDeckToPptx(
  deckTitle: string,
  rounds: TriviaRound[],
) {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";

  const totalQuestions = rounds.reduce((acc, r) => acc + r.questions.length, 0);
  const allCategories = getAllDeckCategories(rounds);

  // 1. Separate Start Slide
  const startSlide = pptx.addSlide();
  startSlide.background = { color: PALETTE.creamBg };
  startSlide.addShape(pptx.ShapeType.rect, {
    x: 0.5,
    y: 0.45,
    w: 12.33,
    h: 6.6,
    fill: { color: PALETTE.lilacFrame },
    line: { color: PALETTE.ink, pt: 2.5 },
  });
  startSlide.addText("TRIVIA NIGHT", {
    x: 0.9,
    y: 1.3,
    w: 11.5,
    h: 0.55,
    fontSize: 18,
    bold: true,
    color: PALETTE.ink,
    align: "center",
  });
  startSlide.addText((deckTitle || "TRIVIA NIGHT").toUpperCase(), {
    x: 0.9,
    y: 2.1,
    w: 11.5,
    h: 1.5,
    fontSize: 44,
    bold: true,
    color: PALETTE.ink,
    align: "center",
  });
  startSlide.addText(
    `${rounds.length} ROUND${rounds.length === 1 ? "" : "S"}  •  ${totalQuestions} QUESTION${totalQuestions === 1 ? "" : "S"}`,
    {
      x: 0.9,
      y: 4.0,
      w: 11.5,
      h: 0.6,
      fontSize: 18,
      bold: true,
      color: PALETTE.mutedInk,
      align: "center",
    },
  );

  // 2. Separate Instructions Slide
  const instructionsSlide = pptx.addSlide();
  instructionsSlide.background = { color: PALETTE.creamBg };
  instructionsSlide.addShape(pptx.ShapeType.rect, {
    x: 0.5,
    y: 0.45,
    w: 12.33,
    h: 6.6,
    fill: { color: PALETTE.white },
    line: { color: PALETTE.ink, pt: 2.5 },
  });
  instructionsSlide.addText("HOW TO PLAY — INSTRUCTIONS", {
    x: 0.9,
    y: 0.85,
    w: 11.5,
    h: 0.7,
    fontSize: 28,
    bold: true,
    color: PALETTE.ink,
  });

  DECK_INSTRUCTIONS.forEach((rule, idx) => {
    instructionsSlide.addShape(pptx.ShapeType.roundRect, {
      x: 0.9 + idx * 3.9,
      y: 1.9,
      w: 3.65,
      h: 4.3,
      fill: { color: idx === 1 ? PALETTE.periwinkle : PALETTE.lilacFrame },
      line: { color: PALETTE.ink, pt: 2 },
    });
    instructionsSlide.addText(rule, {
      x: 1.1 + idx * 3.9,
      y: 2.3,
      w: 3.25,
      h: 3.5,
      fontSize: 17,
      bold: true,
      color: PALETTE.ink,
      valign: "top",
    });
  });

  // 3. Separate All Selected Categories Slide
  const categoriesSlide = pptx.addSlide();
  categoriesSlide.background = { color: PALETTE.periwinkle };
  categoriesSlide.addShape(pptx.ShapeType.rect, {
    x: 0.5,
    y: 0.45,
    w: 12.33,
    h: 6.6,
    fill: { color: PALETTE.white },
    line: { color: PALETTE.ink, pt: 2.5 },
  });
  categoriesSlide.addText("CATEGORIES IN THIS DECK", {
    x: 0.9,
    y: 0.9,
    w: 11.5,
    h: 0.7,
    fontSize: 28,
    bold: true,
    color: PALETTE.ink,
    align: "center",
  });
  categoriesSlide.addText(
    allCategories.length > 0
      ? allCategories.join("   •   ")
      : rounds.map((r) => r.name).join("   •   "),
    {
      x: 1.1,
      y: 2.1,
      w: 11.1,
      h: 3.8,
      fontSize: 22,
      bold: true,
      color: PALETTE.ink,
      align: "center",
      valign: "middle",
    },
  );

  // 4. Round Opener, Question Slides & Round Answer Sheet
  rounds.forEach((round, rIdx) => {
    const opener = pptx.addSlide();
    opener.background = { color: PALETTE.periwinkle };
    opener.addShape(pptx.ShapeType.rect, {
      x: 0.65,
      y: 0.6,
      w: 12.03,
      h: 6.3,
      fill: { color: PALETTE.white },
      line: { color: PALETTE.ink, pt: 2.5 },
    });
    opener.addText(`ROUND ${rIdx + 1}`, {
      x: 1.1,
      y: 1.0,
      w: 11.1,
      h: 0.55,
      fontSize: 18,
      bold: true,
      color: PALETTE.ink,
    });
    opener.addText(round.name.toUpperCase(), {
      x: 1.1,
      y: 1.65,
      w: 11.1,
      h: 1.1,
      fontSize: 36,
      bold: true,
      color: PALETTE.ink,
    });
    const categoriesLabel =
      round.categories.length > 0
        ? `CATEGORIES: ${round.categories.join(" • ").toUpperCase()}`
        : "CATEGORIES: MIXED";
    opener.addText(categoriesLabel, {
      x: 1.1,
      y: 2.95,
      w: 11.1,
      h: 0.9,
      fontSize: 16,
      bold: true,
      color: PALETTE.ink,
    });
    opener.addText(`${round.questions.length} QUESTIONS • TRIVIA NIGHT`, {
      x: 1.1,
      y: 5.9,
      w: 11.1,
      h: 0.5,
      fontSize: 14,
      bold: true,
      color: PALETTE.mutedInk,
    });

    round.questions.forEach((q, qIdx) => {
      const qSlide = pptx.addSlide();
      qSlide.background = { color: PALETTE.creamBg };
      qSlide.addShape(pptx.ShapeType.rect, {
        x: 0.55,
        y: 0.5,
        w: 12.23,
        h: 6.45,
        fill: { color: PALETTE.white },
        line: { color: PALETTE.ink, pt: 2 },
      });

      const qCategory = getQuestionCategoryLabel(q, round);

      // Category shown once at the bottom, not duplicated in the top header
      qSlide.addText(`${round.name.toUpperCase()} — QUESTION ${qIdx + 1}`, {
        x: 0.95,
        y: 0.8,
        w: 11.4,
        h: 0.5,
        fontSize: 16,
        bold: true,
        color: PALETTE.ink,
      });

      qSlide.addText(q.prompt, {
        x: 0.95,
        y: 1.35,
        w: 11.4,
        h: 1.45,
        fontSize: 24,
        bold: true,
        color: PALETTE.ink,
      });

      const letters = ["A", "B", "C", "D"];
      q.options.forEach((opt, oIdx) => {
        const prefix =
          q.type === "multiple_choice" ? `${letters[oIdx] ?? oIdx + 1}. ` : "";
        qSlide.addShape(pptx.ShapeType.roundRect, {
          x: 0.95,
          y: 2.95 + oIdx * 0.78,
          w: 11.4,
          h: 0.62,
          fill: { color: PALETTE.lilacFrame },
          line: { color: PALETTE.ink, pt: 1.25 },
        });
        qSlide.addText(`${prefix}${opt.text}`, {
          x: 1.15,
          y: 3.02 + oIdx * 0.78,
          w: 11.0,
          h: 0.48,
          fontSize: 17,
          bold: true,
          color: PALETTE.ink,
        });
      });

      qSlide.addText(qCategory.toUpperCase(), {
        x: 0.95,
        y: 6.35,
        w: 11.4,
        h: 0.35,
        fontSize: 12,
        bold: true,
        color: PALETTE.mutedInk,
      });
    });

    // End-of-Round Answers Slide (Categories moved to the bottom)
    const ansSlide = pptx.addSlide();
    ansSlide.background = { color: PALETTE.lilacFrame };
    ansSlide.addText(`${round.name.toUpperCase()} — ANSWERS`, {
      x: 0.7,
      y: 0.45,
      w: 11.9,
      h: 0.55,
      fontSize: 28,
      bold: true,
      color: PALETTE.ink,
    });

    round.questions.forEach((q, qIdx) => {
      const col = qIdx >= 5 ? 1 : 0;
      const row = qIdx % 5;
      const correctOpt = q.options.find((o) => o.id === q.correctOptionId);
      const qCategory = getQuestionCategoryLabel(q, round);

      ansSlide.addShape(pptx.ShapeType.roundRect, {
        x: 0.7 + col * 6.05,
        y: 1.15 + row * 1.04,
        w: 5.8,
        h: 0.9,
        fill: { color: PALETTE.white },
        line: { color: PALETTE.ink, pt: 1.5 },
      });
      ansSlide.addText(
        `${qIdx + 1}. ${correctOpt?.text ?? "Open / Custom"} (${qCategory})`,
        {
          x: 0.9 + col * 6.05,
          y: 1.24 + row * 1.04,
          w: 5.4,
          h: 0.72,
          fontSize: 13,
          bold: true,
          color: PALETTE.ink,
        },
      );
    });

    const ansCategoriesLabel =
      round.categories.length > 0
        ? `CATEGORIES: ${round.categories.join(" • ").toUpperCase()}`
        : `CATEGORY: ${round.name.toUpperCase()}`;
    ansSlide.addText(ansCategoriesLabel, {
      x: 0.7,
      y: 6.45,
      w: 11.9,
      h: 0.4,
      fontSize: 12,
      bold: true,
      color: PALETTE.ink,
    });
  });

  const safeName = (deckTitle || "trivia-night")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  await pptx.writeFile({ fileName: `${safeName || "trivia-night"}.pptx` });
}

export function exportDeckToPdf(deckTitle: string, rounds: TriviaRound[]) {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;
  const contentHeight = pageHeight - margin * 2;

  const totalQuestions = rounds.reduce((acc, r) => acc + r.questions.length, 0);
  const allCategories = getAllDeckCategories(rounds);

  // 1. Separate Start Slide
  doc.setFillColor(230, 215, 255);
  doc.rect(margin, margin, contentWidth, contentHeight, "F");
  doc.setDrawColor(20, 17, 31);
  doc.setLineWidth(2);
  doc.rect(margin, margin, contentWidth, contentHeight, "S");

  doc.setTextColor(20, 17, 31);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("TRIVIA NIGHT", pageWidth / 2, margin + 125, { align: "center" });

  doc.setFontSize(34);
  const titleLines = doc.splitTextToSize(
    (deckTitle || "TRIVIA NIGHT").toUpperCase(),
    contentWidth - 80,
  );
  doc.text(titleLines, pageWidth / 2, margin + 175, { align: "center" });

  doc.setFontSize(14);
  doc.text(
    `${rounds.length} Round${rounds.length === 1 ? "" : "s"}  •  ${totalQuestions} Question${totalQuestions === 1 ? "" : "s"}`,
    pageWidth / 2,
    margin + 195 + titleLines.length * 38,
    { align: "center" },
  );

  // 2. Separate Instructions Slide
  doc.addPage();
  doc.setFillColor(251, 247, 238);
  doc.rect(margin, margin, contentWidth, contentHeight, "F");
  doc.setDrawColor(20, 17, 31);
  doc.setLineWidth(2);
  doc.rect(margin, margin, contentWidth, contentHeight, "S");

  doc.setTextColor(20, 17, 31);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.text("HOW TO PLAY — INSTRUCTIONS", margin + 32, margin + 62);

  const cardGap = 18;
  const cardWidth = (contentWidth - 64 - cardGap * 2) / 3;
  const cardTop = margin + 100;
  const cardHeight = contentHeight - 140;

  DECK_INSTRUCTIONS.forEach((rule, idx) => {
    const x = margin + 32 + idx * (cardWidth + cardGap);
    doc.setFillColor(
      idx === 1 ? 155 : 230,
      idx === 1 ? 180 : 215,
      idx === 1 ? 230 : 255,
    );
    doc.roundedRect(x, cardTop, cardWidth, cardHeight, 10, 10, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    const wrapped = doc.splitTextToSize(rule, cardWidth - 28);
    doc.text(wrapped, x + 14, cardTop + 28);
  });

  // 3. Separate All Categories Slide
  doc.addPage();
  doc.setFillColor(155, 180, 230);
  doc.rect(margin, margin, contentWidth, contentHeight, "F");
  doc.setDrawColor(20, 17, 31);
  doc.setLineWidth(2);
  doc.rect(margin, margin, contentWidth, contentHeight, "S");

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(
    margin + 28,
    margin + 28,
    contentWidth - 56,
    contentHeight - 56,
    12,
    12,
    "FD",
  );

  doc.setTextColor(20, 17, 31);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.text("CATEGORIES IN THIS DECK", pageWidth / 2, margin + 92, {
    align: "center",
  });

  doc.setFontSize(16);
  const allCatText =
    allCategories.length > 0
      ? allCategories.join("  •  ")
      : rounds.map((r) => r.name).join("  •  ");
  const wrappedCats = doc.splitTextToSize(allCatText, contentWidth - 120);
  doc.text(wrappedCats, pageWidth / 2, margin + 165, { align: "center" });

  // 4. Horizontal Round Opener, Question Slides & Answers Slide
  rounds.forEach((round, rIdx) => {
    // Round Opener Slide
    doc.addPage();
    doc.setFillColor(155, 180, 230);
    doc.rect(margin, margin, contentWidth, contentHeight, "F");
    doc.setDrawColor(20, 17, 31);
    doc.setLineWidth(2);
    doc.rect(margin, margin, contentWidth, contentHeight, "S");

    doc.setFillColor(255, 255, 255);
    doc.roundedRect(
      margin + 28,
      margin + 28,
      contentWidth - 56,
      contentHeight - 56,
      12,
      12,
      "FD",
    );

    doc.setTextColor(20, 17, 31);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(`ROUND ${rIdx + 1}`, margin + 52, margin + 84);

    doc.setFontSize(30);
    doc.text(round.name.toUpperCase(), margin + 52, margin + 126);

    const catText =
      round.categories.length > 0
        ? `CATEGORIES: ${round.categories.join(" • ").toUpperCase()}`
        : "CATEGORIES: MIXED";
    doc.setFontSize(13);
    doc.text(catText, margin + 52, margin + 166);

    doc.setFontSize(12);
    doc.text(
      `${round.questions.length} / 10 QUESTIONS • LIVE PRESENTATION`,
      margin + 52,
      pageHeight - margin - 52,
    );

    // One Question Per Horizontal Slide (Category shown once at the bottom)
    round.questions.forEach((q, qIdx) => {
      doc.addPage();
      doc.setFillColor(251, 247, 238);
      doc.rect(margin, margin, contentWidth, contentHeight, "F");
      doc.setDrawColor(20, 17, 31);
      doc.setLineWidth(2);
      doc.rect(margin, margin, contentWidth, contentHeight, "S");

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(
        margin + 24,
        margin + 24,
        contentWidth - 48,
        contentHeight - 48,
        10,
        10,
        "FD",
      );

      const qCategory = getQuestionCategoryLabel(q, round);

      doc.setTextColor(20, 17, 31);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.text(
        `${round.name.toUpperCase()} — QUESTION ${qIdx + 1}`,
        margin + 46,
        margin + 56,
      );

      doc.setFontSize(20);
      const promptLines = doc.splitTextToSize(q.prompt, contentWidth - 92);
      doc.text(promptLines, margin + 46, margin + 88);

      let optY = margin + 96 + promptLines.length * 24 + 12;
      const letters = ["A", "B", "C", "D"];
      q.options.forEach((opt, oIdx) => {
        const prefix =
          q.type === "multiple_choice" ? `${letters[oIdx] ?? oIdx + 1}. ` : "";
        doc.setFillColor(230, 215, 255);
        doc.roundedRect(margin + 46, optY, contentWidth - 92, 34, 6, 6, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(13);
        doc.text(`${prefix}${opt.text}`, margin + 60, optY + 21);
        optY += 42;
      });

      doc.setFontSize(11);
      doc.text(qCategory.toUpperCase(), margin + 46, pageHeight - margin - 38);
    });

    // End-of-Round Horizontal Answers Slide (Categories moved to the bottom)
    doc.addPage();
    doc.setFillColor(230, 215, 255);
    doc.rect(margin, margin, contentWidth, contentHeight, "F");
    doc.setDrawColor(20, 17, 31);
    doc.setLineWidth(2);
    doc.rect(margin, margin, contentWidth, contentHeight, "S");

    doc.setTextColor(20, 17, 31);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text(`${round.name.toUpperCase()} — ANSWERS`, margin + 40, margin + 56);

    const colWidth = (contentWidth - 104) / 2;
    round.questions.forEach((q, qIdx) => {
      const col = qIdx >= 5 ? 1 : 0;
      const row = qIdx % 5;
      const x = margin + 40 + col * (colWidth + 24);
      const yPos = margin + 76 + row * 63;
      const correctOpt = q.options.find((o) => o.id === q.correctOptionId);
      const qCategory = getQuestionCategoryLabel(q, round);

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x, yPos, colWidth, 53, 8, 8, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      const ansText = doc.splitTextToSize(
        `${qIdx + 1}. ${correctOpt?.text ?? "Open / Custom"} (${qCategory})`,
        colWidth - 24,
      );
      doc.text(ansText, x + 12, yPos + 21);
    });

    const ansCategoriesLabel =
      round.categories.length > 0
        ? `CATEGORIES: ${round.categories.join(" • ").toUpperCase()}`
        : `CATEGORY: ${round.name.toUpperCase()}`;
    doc.setFontSize(11);
    doc.text(ansCategoriesLabel, margin + 40, pageHeight - margin - 22);
  });

  const safeName = (deckTitle || "trivia-night")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  doc.save(`${safeName || "trivia-night"}.pdf`);
}