import "server-only";
import { isAuthRetryableFetchError, type AuthError } from "@supabase/supabase-js";
import { fail, isCrossSite, limitBody } from "./http";
import { createAuthClient, createDbClient, type AuthClient } from "./supabase";
import type { Viewer } from "./types";

/** Who is looking at the page. This only picks the screen: API routes check the session themselves. */
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createDbClient();
  const { data } = (await supabase?.auth.getClaims()) ?? {};
  if (!supabase || !data) return null;
  const { sub: id, email } = data.claims;
  const { data: profile, error } = await supabase.from("profiles").select("name").eq("id", id).maybeSingle();
  if (error) console.error("[auth] profile could not be read:", error.code);
  return { id, name: profile?.name ?? email ?? "" };
}

/**
 * Asks Supabase instead of trusting the token, so that deleted accounts and ended sessions
 * cannot spend credits. Returns who it is, or the response to send when they may not continue.
 */
export async function requireUser(request: Request): Promise<{ id: string } | Response> {
  const auth = await createAuthClient(request.headers);
  if (!auth) return fail(503, "not_configured", "The studio is not set up yet.");
  const { data, error } = await auth.getUser();
  if (data.user) return { id: data.user.id };
  if (isAuthRetryableFetchError(error)) return unavailable(error);
  return fail(401, "signed_out", "Your session has ended. Reload the page and log in again.");
}

function unavailable(error: AuthError) {
  console.error("[auth] Supabase could not be reached:", error.status);
  return fail(503, "auth_unavailable", "Accounts cannot be reached right now. Try again shortly.");
}

const FAILURES: Record<string, [status: number, message: string]> = {
  invalid_credentials: [401, "The email or password is not correct."],
  email_not_confirmed: [403, "Confirm your email address first. The link is in the email we sent you."],
  email_address_invalid: [400, "Enter a valid email address."],
  email_address_not_authorized: [503, "The studio cannot send email to this address yet."],
  weak_password: [400, "That password is too easy to guess. Choose a stronger one."],
  same_password: [400, "Choose a password that differs from your current one."],
  reauthentication_needed: [403, "Request a new password link, then try again."],
  otp_expired: [400, "This link has expired or was already used. Request a new one."],
  signup_disabled: [403, "New accounts are closed at the moment."],
  over_request_rate_limit: [429, "Too many attempts. Wait a few minutes, then try again."],
  over_email_send_rate_limit: [429, "Too many emails were requested. Wait a while, then try again."],
};

/** Our own wording for the visitor; Supabase's code goes to the log only. */
export function failAuth(error: AuthError): Response {
  if (isAuthRetryableFetchError(error)) return unavailable(error);
  const known = error.code ? FAILURES[error.code] : undefined;
  if (known) {
    if (known[0] >= 429) console.error("[auth] refused by Supabase:", error.code);
    return fail(known[0], error.code!, known[1]);
  }
  console.error("[auth] unexpected answer from Supabase:", error.status, error.code);
  return fail(502, "auth_error", "Something went wrong with your account request. Try again.");
}

/**
 * For emails to an address that may or may not have an account. Most errors happen only when it
 * has one, so they are logged and hidden. Being offline or over the per-visitor limit is not one.
 */
export function answerEmailRequest(error: AuthError | null): Response {
  if (error?.code === "over_request_rate_limit" || error?.status === 0) return failAuth(error);
  if (error) console.error("[auth] email not sent:", error.status, error.code);
  return done();
}

export const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export const reply = (body: unknown) => Response.json(body, { headers: { "Cache-Control": "no-store" } });

export const invalid = (message: string) => fail(400, "invalid_request", message);

type Fields = Record<string, unknown>;

/** The checks every account route starts with, in order. */
export async function withAuth(
  request: Request,
  run: (auth: AuthClient, fields: Fields) => Promise<Response>,
): Promise<Response> {
  if (isCrossSite(request)) return fail(403, "cross_site", "This request is not allowed.");
  const auth = await createAuthClient(request.headers);
  if (!auth) return fail(503, "not_configured", "The studio is not set up yet.");
  let fields: unknown;
  try {
    fields = await limitBody(request, 4096).json();
  } catch {
    return invalid("The form could not be read. Try again.");
  }
  return run(auth, fields !== null && typeof fields === "object" ? (fields as Fields) : {});
}

export function readEmail(value: unknown): string | null {
  const email = typeof value === "string" ? value.trim() : "";
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/** The address emailed links lead to. Supabase accepts it only if it is on the project's allow list. */
export function originOf(request: Request): string {
  const url = new URL(request.url);
  const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? url.protocol.slice(0, -1);
  return `${protocol}://${request.headers.get("host") ?? url.host}`;
}
