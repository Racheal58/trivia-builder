import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import type { SessionUser } from "@/lib/server/session";
import { GuestAuthLinks, LogOutButton } from "./AuthNavLinks";
import { focusRing, navLink } from "./styles";

export function SiteHeader({ user }: { user: SessionUser | null }) {
  return (
    <header className="border-b border-[#14111F]/15 bg-[#e6d7ff] dark:border-white/10 dark:bg-[#171126]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className={`mr-auto rounded-lg text-2xl font-bold tracking-tight text-purple-800 sm:mr-0 sm:text-3xl dark:text-purple-300 ${focusRing}`}
        >
          Trivs
        </Link>

        <nav
          aria-label="Homepage sections"
          className="order-last flex w-full items-center gap-1 sm:order-none sm:mr-auto sm:w-auto"
        >
          <Link href="/#how-it-works" className={navLink}>
            How It Works
          </Link>
          <Link href="/#question-sources" className={navLink}>
            Question Sources
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {user ? (
            <>
              <Link href="/builder" className={navLink}>
                Builder
              </Link>
              <Link href="/my-decks" className={navLink}>
                My Decks
              </Link>
              <LogOutButton />
            </>
          ) : (
            <GuestAuthLinks />
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-12 max-w-7xl px-4 pb-8 text-center text-sm text-[#14111F] dark:text-slate-400">
      <p>💜 Inspired by my best friend</p>
      <p className="mt-1">
        © {new Date().getFullYear()} • Built to make every trivia night a little easier
      </p>
    </footer>
  );
}
