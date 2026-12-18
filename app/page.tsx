import QuestionForm from "@/components/QuestionForm";
import { ThemeToggle } from "@/components/theme-toggle";
import { Trophy } from "lucide-react";

const FEEDBACK_FORM_URL = process.env.NEXT_PUBLIC_FEEDBACK_FORM_URL;

export default function Home() {
  return (
    <div className="min-h-screen overflow-y-auto bg-[#e6d7ff] text-[#14111F] transition-colors dark:bg-[#110c20] dark:text-slate-100">
      <header className="border-b border-[#14111F]/15 bg-[#e6d7ff] dark:border-white/10 dark:bg-[#171126]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div>
            <h3 className="flex items-center gap-2 text-xl font-bold text-indigo-600 dark:text-purple-400 sm:text-3xl">
              <Trophy className="text-yellow-500" />
              Trivia
            </h3>

            <p className="mt-2 text-[#14111F] dark:text-slate-300">
              Build a trivia round in seconds.
            </p>
          </div>

          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-col px-4 py-8">
        <QuestionForm />

        <footer className="mt-8 text-center text-sm text-[#14111F] dark:text-slate-400">
          <p>💜 Inspired by my best friend</p>
          <p className="mt-1">
            © {new Date().getFullYear()} • Built to make every trivia night a
            little easier
          </p>
          <p className="mt-2">
            <a
              href={FEEDBACK_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-700 underline underline-offset-4 transition hover:text-indigo-900 dark:text-purple-300 dark:hover:text-purple-200"
            >
              Share feedback
            </a>
          </p>
        </footer>
      </main>
    </div>
  );
}
