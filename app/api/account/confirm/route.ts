import { done, failAuth, invalid, withAuth } from "@/lib/auth";

export const runtime = "nodejs";

/** Exchange the token from an emailed link for a session. */
export const POST = (request: Request) =>
  withAuth(request, async (auth, { token, type }) => {
    if (typeof token !== "string" || !token || (type !== "email" && type !== "recovery")) {
      return invalid("This link is incomplete. Open it from the email again.");
    }
    const { error } = await auth.verifyOtp({ token_hash: token, type });
    return error ? failAuth(error) : done();
  });
