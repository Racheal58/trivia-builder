import QuestionForm from "@/components/QuestionForm";
import { ThemeToggle } from "@/components/theme-toggle";
import { Trophy } from "lucide-react";

export default async function Home() {
  return (
    <div className="min-h-screen bg-linear-to-br from-violet-200 via-violet-50 to-fuchsia-200 dark:from-violet-950 dark:via-slate-950 dark:to-fuchsia-950 text-foreground flex flex-col items-center justify-center px-4 py-6">
      <div className="w-full max-w-xl">
        <div className="mb-8 flex items-start justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-3xl sm:text-5xl font-bold bg-linear-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
              <Trophy className="text-yellow-500" />
              Trivia
            </h1>

            <p className="mt-2 text-muted-foreground">
              Build a trivia round in seconds.
            </p>
          </div>

          <ThemeToggle />
        </div>

        <QuestionForm />
      </div>

      <div className="mt-8 text-center text-sm text-muted-foreground">
        <p>💜 Inspired by my best friend</p>
        <p className="mt-1">
          © {new Date().getFullYear()} • Built to make every trivia night a
          little easier
        </p>
      </div>
    </div>
  );
}
