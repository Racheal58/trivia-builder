"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient, authErrorMessage, oauthErrorMessage } from "@/lib/auth-client";
import { validateUsername } from "@/lib/username";
import { card, field, primaryButton, secondaryButton, textLink } from "@/components/site/styles";

interface AuthFormProps {
  mode: "signup" | "login";
  next: string;
  authEnabled: boolean;
  googleEnabled: boolean;
  oauthError?: string;
}

export default function AuthForm({ mode, next, authEnabled, googleEnabled, oauthError }: AuthFormProps) {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(oauthErrorMessage(oauthError));
  const [pending, setPending] = useState(false);

  const isSignup = mode === "signup";
  const continueUrl = `/auth/continue?next=${encodeURIComponent(next)}`;
  const fromBuilder = next.startsWith("/builder");
  const backHref = next.includes("transfer=") ? next : fromBuilder ? "/builder" : "/";
  const otherHref = `/${isSignup ? "login" : "signup"}?next=${encodeURIComponent(next)}`;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError("");

    if (isSignup) {
      const check = validateUsername(username);
      if (!check.ok) {
        setError(check.error);
        return;
      }
    }

    setPending(true);
    try {
      const result = isSignup
        ? await authClient.signUp.email({
            email: email.trim(),
            password,
            name: username.trim(),
            username: username.trim(),
          })
        : await authClient.signIn.email({ email: email.trim(), password });

      if (result.error) {
        setError(authErrorMessage(result.error));
        setPending(false);
        return;
      }
      window.location.assign(continueUrl);
    } catch {
      setError("We couldn't reach Trivs. Check your connection and try again.");
      setPending(false);
    }
  }

  async function handleGoogle() {
    if (pending) return;
    setError("");
    setPending(true);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: continueUrl,
        errorCallbackURL: `/${mode}?next=${encodeURIComponent(next)}`,
      });
      if (result.error) {
        setError(authErrorMessage(result.error, "Google sign-in isn't available right now."));
        setPending(false);
      }
    } catch {
      setError("Google sign-in isn't available right now.");
      setPending(false);
    }
  }

  return (
    <div className={`${card} mx-auto w-full max-w-md p-6 sm:p-8`}>
      <h1 className="text-2xl font-bold text-[#14111F] dark:text-white">
        {isSignup ? "Sign up for Trivs" : "Log in to Trivs"}
      </h1>
      <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
        {fromBuilder
          ? "Your deck will be waiting for you in the builder."
          : isSignup
            ? "Save up to three decks to your profile."
            : "Pick up where you left off."}
      </p>

      {!authEnabled ? (
        <p role="status" className="mt-6 rounded-xl bg-[#f3ebff] p-4 text-sm text-[#14111F] dark:bg-white/5 dark:text-slate-200">
          Accounts aren&apos;t available right now. You can still build, download and play as a guest.
        </p>
      ) : (
        <>
          {googleEnabled && (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={pending}
                className={`${secondaryButton} mt-6 h-11 w-full`}
              >
                Continue with Google
              </button>
              <div className="my-5 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                <span className="h-px flex-1 bg-[#14111F]/15 dark:bg-white/15" />
                or use email
                <span className="h-px flex-1 bg-[#14111F]/15 dark:bg-white/15" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className={`space-y-4 ${googleEnabled ? "" : "mt-6"}`} noValidate>
            {isSignup && (
              <div className="space-y-1.5">
                <label htmlFor="username" className="text-sm font-medium">
                  Username
                </label>
                <input
                  id="username"
                  name="username"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className={field}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-sm font-medium">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={field}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="password" className="text-sm font-medium">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={isSignup ? "new-password" : "current-password"}
                required
                minLength={isSignup ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={isSignup ? "password-hint" : undefined}
                className={field}
              />
              {isSignup && (
                <p id="password-hint" className="text-xs text-slate-600 dark:text-slate-400">
                  At least 8 characters.
                </p>
              )}
            </div>

            {error && (
              <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                {error}
              </p>
            )}

            <button type="submit" disabled={pending} className={`${primaryButton} h-11 w-full`}>
              {pending ? "Please wait…" : isSignup ? "Sign Up" : "Log In"}
            </button>
          </form>
        </>
      )}

      <div className="mt-6 flex flex-wrap justify-between gap-3 text-sm">
        <Link href={backHref} className={textLink}>
          {fromBuilder ? "Back to your deck" : "Back home"}
        </Link>
        {authEnabled && (
          <Link href={otherHref} className={textLink}>
            {isSignup ? "Already have an account? Log in" : "New here? Sign up"}
          </Link>
        )}
      </div>
    </div>
  );
}
