import { done, failAuth, invalid, requireUser, withAuth } from "@/lib/auth";
import { passwordProblem } from "@/lib/password";

export const runtime = "nodejs";

/** Set a new password, then end the account's sessions on other devices. */
export const PUT = (request: Request) =>
  withAuth(request, async (auth, { password }) => {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const problem = passwordProblem(password);
    if (problem) return invalid(problem);
    const { error } = await auth.updateUser({ password: password as string });
    if (error) return failAuth(error);
    const { error: others } = await auth.signOut({ scope: "others" });
    if (others) console.error("[auth] other sessions not ended:", others.status, others.code);
    return done();
  });
