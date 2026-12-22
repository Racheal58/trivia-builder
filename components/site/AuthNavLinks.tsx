"use client";

import Link from "next/link";
import { useState } from "react";
import { getBuilderAuthHandler, type AuthMode } from "@/lib/decks/builder-bridge";
import { logOut } from "@/lib/auth-client";
import { navLink, primaryButton } from "./styles";

export function GuestAuthLinks() {
  function handleClick(mode: AuthMode) {
    return (e: React.MouseEvent<HTMLAnchorElement>) => {
      const builderHandler = getBuilderAuthHandler();
      if (!builderHandler) return;
      e.preventDefault();
      builderHandler(mode);
    };
  }

  return (
    <>
      <Link href="/login" onClick={handleClick("login")} className={navLink}>
        Log In
      </Link>
      <Link
        href="/signup"
        onClick={handleClick("signup")}
        className={`${primaryButton} px-3 py-2 sm:px-4`}
      >
        Sign Up for Free
      </Link>
    </>
  );
}

export function LogOutButton() {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        setPending(true);
        void logOut();
      }}
      className={navLink}
    >
      {pending ? "Logging out…" : "Log Out"}
    </button>
  );
}
