import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AuthForm from "./AuthForm";
import { SiteHeader } from "@/components/site/SiteHeader";
import { pageShell } from "@/components/site/styles";
import { isAuthConfigured, isGoogleConfigured } from "@/lib/server/auth";
import { getOptionalSessionUser } from "@/lib/server/session";
import { safeReturnPath } from "@/lib/safe-redirect";

export async function AuthPage({
  mode,
  searchParams,
}: {
  mode: "signup" | "login";
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeReturnPath(typeof params.next === "string" ? params.next : null);
  const user = await getOptionalSessionUser(await headers());
  if (user) redirect(`/auth/continue?next=${encodeURIComponent(next)}`);

  const error = typeof params.error === "string" ? params.error.slice(0, 64) : undefined;

  return (
    <div className={pageShell}>
      <SiteHeader user={null} />
      <main className="px-4 py-12 sm:py-16">
        <AuthForm
          mode={mode}
          next={next}
          authEnabled={isAuthConfigured()}
          googleEnabled={isAuthConfigured() && isGoogleConfigured()}
          oauthError={error}
        />
      </main>
    </div>
  );
}
