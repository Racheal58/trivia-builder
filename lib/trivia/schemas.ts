
import { z } from "zod";

// The types of trivia a host can create.
export const questionTypeSchema = z.enum([
  "multiple_choice",
  "true_false",
  "open_ended",
]);

// Where a question came from.
export const questionSourceSchema = z.enum([
  "opentdb",
  "ai",
  "manual",
]);

// Common difficulty settings.
export const difficultySchema = z.enum([
  "easy",
  "medium",
  "hard",
  "mixed",
]);

// The occasions available in the app.
export const occasionSchema = z.enum([
  "birthday",
  "holiday",
  "sports",
  "general",
  "other",
]);

// One possible answer choice.
export const answerOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1, "Answer text is required"),
});

// One trivia question.
export const questionSchema = z
  .object({
    id: z.string().min(1),
    prompt: z.string().min(1, "Question text is required"),
    type: questionTypeSchema,

    options: z.array(answerOptionSchema),

    // Stores the ID of the correct option, not its text.
    // Open-ended questions can have no selected option.
    correctOptionId: z.string().nullable(),

    // Useful for open-ended questions.
    acceptedAnswers: z.array(z.string()).default([]),

    explanation: z.string().optional(),

    source: questionSourceSchema,

    // Original API question ID, when available.
    sourceQuestionId: z.string().optional(),

    points: z.number().int().min(0).default(10),
    order: z.number().int().min(0),
  })
  .superRefine((question, ctx) => {
    if (question.type === "multiple_choice") {
      if (question.options.length < 2) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: "Multiple-choice questions need at least two options.",
        });
      }

      if (
        !question.correctOptionId ||
        !question.options.some(
          (option) => option.id === question.correctOptionId
        )
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["correctOptionId"],
          message: "Select a correct answer from the options.",
        });
      }
    }

    if (question.type === "true_false") {
      const validOptions =
        question.options.length === 2 &&
        question.options.some(
          (option) => option.text.toLowerCase() === "true"
        ) &&
        question.options.some(
          (option) => option.text.toLowerCase() === "false"
        );

      if (!validOptions) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: 'True/false questions need "True" and "False" options.',
        });
      }

      if (
        !question.correctOptionId ||
        !question.options.some(
          (option) => option.id === question.correctOptionId
        )
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["correctOptionId"],
          message: "Select the correct true/false option.",
        });
      }
    }

    if (question.type === "open_ended" && question.correctOptionId !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["correctOptionId"],
        message: "Open-ended questions cannot use a selected option.",
      });
    }
  });

// A round contains ordered questions.
export const roundSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1, "Round title is required"),
  order: z.number().int().min(0),
  questions: z.array(questionSchema),
});

// A complete trivia deck.
export const deckSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1, "Deck title is required"),
  description: z.string().default(""),
  occasion: occasionSchema,
  difficulty: difficultySchema,

  rounds: z.array(roundSchema),

  createdAt: z.string(),
  updatedAt: z.string(),
});

// Infer TypeScript types from the schemas.
// This keeps the types and validation rules in sync.
export type AnswerOption = z.infer<typeof answerOptionSchema>;
export type TriviaQuestion = z.infer<typeof questionSchema>;
export type TriviaRound = z.infer<typeof roundSchema>;
export type TriviaDeck = z.infer<typeof deckSchema>;
