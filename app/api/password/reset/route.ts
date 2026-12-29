import { answerEmailRequest, invalid, originOf, readEmail, withAuth } from "@/lib/auth";

export const runtime = "nodejs";

/** Email a link for choosing a new password. */
export const POST = (request: Request) =>
  withAuth(request, async (auth, fields) => {
    const email = readEmail(fields.email);
    if (!email) return invalid("Enter a valid email address.");
    const { error } = await auth.resetPasswordForEmail(email, { redirectTo: originOf(request) });
    return answerEmailRequest(error);
  });
