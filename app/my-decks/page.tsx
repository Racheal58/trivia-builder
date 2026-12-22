import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import MyDecksList from "@/components/decks/MyDecksList";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { pageShell } from "@/components/site/styles";
import { getPool } from "@/lib/server/db";
import { listActiveDecks, type DeckSummary } from "@/lib/server/decks";
import { getOptionalSessionUser } from "@/lib/server/session";
import { MAX_ACTIVE_DECKS } from "@/lib/decks/snapshot";

export const metadata: Metadata = { title: "My Decks" };

export default async function MyDecksPage() {
  const user = await getOptionalSessionUser(await headers());
  if (!user) redirect("/login?next=%2Fmy-decks");
  if (!user.username) redirect("/auth/continue?next=%2Fmy-decks");

  let decks: DeckSummary[] | null = null;
  try {
    decks = await listActiveDecks(getPool(), user.id);
  } catch (err) {
    console.error("Failed to load decks:", err instanceof Error ? err.name : "unknown error");
  }

  return (
    <div className={pageShell}>
      <SiteHeader user={user} />
      <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <MyDecksList
          username={user.username}
          initialDecks={decks}
          limit={MAX_ACTIVE_DECKS}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
