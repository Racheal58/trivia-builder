import type { Metadata } from "next";
import { headers } from "next/headers";
import QuestionForm from "@/components/QuestionForm";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { pageShell } from "@/components/site/styles";
import { getOptionalSessionUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Builder" };

const ID = /^[a-zA-Z0-9-]{1,64}$/;
const pick = (value: string | string[] | undefined) =>
  typeof value === "string" && ID.test(value) ? value : null;

export default async function BuilderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [user, params] = await Promise.all([
    getOptionalSessionUser(await headers()),
    searchParams,
  ]);
  const transferId = pick(params.transfer);
  const deckId = pick(params.deck);

  return (
    <div className={`${pageShell} overflow-y-auto`}>
      <SiteHeader user={user} />
      <main className="mx-auto flex w-full max-w-7xl flex-col px-4 py-8">
        <QuestionForm
          // Remount when switching decks so no state leaks between them.
          key={`${user?.id ?? "guest"}:${deckId ?? ""}:${transferId ?? ""}`}
          user={user ? { id: user.id, username: user.username } : null}
          initialTransferId={transferId}
          initialDeckId={deckId}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
