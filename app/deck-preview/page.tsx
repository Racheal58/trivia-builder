
"use client";

import { useState } from "react";
import { exampleDeck } from "@/lib/trivia/example-deck";
import { deckSchema } from "@/lib/trivia/schemas";

// Validate the example before displaying it.
const deck = deckSchema.parse(exampleDeck);

export default function DeckPreviewPage() {
  const [revealedQuestions, setRevealedQuestions] = useState<string[]>(
    []
  );

  function toggleAnswer(questionId: string) {
    setRevealedQuestions((current) =>
      current.includes(questionId)
        ? current.filter((id) => id !== questionId)
        : [...current, questionId]
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-4xl space-y-8 px-4 py-10">
      <header className="space-y-3">
        <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
          Trivia Builder · Deck Preview
        </p>

        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {deck.title}
        </h1>

        <p className="text-muted-foreground">
          {deck.description}
        </p>

        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded-full border px-3 py-1 capitalize">
            {deck.occasion}
          </span>

          <span className="rounded-full border px-3 py-1 capitalize">
            {deck.difficulty} difficulty
          </span>

          <span className="rounded-full border px-3 py-1">
            {deck.rounds.length} rounds
          </span>
        </div>
      </header>

      {deck.rounds.map((round) => (
        <section key={round.id} className="space-y-4">
          <div className="border-b pb-3">
            <h2 className="text-xl font-semibold">
              Round {round.order + 1}: {round.title}
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              {round.questions.length} questions
            </p>
          </div>

          {round.questions.map((question, index) => {
            const isRevealed = revealedQuestions.includes(question.id);

            const correctOption = question.options.find(
              (option) => option.id === question.correctOptionId
            );

            return (
              <article
                key={question.id}
                className="space-y-4 rounded-xl border p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-muted-foreground">
                    Question {index + 1} · {question.points} points
                  </span>

                  <span className="rounded-full bg-muted px-3 py-1 text-xs capitalize">
                    Source: {question.source}
                  </span>
                </div>

                <h3 className="text-lg font-semibold">
                  {question.prompt}
                </h3>

                {question.options.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {question.options.map((option) => {
                      const isCorrect =
                        option.id === question.correctOptionId;

                      return (
                        <div
                          key={option.id}
                          className={`rounded-lg border p-3 ${
                            isRevealed && isCorrect
                              ? "border-green-600 bg-green-50 text-green-900 dark:bg-green-950 dark:text-green-100"
                              : ""
                          }`}
                        >
                          {option.text}

                          {isRevealed && isCorrect && (
                            <span className="ml-2 font-medium">
                              ✓ Correct
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {question.type === "open_ended" && (
                  <p className="text-sm text-muted-foreground">
                    Open-ended question
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => toggleAnswer(question.id)}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
                >
                  {isRevealed ? "Hide answer" : "Reveal answer"}
                </button>

                {isRevealed && (
                  <div className="space-y-2 rounded-lg bg-muted p-4">
                    <p className="font-medium">
                      Answer:{" "}
                      {correctOption?.text ??
                        question.acceptedAnswers.join(", ") ??
                        "No answer supplied"}
                    </p>

                    {question.explanation && (
                      <p className="text-sm text-muted-foreground">
                        {question.explanation}
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      ))}

      <footer className="border-t pt-4 text-sm text-muted-foreground">
        Test page · Sample data · Nothing is saved to a database.
      </footer>
    </main>
  );
}
