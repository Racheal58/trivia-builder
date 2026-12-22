const ALLOWED_PATHS = ["/builder", "/my-decks"];

/**
 * Returns a same-origin, allow-listed path or the fallback.
 * Rejects absolute URLs, protocol-relative URLs, backslashes and control characters.
 */
export function safeReturnPath(
  raw: string | null | undefined,
  fallback = "/my-decks",
): string {
  if (!raw || typeof raw !== "string" || raw.length > 512) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return fallback;
  }
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;

  let url: URL;
  try {
    url = new URL(raw, "http://trivs.local");
  } catch {
    return fallback;
  }
  if (url.origin !== "http://trivs.local") return fallback;
  if (!ALLOWED_PATHS.includes(url.pathname)) return fallback;

  const params = new URLSearchParams();
  for (const key of ["transfer", "deck"]) {
    const value = url.searchParams.get(key);
    if (value && /^[a-zA-Z0-9-]{1,64}$/.test(value)) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${url.pathname}?${query}` : url.pathname;
}
