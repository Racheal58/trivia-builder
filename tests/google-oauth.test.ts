/**
 * Google sign-in through the real Better Auth routes, with a TEST DOUBLE for
 * Google's token endpoint (https://oauth2.googleapis.com/token). No real Google
 * credentials or network calls are involved. A live check with a real Google
 * client is still required before release.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as authRoute from "@/app/api/auth/[...all]/route";
import * as decksRoute from "@/app/api/decks/route";
import * as usernameRoute from "@/app/api/profile/username/route";
import { getPool } from "@/lib/server/db";
import { BASE, makeSnapshot, mergeCookies, request, unique } from "./helpers";

const b64url = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

function fakeIdToken(claims: { sub: string; email: string; name: string }) {
  const now = Math.floor(Date.now() / 1000);
  return [
    b64url({ alg: "RS256", typ: "JWT", kid: "test-double" }),
    b64url({
      iss: "https://accounts.google.com",
      aud: process.env.GOOGLE_CLIENT_ID,
      email_verified: true,
      picture: "https://example.test/avatar.png",
      iat: now,
      exp: now + 3600,
      ...claims,
    }),
    "test-double-signature",
  ].join(".");
}

let googleIdentity: { sub: string; email: string; name: string };
const realFetch = globalThis.fetch;

beforeEach(() => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      return Response.json({
        access_token: "test-access-token",
        id_token: fakeIdToken(googleIdentity),
        expires_in: 3600,
        token_type: "Bearer",
        scope: "openid email profile",
      });
    }
    return realFetch(input, init);
  });
});

afterEach(() => vi.restoreAllMocks());

afterAll(async () => {
  await getPool().end();
  globalThis.__trivsPgPool = undefined;
  globalThis.__trivsAuth = undefined;
});

const next = `/builder?transfer=${crypto.randomUUID()}`;
const callbackURL = `/auth/continue?next=${encodeURIComponent(next)}`;
const errorCallbackURL = `/signup?next=${encodeURIComponent(next)}`;

async function startGoogle() {
  const res = await authRoute.POST(
    request("/api/auth/sign-in/social", {
      method: "POST",
      body: { provider: "google", callbackURL, errorCallbackURL },
    }),
  );
  expect(res.status).toBe(200);
  const { url } = await res.json();
  const authUrl = new URL(url);
  expect(authUrl.origin).toBe("https://accounts.google.com");
  expect(authUrl.searchParams.get("redirect_uri")).toBe(`${BASE}/api/auth/callback/google`);
  // Deck contents never travel through the OAuth URLs.
  expect(url).not.toContain("Essence");
  return { state: authUrl.searchParams.get("state")!, cookie: mergeCookies("", res) };
}

async function finishGoogle(query: string, cookie: string) {
  const res = await authRoute.GET(request(`/api/auth/callback/google?${query}`, { cookie, origin: null }));
  return { res, location: res.headers.get("location") ?? "", cookie: mergeCookies(cookie, res) };
}

async function googleSignIn() {
  const { state, cookie } = await startGoogle();
  return finishGoogle(`code=test-code&state=${encodeURIComponent(state)}`, cookie);
}

const session = async (cookie: string) =>
  (await authRoute.GET(request("/api/auth/get-session", { cookie }))).json();

const chooseUsername = (cookie: string, username: string) =>
  usernameRoute.POST(request("/api/profile/username", { method: "POST", cookie, body: { username } }));

describe("Continue with Google (test double)", () => {
  it("first sign-in asks only for a username, then returns to the deck; returning users skip it", async () => {
    googleIdentity = { sub: unique("g-sub-"), email: `${unique("g")}@gmail.test`, name: "Google Display Name" };

    const first = await googleSignIn();
    expect(first.res.status).toBe(302);
    expect(first.location).toContain(callbackURL);
    const s1 = await session(first.cookie);
    expect(s1.user.email).toBe(googleIdentity.email);
    // No silent substitution of the Google display name.
    expect(s1.user.username).toBeNull();

    // Saving is blocked until the profile has a username (deck stays on the client).
    const blocked = await decksRoute.POST(
      request("/api/decks", { method: "POST", cookie: first.cookie, body: { snapshot: makeSnapshot(), clientKey: crypto.randomUUID() } }),
    );
    expect(blocked.status).toBe(403);
    expect((await blocked.json()).code).toBe("PROFILE_INCOMPLETE");

    // Conflict is reported clearly and can be retried.
    const taken = unique("TakenG_");
    await authRoute.POST(
      request("/api/auth/sign-up/email", {
        method: "POST",
        body: { username: taken, name: taken, email: `${taken.toLowerCase()}@example.test`, password: "correct-horse-1" },
      }),
    );
    const conflict = await chooseUsername(first.cookie, taken.toLowerCase());
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).code).toBe("USERNAME_TAKEN");
    expect((await chooseUsername(first.cookie, "x")).status).toBe(400);

    const chosen = unique("GoogleHost_");
    expect((await chooseUsername(first.cookie, chosen)).status).toBe(200);
    expect((await chooseUsername(first.cookie, unique("Again_"))).status).toBe(409);
    expect((await session(first.cookie)).user.username).toBe(chosen);

    // Saving now works.
    const saved = await decksRoute.POST(
      request("/api/decks", { method: "POST", cookie: first.cookie, body: { snapshot: makeSnapshot(), clientKey: crypto.randomUUID() } }),
    );
    expect(saved.status).toBe(201);

    // Returning Google user: same profile, username kept, no second registration.
    const again = await googleSignIn();
    const s2 = await session(again.cookie);
    expect(s2.user.id).toBe(s1.user.id);
    expect(s2.user.username).toBe(chosen);
    const { rows } = await getPool().query(`SELECT count(*)::int AS n FROM "user" WHERE "email" = $1`, [googleIdentity.email]);
    expect(rows[0].n).toBe(1);
  });

  it("never merges Google into an existing email/password profile with the same email", async () => {
    const name = unique("Pw_");
    const email = `${name.toLowerCase()}@example.test`;
    await authRoute.POST(
      request("/api/auth/sign-up/email", { method: "POST", body: { username: name, name, email, password: "correct-horse-1" } }),
    );
    googleIdentity = { sub: unique("g-collide-"), email, name: "Someone Else" };

    const result = await googleSignIn();
    expect(result.res.status).toBe(302);
    const location = new URL(result.location, BASE);
    expect(location.pathname).toBe("/signup");
    expect(location.searchParams.get("error")).toBe("account_not_linked");
    expect(location.searchParams.get("next")).toBe(next);
    expect(result.cookie).not.toContain("session_token");

    const { rows } = await getPool().query(
      `SELECT a."providerId" FROM "account" a JOIN "user" u ON u."id" = a."userId" WHERE u."email" = $1`,
      [email],
    );
    expect(rows.map((r) => r.providerId)).toEqual(["credential"]);
  });

  it("cancellation at Google returns to the auth page with the deck reference intact", async () => {
    const { state, cookie } = await startGoogle();
    const result = await finishGoogle(`error=access_denied&state=${encodeURIComponent(state)}`, cookie);
    const location = new URL(result.location, BASE);
    expect(location.pathname).toBe("/signup");
    expect(location.searchParams.get("error")).toBe("access_denied");
    expect(location.searchParams.get("next")).toBe(next);
    expect(result.cookie).not.toContain("session_token");
  });
});
