import { done, failAuth, invalid, readEmail, withAuth } from "@/lib/auth";
import { fail, isCrossSite } from "@/lib/http";
import { clearAuthCookies, createAuthClient } from "@/lib/supabase";

export const runtime = "nodejs";

/** Log in. */
export const POST = (request: Request) =>
  withAuth(request, async (auth, { email: rawEmail, password }) => {
    const email = readEmail(rawEmail);
    if (!email || typeof password !== "string" || !password) return invalid("Enter your email and password.");
    const { error } = await auth.signInWithPassword({ email, password });
    return error ? failAuth(error) : done();
  });

/** Log out on this device. */
export async function DELETE(request: Request): Promise<Response> {
  if (isCrossSite(request)) return fail(403, "cross_site", "This request is not allowed.");
  const auth = await createAuthClient(request.headers);
  const { error } = (await auth?.signOut({ scope: "local" })) ?? {};
  if (error) console.error("[auth] session not ended at Supabase:", error.status, error.code);
  await clearAuthCookies();
  return done();
}
