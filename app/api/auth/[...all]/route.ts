import { toNextJsHandler } from "better-auth/next-js";
import { AuthNotConfiguredError, getAuth } from "@/lib/server/auth";

function handle(request: Request) {
  try {
    return toNextJsHandler(getAuth()).POST(request);
  } catch (err) {
    if (err instanceof AuthNotConfiguredError) {
      return Response.json(
        { code: "AUTH_NOT_CONFIGURED", message: "Accounts are not available right now." },
        { status: 503 },
      );
    }
    throw err;
  }
}

export const GET = handle;
export const POST = handle;
