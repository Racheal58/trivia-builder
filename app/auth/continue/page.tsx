import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import UsernameForm from "@/components/auth/UsernameForm";
import { SiteHeader } from "@/components/site/SiteHeader";
import { pageShell } from "@/components/site/styles";
import { getOptionalSessionUser } from "@/lib/server/session";
import { safeReturnPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Choose a username" };

/**
 * Single landing point after any successful sign-up/login (email or Google).
 * Asks only for a username when the profile has none, then continues to the
 * deck the person was building, or My Decks for an ordinary sign-in.
 */
export default async function ContinuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeReturnPath(typeof params.next === "string" ? params.next : null);
  const user = await getOptionalSessionUser(await headers());

  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (user.username) redirect(next);

  return (
    <div className={pageShell}>
      <SiteHeader user={user} />
      <main className="px-4 py-12 sm:py-16">
        <UsernameForm next={next} />
      </main>
    </div>
  );
}
