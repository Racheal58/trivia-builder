import { APIError, betterAuth, type BetterAuthOptions } from "better-auth";
import type { Pool } from "pg";
import { getPool, isDatabaseConfigured } from "./db";
import { USERNAME_TAKEN_MESSAGE, validateUsername } from "@/lib/username";

export class AuthNotConfiguredError extends Error {
  constructor() {
    super("Accounts are not configured on this server.");
    this.name = "AuthNotConfiguredError";
  }
}

export function isAuthConfigured() {
  return Boolean(
    isDatabaseConfigured() &&
      process.env.BETTER_AUTH_SECRET &&
      process.env.BETTER_AUTH_URL,
  );
}

export function isGoogleConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );
}

/**
 * Better Auth endpoints Trivs does not offer: account settings, password
 * recovery, email verification, account linking and session management.
 */
export const DISABLED_AUTH_PATHS = [
  "/account-info",
  "/change-email",
  "/change-password",
  "/delete-user",
  "/delete-user/callback",
  "/get-access-token",
  "/link-social",
  "/list-accounts",
  "/list-sessions",
  "/refresh-token",
  "/request-password-reset",
  "/reset-password",
  "/reset-password/:token",
  "/revoke-other-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/send-verification-email",
  "/unlink-account",
  "/update-session",
  "/update-user",
  "/verify-email",
  "/verify-password",
];

export async function isUsernameTaken(
  db: Pick<Pool, "query">,
  username: string,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `SELECT 1 FROM "user" WHERE lower("username") = lower($1) LIMIT 1`,
    [username],
  );
  return (rowCount ?? 0) > 0;
}

export function createAuth(pool: Pool) {
  const google = isGoogleConfigured()
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID as string,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
          prompt: "select_account" as const,
        },
      }
    : undefined;

  return betterAuth({
    appName: "Trivs",
    database: pool,
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      requireEmailVerification: false,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    socialProviders: google,
    account: {
      // Never merge a Google identity into an existing email/password profile.
      accountLinking: { enabled: false },
    },
    user: {
      additionalFields: {
        username: { type: "string", required: false, input: true },
      },
    },
    disabledPaths: DISABLED_AUTH_PATHS,
    rateLimit: {
      enabled: process.env.NODE_ENV === "production",
      storage: "database",
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            if (ctx?.path === "/sign-up/email") {
              const result = validateUsername(user.username);
              if (!result.ok) {
                throw new APIError("BAD_REQUEST", {
                  code: "INVALID_USERNAME",
                  message: result.error,
                });
              }
              if (await isUsernameTaken(pool, result.username)) {
                throw new APIError("UNPROCESSABLE_ENTITY", {
                  code: "USERNAME_TAKEN",
                  message: USERNAME_TAKEN_MESSAGE,
                });
              }
              return {
                data: { ...user, username: result.username, name: result.username },
              };
            }
            // Social sign-ups start without a username; the person chooses one next.
            return { data: { ...user, username: null } };
          },
        },
      },
    },
  } satisfies BetterAuthOptions);
}

export type TrivsAuth = ReturnType<typeof createAuth>;

declare global {
  var __trivsAuth: TrivsAuth | undefined;
}

export function getAuth(): TrivsAuth {
  if (!isAuthConfigured()) throw new AuthNotConfiguredError();
  globalThis.__trivsAuth ??= createAuth(getPool());
  return globalThis.__trivsAuth;
}
