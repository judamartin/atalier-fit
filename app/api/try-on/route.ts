import { MAX_FILE_BYTES, UPSTREAM_TIMEOUT_MS, isAcceptedType } from "@/lib/constants";
import { hasPaid } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { extensionFor } from "@/lib/format";
import { BodyTooLarge, fail, isCrossSite, limitBody, sniffImageType } from "@/lib/http";
import { getWebhook } from "@/lib/webhook";

export const runtime = "nodejs";
export const maxDuration = 150;

/** Form field, the word visitors see, and the filename sent to n8n. */
const FIELDS = [
  ["image1", "person", "person"],
  ["image2", "clothing", "garment"],
] as const;

/** Two files at the limit, plus room for multipart framing. */
const MAX_BODY_BYTES = 2 * MAX_FILE_BYTES + 64 * 1024;

export async function POST(request: Request): Promise<Response> {
  if (isCrossSite(request)) return fail(403, "cross_site", "This request is not allowed.");
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const paid = await hasPaid(user.id);
  if (paid === null) return fail(503, "access_unavailable", "Your access could not be checked. Try again shortly.");
  if (!paid) return fail(402, "payment_required", "Generating needs a one-time payment. Reload the page to pay.");
  const webhook = getWebhook();
  if (!webhook) {
    console.error("[try-on] N8N_WEBHOOK_URL is missing, malformed or not https");
    return fail(503, "not_configured", "The try-on service is not set up yet.");
  }

  let incoming: FormData;
  try {
    incoming = await limitBody(request, MAX_BODY_BYTES).formData();
  } catch (err) {
    if (err instanceof BodyTooLarge || (err as Error)?.cause instanceof BodyTooLarge) {
      return fail(413, "body_too_large", "These images are too large to send. Try smaller ones.");
    }
    return fail(400, "invalid_form", "The upload could not be read. Send both photos again.");
  }

  // A fresh form, so nothing but the two validated files is ever forwarded.
  const outgoing = new FormData();
  for (const [field, label, filename] of FIELDS) {
    const file = incoming.get(field);
    if (!(file instanceof File) || file.size === 0) {
      return fail(400, "missing_file", `Add a ${label} photo before generating.`);
    }
    if (!isAcceptedType(file.type) || (await sniffImageType(file)) !== file.type) {
      return fail(415, "unsupported_type", `The ${label} photo must be a JPEG, PNG or WebP image.`);
    }
    if (file.size > MAX_FILE_BYTES) {
      return fail(413, "file_too_large", `The ${label} photo is over 15 MB.`);
    }
    // The visitor's own filename can hold personal details, so it is not passed on.
    outgoing.append(field, file, `${filename}.${extensionFor(file.type)}`);
  }

  const timeout = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);
  let upstream: Response;
  try {
    upstream = await fetch(webhook.url, {
      method: "POST",
      headers: webhook.headers,
      redirect: "manual", // never carry the photos or the secret to another address
      body: outgoing,
      signal: AbortSignal.any([request.signal, timeout]),
      cache: "no-store",
    });
  } catch (err) {
    if (request.signal.aborted) return fail(499, "cancelled", "The request was cancelled.");
    if (timeout.aborted) {
      return fail(504, "timeout", "The generation took longer than two minutes and was stopped. Try again.");
    }
    const cause = (err as { cause?: { code?: string } })?.cause?.code;
    console.error("[try-on] webhook unreachable:", cause ?? "unknown cause");
    return fail(502, "unreachable", "The try-on service could not be reached. Try again shortly.");
  }

  const type = upstream.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";

  if (!upstream.ok) {
    console.error(`[try-on] webhook answered ${upstream.status} (${type || "no content type"})`);
    await upstream.body?.cancel();
    return fail(502, "upstream_error", `The try-on service reported an error (status ${upstream.status}). Try again.`);
  }
  if (!isAcceptedType(type)) {
    console.error(`[try-on] webhook answered with ${type || "no content type"} instead of an image`);
    await upstream.body?.cancel();
    return fail(502, "not_an_image", "The try-on service did not return an image. Try again.");
  }
  if (!upstream.body || upstream.headers.get("content-length") === "0") {
    return fail(502, "empty_image", "The try-on service returned an empty image. Try again.");
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
