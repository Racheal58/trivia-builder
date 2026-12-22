import Link from "next/link";
import { headers } from "next/headers";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { pageShell, primaryButton } from "@/components/site/styles";
import { getOptionalSessionUser } from "@/lib/server/session";

const STEPS = [
  {
    title: "Build your rounds",
    body: "Add as many rounds as your night needs, with up to ten questions in each. Pick categories and set the difficulty for each round where the source supports it.",
  },
  {
    title: "Mix your questions",
    body: "Pull from international trivia, let AI draft a round, upload an old deck or write your own questions about the people in the room.",
  },
  {
    title: "Host or download",
    body: "Run the game live from your screen, or download it as a PowerPoint or PDF to use later.",
  },
];

const SOURCES: { name: string; body: string; comingSoon?: boolean }[] = [
  {
    name: "Nigerian question bank",
    body: "Questions rooted in Nigerian music, history, culture and everyday life.",
    comingSoon: true,
  },
  {
    name: "International trivia",
    body: "Choose a topic and difficulty for a mix of global questions from OpenTDB.",
  },
  {
    name: "Write your own",
    body: "Add birthday memories, family stories or questions about a special event.",
  },
  {
    name: "AI generator",
    body: "Give AI a topic or prompt to draft questions for your game.",
  },
  {
    name: "Upload a file",
    body: "Bring in questions from an existing CSV, PDF or PowerPoint deck.",
  },
];

export default async function Home() {
  const user = await getOptionalSessionUser(await headers());

  return (
    <div className={pageShell}>
      <SiteHeader user={user} />

      <main>
        <section className="mx-auto max-w-3xl px-4 pt-16 pb-20 text-center sm:px-6 sm:pt-24 sm:pb-28">
          <h1 className="text-4xl leading-tight font-bold tracking-tight text-[#14111F] sm:text-6xl dark:text-white">
            Your people. Your questions. Your trivia night.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-[#2b2540] dark:text-slate-300">
            Mix Nigerian favourites, global trivia and the inside jokes only your
            friends will get. Build a deck in rounds, then host live or download it
            for later.
          </p>
          <div className="mt-10">
            <Link href="/builder" className={`${primaryButton} px-7 py-3.5 text-base`}>
              Create a Trivia Deck
            </Link>
          </div>
          <p className="mt-4 text-sm text-[#3b3452] dark:text-slate-400">
            No account needed to build, download or play.
          </p>
        </section>

        <section
          id="how-it-works"
          aria-labelledby="how-it-works-title"
          className="scroll-mt-6 border-t border-[#14111F]/10 bg-white/50 py-16 sm:py-20 dark:border-white/10 dark:bg-white/[0.03]"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <h2
              id="how-it-works-title"
              className="text-3xl font-bold tracking-tight text-[#14111F] dark:text-white"
            >
              How It Works
            </h2>
            <ol className="mt-10 grid gap-10 sm:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-700 text-sm font-bold text-white dark:bg-purple-400 dark:text-[#14111F]">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-[#14111F] dark:text-white">
                    {step.title}
                  </h3>
                  <p className="mt-2 leading-relaxed text-[#2b2540] dark:text-slate-300">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="question-sources"
          aria-labelledby="question-sources-title"
          className="scroll-mt-6 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <h2
              id="question-sources-title"
              className="text-3xl font-bold tracking-tight text-[#14111F] dark:text-white"
            >
              Question Sources
            </h2>
            <p className="mt-3 max-w-2xl text-[#2b2540] dark:text-slate-300">
              Use one source or mix several in the same deck.
            </p>
            <dl className="mt-10 divide-y divide-[#14111F]/10 border-y border-[#14111F]/10 dark:divide-white/10 dark:border-white/10">
              {SOURCES.map((source) => (
                <div key={source.name} className="grid gap-1 py-5 sm:grid-cols-3 sm:gap-6">
                  <dt className="flex flex-wrap items-center gap-2 font-semibold text-[#14111F] dark:text-white">
                    {source.name}
                    {source.comingSoon && (
                      <span className="rounded-full border border-purple-700/40 px-2 py-0.5 text-xs font-medium text-purple-800 dark:border-purple-300/40 dark:text-purple-200">
                        Coming soon
                      </span>
                    )}
                  </dt>
                  <dd className="leading-relaxed text-[#2b2540] sm:col-span-2 dark:text-slate-300">
                    {source.body}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
