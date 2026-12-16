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

export async function exportDeckToPptx(
  deckTitle: string,
  rounds: TriviaRound[],
) {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";

  const totalQuestions = rounds.reduce((acc, r) => acc + r.questions.length, 0);

  // 1. Title & Instructions Slide
  const introSlide = pptx.addSlide();
  introSlide.background = { color: PALETTE.creamBg };
  introSlide.addShape(pptx.ShapeType.rect, {
    x: 0.5,
    y: 0.45,
    w: 12.33,
    h: 6.6,
    fill: { color: PALETTE.lilacFrame },
    line: { color: PALETTE.ink, pt: 2.5 },
  });
  introSlide.addText("TRIVIA NIGHT", {
    x: 0.9,
    y: 0.75,
    w: 11.5,
    h: 0.5,
    fontSize: 16,
    bold: true,
    color: PALETTE.ink,
  });
  introSlide.addText((deckTitle || "TRIVIA NIGHT").toUpperCase(), {
    x: 0.9,
    y: 1.25,
    w: 11.5,
    h: 1.1,
    fontSize: 40,
    bold: true,
    color: PALETTE.ink,
  });

  const rules = [
    `1. The deck features ${rounds.length} round${rounds.length === 1 ? "" : "s"} and ${totalQuestions} total question${totalQuestions === 1 ? "" : "s"}.`,
    "2. Each player or team writes down or locks in their answer before moving to the next question.",
    "3. Answers are revealed at the end of each round — highest score wins!",
  ];

  rules.forEach((rule, idx) => {
    introSlide.addShape(pptx.ShapeType.roundRect, {
      x: 0.9 + idx * 3.9,
      y: 2.75,
      w: 3.65,
      h: 3.5,
      fill: { color: idx === 1 ? PALETTE.periwinkle : PALETTE.white },
      line: { color: PALETTE.ink, pt: 2 },
    });
    introSlide.addText(rule, {
      x: 1.1 + idx * 3.9,
      y: 3.1,
      w: 3.25,
      h: 2.8,
      fontSize: 16,
      bold: true,
      color: PALETTE.ink,
      valign: "top",
    });
  });

  // 2. Round Opener, Question Slides & Round Answer Sheet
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

      qSlide.addText(`QUESTION ${qIdx + 1}`, {
        x: 0.95,
        y: 0.8,
        w: 11.4,
        h: 0.5,
        fontSize: 18,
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

      const footerCat =
        round.categories.length > 0
          ? round.categories.join(" • ").toUpperCase()
          : round.name.toUpperCase();
      qSlide.addText(footerCat, {
        x: 0.95,
        y: 6.35,
        w: 11.4,
        h: 0.35,
        fontSize: 12,
        bold: true,
        color: PALETTE.mutedInk,
      });
    });

    // End-of-Round Answers Slide
    const ansSlide = pptx.addSlide();
    ansSlide.background = { color: PALETTE.lilacFrame };
    ansSlide.addText(`${round.name.toUpperCase()} — ANSWERS`, {
      x: 0.7,
      y: 0.45,
      w: 11.9,
      h: 0.6,
      fontSize: 28,
      bold: true,
      color: PALETTE.ink,
    });

    round.questions.forEach((q, qIdx) => {
      const col = qIdx >= 5 ? 1 : 0;
      const row = qIdx % 5;
      const correctOpt = q.options.find((o) => o.id === q.correctOptionId);
      ansSlide.addShape(pptx.ShapeType.roundRect, {
        x: 0.7 + col * 6.05,
        y: 1.2 + row * 1.12,
        w: 5.8,
        h: 0.96,
        fill: { color: PALETTE.white },
        line: { color: PALETTE.ink, pt: 1.5 },
      });
      ansSlide.addText(
        `${qIdx + 1}. ${correctOpt?.text ?? "Open / Custom"}`,
        {
          x: 0.9 + col * 6.05,
          y: 1.3 + row * 1.12,
          w: 5.4,
          h: 0.75,
          fontSize: 14,
          bold: true,
          color: PALETTE.ink,
        },
      );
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

  // 1. Horizontal Title & Instructions Slide
  doc.setFillColor(230, 215, 255);
  doc.rect(margin, margin, contentWidth, contentHeight, "F");
  doc.setDrawColor(20, 17, 31);
  doc.setLineWidth(2);
  doc.rect(margin, margin, contentWidth, contentHeight, "S");

  doc.setTextColor(20, 17, 31);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("TRIVIA NIGHT", margin + 28, margin + 40);

  doc.setFontSize(28);
  const titleLines = doc.splitTextToSize(
    (deckTitle || "TRIVIA NIGHT").toUpperCase(),
    contentWidth - 56,
  );
  doc.text(titleLines, margin + 28, margin + 74);

  const totalQuestions = rounds.reduce((acc, r) => acc + r.questions.length, 0);
  doc.setFontSize(12);
  doc.text(
    `${rounds.length} Round${rounds.length === 1 ? "" : "s"}  •  ${totalQuestions} Question${totalQuestions === 1 ? "" : "s"}`,
    margin + 28,
    margin + 88 + titleLines.length * 30,
  );

  const instructions = [
    `1. The deck includes ${rounds.length} round${rounds.length === 1 ? "" : "s"} with up to 10 questions per round.`,
    "2. Write down or lock in your answer before moving to the next question.",
    "3. Answers are revealed at the end of each round — most points wins!",
  ];

  const cardGap = 18;
  const cardWidth = (contentWidth - 56 - cardGap * 2) / 3;
  const cardTop = margin + 175;
  const cardHeight = contentHeight - 210;

  instructions.forEach((rule, idx) => {
    const x = margin + 28 + idx * (cardWidth + cardGap);
    doc.setFillColor(idx === 1 ? 155 : 255, idx === 1 ? 180 : 255, idx === 1 ? 230 : 255);
    doc.roundedRect(x, cardTop, cardWidth, cardHeight, 10, 10, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    const wrapped = doc.splitTextToSize(rule, cardWidth - 28);
    doc.text(wrapped, x + 14, cardTop + 28);
  });

  // 2. Horizontal Round Opener, Question Slides & Answers Slide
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

    // One Question Per Horizontal Slide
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

      const footerCat =
        round.categories.length > 0
          ? round.categories.join(" • ").toUpperCase()
          : round.name.toUpperCase();
      doc.setFontSize(11);
      doc.text(footerCat, margin + 46, pageHeight - margin - 38);
    });

    // End-of-Round Horizontal Answers Slide
    doc.addPage();
    doc.setFillColor(230, 215, 255);
    doc.rect(margin, margin, contentWidth, contentHeight, "F");
    doc.setDrawColor(20, 17, 31);
    doc.setLineWidth(2);
    doc.rect(margin, margin, contentWidth, contentHeight, "S");

    doc.setTextColor(20, 17, 31);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text(`${round.name.toUpperCase()} — ANSWERS`, margin + 40, margin + 54);

    const colWidth = (contentWidth - 104) / 2;
    round.questions.forEach((q, qIdx) => {
      const col = qIdx >= 5 ? 1 : 0;
      const row = qIdx % 5;
      const x = margin + 40 + col * (colWidth + 24);
      const yPos = margin + 82 + row * 68;
      const correctOpt = q.options.find((o) => o.id === q.correctOptionId);

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x, yPos, colWidth, 56, 8, 8, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      const ansText = doc.splitTextToSize(
        `${qIdx + 1}. ${correctOpt?.text ?? "Open / Custom"}`,
        colWidth - 24,
      );
      doc.text(ansText, x + 12, yPos + 22);
    });
  });

  const safeName = (deckTitle || "trivia-night")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  doc.save(`${safeName || "trivia-night"}.pdf`);
}