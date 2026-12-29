import { answerEmailRequest, invalid, originOf, readEmail, withAuth } from "@/lib/auth";

export const runtime = "nodejs";

/** Send the confirmation email again. */
export const POST = (request: Request) =>
  withAuth(request, async (auth, fields) => {
    const email = readEmail(fields.email);
    if (!email) return invalid("Enter a valid email address.");
    const { error } = await auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: originOf(request) },
    });
    return answerEmailRequest(error);
  });
