import { SESSION_SECONDS, authConfigured, checkCode, createSession, sessionCookie } from "@/lib/auth";
import { fail, isCrossSite, limitBody } from "@/lib/http";

export const runtime = "nodejs";

const done = (cookie: string) =>
  new Response(null, { status: 204, headers: { "Set-Cookie": cookie, "Cache-Control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  if (isCrossSite(request)) return fail(403, "cross_site", "This request is not allowed.");
  if (!authConfigured()) return fail(503, "not_configured", "The studio is not set up yet.");

  let code: unknown;
  try {
    code = (await limitBody(request, 2048).json())?.code;
  } catch {
    return fail(400, "invalid_request", "The passcode could not be read. Try again.");
  }
  if (typeof code !== "string" || !checkCode(code)) {
    return fail(401, "wrong_code", "That passcode is not correct.");
  }
  return done(sessionCookie(createSession(), SESSION_SECONDS));
}

export async function DELETE(request: Request): Promise<Response> {
  if (isCrossSite(request)) return fail(403, "cross_site", "This request is not allowed.");
  return done(sessionCookie("", 0));
}
