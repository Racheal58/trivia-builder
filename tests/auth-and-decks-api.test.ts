import { afterAll, describe, expect, it } from "vitest";
import * as authRoute from "@/app/api/auth/[...all]/route";
import * as decksRoute from "@/app/api/decks/route";
import * as deckRoute from "@/app/api/decks/[id]/route";
import * as archiveRoute from "@/app/api/decks/[id]/archive/route";
import { getPool } from "@/lib/server/db";
import { claimAuthTransfer, prepareAuthTransfer } from "@/lib/decks/transfer";
import { makeSnapshot, mergeCookies, request, twoRoundSnapshot, unique } from "./helpers";

const params = (id: string) => ({ params: Promise.resolve({ id }) });

async function signUp(username: string, email = `${username.toLowerCase()}@example.test`, password = "correct-horse-1") {
  const res = await authRoute.POST(
    request("/api/auth/sign-up/email", { method: "POST", body: { username, name: username, email, password } }),
  );
  return { res, cookie: mergeCookies("", res), body: await res.clone().json().catch(() => ({})) };
}

async function logIn(email: string, password = "correct-horse-1") {
  const res = await authRoute.POST(
    request("/api/auth/sign-in/email", { method: "POST", body: { email, password } }),
  );
  return { res, cookie: mergeCookies("", res) };
}

async function getSession(cookie: string) {
  const res = await authRoute.GET(request("/api/auth/get-session", { cookie }));
  return res.json();
}

const createDeck = (cookie: string, body: object) =>
  decksRoute.POST(request("/api/decks", { method: "POST", cookie, body }));
const listDecks = async (cookie: string) => (await decksRoute.GET(request("/api/decks", { cookie }))).json();

afterAll(async () => {
  await getPool().end();
  globalThis.__trivsPgPool = undefined;
  globalThis.__trivsAuth = undefined;
});

describe("email sign-up and login", () => {
  it("creates a profile with exactly username/email/password and signs in immediately", async () => {
    const username = unique("Host_");
    const { res, cookie } = await signUp(username);
    expect(res.status).toBe(200);
    expect(cookie).toContain("better-auth.session_token=");
    const session = await getSession(cookie);
    expect(session.user.username).toBe(username);
    expect(session.user.name).toBe(username);
    expect(session.user.emailVerified).toBe(false);

    // New accounts start with zero decks.
    const list = await listDecks(cookie);
    expect(list).toMatchObject({ decks: [], limit: 3, username });
  });

  it("validates usernames on the server and reports conflicts case-insensitively", async () => {
    const bad = await signUp("a b", `${unique("bad")}@example.test`);
    expect(bad.res.status).toBe(400);
    expect(bad.body.code).toBe("INVALID_USERNAME");

    const name = unique("Taken_");
    await signUp(name);
    const clash = await signUp(name.toUpperCase(), `${unique("other")}@example.test`);
    expect(clash.res.status).toBe(422);
    expect(clash.body.code).toBe("USERNAME_TAKEN");
    expect(clash.cookie).toBe("");
  });

  it("rejects duplicate emails, wrong passwords and username-based login", async () => {
    const name = unique("Dup_");
    const email = `${name.toLowerCase()}@example.test`;
    await signUp(name, email);
    const again = await signUp(unique("Dup2_"), email);
    expect(again.res.status).toBe(422);

    expect((await logIn(email, "wrong-password-9")).res.status).toBe(401);
    expect((await logIn(name)).res.status).toBe(400);
    expect((await logIn(email)).res.status).toBe(200);
  });

  it("does not expose password recovery, verification, account settings or linking", async () => {
    const { cookie } = await signUp(unique("NoSettings_"));
    for (const path of ["/update-user", "/request-password-reset", "/send-verification-email", "/link-social", "/change-password"]) {
      const res = await authRoute.POST(request(`/api/auth${path}`, { method: "POST", cookie, body: {} }));
      expect(res.status, path).toBe(404);
    }
  });

  it("logout invalidates the session server-side", async () => {
    const { cookie } = await signUp(unique("Bye_"));
    const out = await authRoute.POST(request("/api/auth/sign-out", { method: "POST", cookie, body: {} }));
    expect(out.status).toBe(200);
    // Even replaying the old cookie no longer works.
    expect(await getSession(cookie)).toBeNull();
    expect((await decksRoute.GET(request("/api/decks", { cookie }))).status).toBe(401);
  });
});

describe("guest → account transfer journey (server half)", () => {
  it("saves the transferred two-round deck exactly once with identical content", async () => {
    // 1. Guest builds two rounds and starts sign-up from round two.
    const storage = new Map<string, string>();
    const tab = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
      removeItem: (k: string) => void storage.delete(k),
    };
    const snapshot = twoRoundSnapshot();
    const prepared = prepareAuthTransfer({ snapshot, deckId: null }, tab);
    if (!prepared.ok) throw new Error("prepare failed");

    // 2. Sign up, return to the builder, claim and auto-save once.
    const { cookie } = await signUp(unique("Transfer_"));
    const session = await getSession(cookie);
    const transfer = claimAuthTransfer(prepared.transferId, session.user.id, tab)!;
    const body = { snapshot: transfer.snapshot, clientKey: transfer.transferId };

    // Repeated callbacks / StrictMode double effects / retries.
    const responses = await Promise.all([createDeck(cookie, body), createDeck(cookie, body), createDeck(cookie, body)]);
    const ids = new Set(await Promise.all(responses.map(async (r) => (await r.json()).deck.id)));
    expect(ids.size).toBe(1);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 200, 201]);

    const list = await listDecks(cookie);
    expect(list.decks).toHaveLength(1);
    expect(list.decks[0]).toMatchObject({ roundCount: 2, questionCount: 3 });

    // 3. Exact content, answers, order and active round survive.
    const [id] = [...ids];
    const loaded = await (await deckRoute.GET(request(`/api/decks/${id}`, { cookie }), params(id))).json();
    expect(loaded.deck.snapshot).toEqual(snapshot);
    expect(loaded.deck.snapshot.activeRoundId).toBe("round-2");
    expect(loaded.deck.snapshot.rounds[1].questions[1].correctOptionId).toBe("b");

    // 4. Only an explicit Save Draft (PUT) changes it; logging out and back in resumes it.
    const edited = structuredClone(snapshot);
    edited.rounds[1].questions[0].prompt = "Edited after transfer";
    const put = await deckRoute.PUT(request(`/api/decks/${id}`, { method: "PUT", cookie, body: { snapshot: edited } }), params(id));
    expect(put.status).toBe(200);

    await authRoute.POST(request("/api/auth/sign-out", { method: "POST", cookie, body: {} }));
    const relogin = await logIn(session.user.email);
    const resumed = await (await deckRoute.GET(request(`/api/decks/${id}`, { cookie: relogin.cookie }), params(id))).json();
    expect(resumed.deck.snapshot.rounds[1].questions[0].prompt).toBe("Edited after transfer");
    expect((await listDecks(relogin.cookie)).decks).toHaveLength(1);
  });

  it("guest logging into a full profile: 409 with the deck list, cancel keeps data, explicit archive then saves", async () => {
    const name = unique("Full_");
    const { cookie } = await signUp(name);
    const first = await (await createDeck(cookie, { snapshot: makeSnapshot({ title: "One" }), clientKey: crypto.randomUUID() })).json();
    await createDeck(cookie, { snapshot: makeSnapshot({ title: "Two" }), clientKey: crypto.randomUUID() });
    await createDeck(cookie, { snapshot: makeSnapshot({ title: "Three" }), clientKey: crypto.randomUUID() });

    // Later login from a guest builder session.
    const relogin = await logIn(`${name.toLowerCase()}@example.test`);
    const incoming = { snapshot: twoRoundSnapshot(), clientKey: crypto.randomUUID() };
    const full = await createDeck(relogin.cookie, incoming);
    expect(full.status).toBe(409);
    const fullBody = await full.json();
    expect(fullBody.code).toBe("DECK_LIMIT");
    expect(fullBody.error).toBe("You have three saved decks. Archive one to save this deck.");
    expect(fullBody.decks).toHaveLength(3);

    // Cancel = no request. Nothing changed.
    expect((await listDecks(relogin.cookie)).decks).toHaveLength(3);

    const saved = await createDeck(relogin.cookie, { ...incoming, archiveDeckId: first.deck.id });
    expect(saved.status).toBe(201);
    const titles = (await listDecks(relogin.cookie)).decks.map((d: { title: string }) => d.title).sort();
    expect(titles).toEqual(["Three", "Trivia Deck", "Two"]);
  });
});

describe("access control", () => {
  it("rejects guests on every private endpoint", async () => {
    const id = crypto.randomUUID();
    expect((await decksRoute.GET(request("/api/decks"))).status).toBe(401);
    expect((await createDeck("", { snapshot: makeSnapshot(), clientKey: id })).status).toBe(401);
    expect((await deckRoute.GET(request(`/api/decks/${id}`), params(id))).status).toBe(401);
    expect((await deckRoute.PUT(request(`/api/decks/${id}`, { method: "PUT", body: { snapshot: makeSnapshot() } }), params(id))).status).toBe(401);
    expect((await archiveRoute.POST(request(`/api/decks/${id}/archive`, { method: "POST" }), params(id))).status).toBe(401);
  });

  it("blocks cross-account access even with a valid deck ID", async () => {
    const alice = await signUp(unique("Alice_"));
    const mallory = await signUp(unique("Mallory_"));
    const { deck } = await (await createDeck(alice.cookie, { snapshot: makeSnapshot({ title: "Secret" }), clientKey: crypto.randomUUID() })).json();

    expect((await deckRoute.GET(request(`/api/decks/${deck.id}`, { cookie: mallory.cookie }), params(deck.id))).status).toBe(404);
    expect(
      (await deckRoute.PUT(request(`/api/decks/${deck.id}`, { method: "PUT", cookie: mallory.cookie, body: { snapshot: makeSnapshot() } }), params(deck.id))).status,
    ).toBe(404);
    expect((await archiveRoute.POST(request(`/api/decks/${deck.id}/archive`, { method: "POST", cookie: mallory.cookie }), params(deck.id))).status).toBe(404);
    expect((await listDecks(mallory.cookie)).decks).toEqual([]);

    // Submitted owner IDs are ignored; ownership comes from the session.
    const sneaky = await createDeck(mallory.cookie, {
      snapshot: makeSnapshot(),
      clientKey: crypto.randomUUID(),
      ownerId: (await getSession(alice.cookie)).user.id,
    });
    expect(sneaky.status).toBe(201);
    expect((await listDecks(alice.cookie)).decks).toHaveLength(1);
  });

  it("rejects cross-origin writes and invalid deck data", async () => {
    const { cookie } = await signUp(unique("Origin_"));
    const evil = await decksRoute.POST(
      request("/api/decks", { method: "POST", cookie, origin: "https://evil.example", body: { snapshot: makeSnapshot(), clientKey: crypto.randomUUID() } }),
    );
    expect(evil.status).toBe(403);
    const invalid = await createDeck(cookie, { snapshot: { version: 1, rounds: [] }, clientKey: crypto.randomUUID() });
    expect(invalid.status).toBe(400);
  });

  it("never returns archived decks from active endpoints", async () => {
    const { cookie } = await signUp(unique("Archive_"));
    const { deck } = await (await createDeck(cookie, { snapshot: makeSnapshot(), clientKey: crypto.randomUUID() })).json();
    expect((await archiveRoute.POST(request(`/api/decks/${deck.id}/archive`, { method: "POST", cookie }), params(deck.id))).status).toBe(200);
    expect((await listDecks(cookie)).decks).toEqual([]);
    expect((await deckRoute.GET(request(`/api/decks/${deck.id}`, { cookie }), params(deck.id))).status).toBe(404);
    const { rows } = await getPool().query(`SELECT "status" FROM "trivs_deck" WHERE "id" = $1`, [deck.id]);
    expect(rows[0].status).toBe("archived");
  });
});
