export const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-purple-700 focus-visible:ring-offset-2 focus-visible:ring-offset-[#e6d7ff] dark:focus-visible:ring-purple-300 dark:focus-visible:ring-offset-[#110c20]";

export const primaryButton = `inline-flex items-center justify-center gap-2 rounded-xl bg-purple-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-purple-800 disabled:opacity-60 dark:bg-purple-500 dark:text-[#14111F] dark:hover:bg-purple-400 ${focusRing}`;

export const secondaryButton = `inline-flex items-center justify-center gap-2 rounded-xl border border-[#14111F]/20 bg-white px-4 py-2 text-sm font-semibold text-[#14111F] transition-colors hover:bg-[#f3ebff] disabled:opacity-60 dark:border-white/20 dark:bg-[#1a1724] dark:text-slate-100 dark:hover:bg-white/10 ${focusRing}`;

export const textLink = `rounded font-semibold text-purple-800 underline underline-offset-2 hover:text-purple-950 dark:text-purple-300 dark:hover:text-purple-200 ${focusRing}`;

export const navLink = `rounded-lg px-2 py-1.5 text-sm font-medium text-[#14111F] hover:bg-[#14111F]/5 dark:text-slate-200 dark:hover:bg-white/10 ${focusRing}`;

export const card =
  "rounded-2xl border border-[#14111F]/12 bg-white text-[#14111F] shadow-sm dark:border-white/10 dark:bg-[#110f17] dark:text-slate-100";

export const field = `h-11 w-full rounded-xl border border-[#14111F]/20 bg-[#f7f2ff] px-3 text-sm text-[#14111F] placeholder:text-slate-500 dark:border-white/15 dark:bg-[#1a1724] dark:text-white dark:placeholder:text-slate-400 ${focusRing}`;

export const pageShell =
  "min-h-screen bg-[#e6d7ff] text-[#14111F] transition-colors dark:bg-[#110c20] dark:text-slate-100";
