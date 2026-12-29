export const MIN_PASSWORD_LENGTH = 8;
/** Supabase hashes with bcrypt, which reads no further than this. */
const MAX_PASSWORD_BYTES = 72;
export const MAX_NAME_LENGTH = 80;

/** What is wrong with a new password, or null. */
export function passwordProblem(value: unknown): string | null {
  if (typeof value !== "string" || value.length < MIN_PASSWORD_LENGTH) {
    return `Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return new TextEncoder().encode(value).length > MAX_PASSWORD_BYTES ? "Use a shorter password, up to 72 characters." : null;
}
