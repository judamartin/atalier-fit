import { failAuth, invalid, originOf, readEmail, reply, withAuth } from "@/lib/auth";
import { MAX_NAME_LENGTH, passwordProblem } from "@/lib/password";

export const runtime = "nodejs";

/** Sign up. The answer is the same when the address already has an account. */
export const POST = (request: Request) =>
  withAuth(request, async (auth, fields) => {
    const name = typeof fields.name === "string" ? fields.name.trim() : "";
    if (!name || [...name].length > MAX_NAME_LENGTH) return invalid(`Enter a name of up to ${MAX_NAME_LENGTH} characters.`);
    const email = readEmail(fields.email);
    if (!email) return invalid("Enter a valid email address.");
    const problem = passwordProblem(fields.password);
    if (problem) return invalid(problem);

    const { data, error } = await auth.signUp({
      email,
      password: fields.password as string,
      options: { data: { name }, emailRedirectTo: originOf(request) },
    });
    if (error && error.code !== "user_already_exists") return failAuth(error);
    // There is a session at once only if "Confirm email" is turned off in Supabase.
    return reply({ signedIn: Boolean(data.session) });
  });
