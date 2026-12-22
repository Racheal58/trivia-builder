import type { DeckSnapshot } from "@/lib/decks/snapshot";

export const BASE = "http://localhost:3000";

let counter = 0;
export const unique = (prefix: string) =>
  `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

export function request(
  path: string,
  { method = "GET", body, cookie, origin = BASE }: {
    method?: string;
    body?: unknown;
    cookie?: string;
    origin?: string | null;
  } = {},
) {
  const headers = new Headers();
  if (body !== undefined) headers.set("content-type", "application/json");
  if (origin) headers.set("origin", origin);
  if (cookie) headers.set("cookie", cookie);
  return new Request(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Merges Set-Cookie headers into a Cookie header value. */
export function mergeCookies(existing: string, response: Response) {
  const jar = new Map<string, string>();
  for (const part of existing.split(/;\s*/).filter(Boolean)) {
    const [name, ...rest] = part.split("=");
    jar.set(name, rest.join("="));
  }
  for (const header of response.headers.getSetCookie()) {
    const [pair, ...attrs] = header.split(/;\s*/);
    const [name, ...rest] = pair.split("=");
    const value = rest.join("=");
    const expired = attrs.some((a) => /^max-age=0$/i.test(a)) || value === "";
    if (expired) jar.delete(name);
    else jar.set(name, value);
  }
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
}

export function makeSnapshot(overrides: Partial<DeckSnapshot> = {}): DeckSnapshot {
  return {
    version: 1,
    title: "Trivia Deck",
    activeRoundId: "round-1",
    rounds: [
      {
        id: "round-1",
        name: "Round 1",
        categories: ["Music"],
        questions: [
          {
            id: "q-1",
            prompt: "Who sang 'Essence'?",
            type: "multiple_choice",
            options: [
              { id: "o-1", text: "Wizkid" },
              { id: "o-2", text: "Davido" },
            ],
            correctOptionId: "o-1",
            acceptedAnswers: [],
            source: "manual",
            points: 10,
            order: 0,
          },
        ],
      },
    ],
    editor: {
      sourceTab: "opentdb",
      selectedCategories: [],
      difficulty: "",
      amount: "",
      type: "",
      searchQuery: "",
    },
    ...overrides,
  };
}

/** Two different rounds, active on round two — the brief's transfer scenario. */
export function twoRoundSnapshot(): DeckSnapshot {
  const base = makeSnapshot();
  return {
    ...base,
    activeRoundId: "round-2",
    rounds: [
      base.rounds[0],
      {
        id: "round-2",
        name: "Round 2",
        categories: ["Science & Nature"],
        questions: [
          {
            id: "q-2",
            prompt: "Water boils at 100°C at sea level.",
            type: "true_false",
            options: [
              { id: "t", text: "True" },
              { id: "f", text: "False" },
            ],
            correctOptionId: "t",
            acceptedAnswers: [],
            source: "opentdb",
            points: 10,
            order: 0,
          },
          {
            id: "q-3",
            prompt: "Name the capital of Nigeria",
            type: "multiple_choice",
            options: [
              { id: "a", text: "Lagos" },
              { id: "b", text: "Abuja" },
              { id: "c", text: "Kano" },
            ],
            correctOptionId: "b",
            acceptedAnswers: [],
            explanation: "Abuja replaced Lagos in 1991.",
            source: "ai",
            points: 10,
            order: 1,
          },
        ],
      },
    ],
    editor: {
      sourceTab: "manual",
      selectedCategories: ["17"],
      difficulty: "hard",
      amount: 3,
      type: "multiple",
      searchQuery: "capital",
    },
  };
}
