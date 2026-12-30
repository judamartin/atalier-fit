export const ACCEPTED_TYPES = ["image/jpeg", "image/webp", "image/png"] as const;
export const ACCEPT_ATTR = ACCEPTED_TYPES.join(",");
export const MAX_FILE_BYTES = 15 * 1024 * 1024;

/** Vercel rejects request bodies over 4.5 MB; this leaves room for multipart overhead. */
export const MAX_UPLOAD_BYTES = 4_200_000;

/** Shown to visitors. The amount charged is set in the Stripe payment link. */
export const PRICE = "$0.99";

export const UPSTREAM_TIMEOUT_MS = 120_000;
export const HISTORY_LIMIT = 24;
export const THUMB_EDGE = 640;

export function isAcceptedType(type: string): boolean {
  return (ACCEPTED_TYPES as readonly string[]).includes(type);
}
