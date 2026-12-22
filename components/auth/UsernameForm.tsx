"use client";

import { useState } from "react";
import { validateUsername } from "@/lib/username";
import { card, field, primaryButton } from "@/components/site/styles";

export default function UsernameForm({ next }: { next: string }) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const check = validateUsername(username);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setError("");
    setPending(true);
    try {
      const res = await fetch("/api/profile/username", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: check.username }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok || data.code === "USERNAME_SET") {
        window.location.assign(next);
        return;
      }
      if (res.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent(next)}`);
        return;
      }
      setError(data.error ?? "We couldn't save your username. Please try again.");
    } catch {
      setError("We couldn't reach Trivs. Check your connection and try again.");
    }
    setPending(false);
  }

  return (
    <div className={`${card} mx-auto w-full max-w-md p-6 sm:p-8`}>
      <h1 className="text-2xl font-bold text-[#14111F] dark:text-white">Choose a username</h1>
      <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
        This is the name shown on your Trivs profile. You only need to do this once.
      </p>
      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="username" className="text-sm font-medium">
            Username
          </label>
          <input
            id="username"
            name="username"
            autoComplete="username"
            required
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={field}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className={`${primaryButton} h-11 w-full`}>
          {pending ? "Saving…" : "Continue"}
        </button>
      </form>
    </div>
  );
}
