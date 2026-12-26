import "server-only";

export const WEBHOOK_SECRET_HEADER = "X-Atelier-Secret";

export interface Webhook {
  url: string;
  headers: Record<string, string>;
}

/** Null when N8N_WEBHOOK_URL is missing or unsafe. There is deliberately no fallback URL. */
export function getWebhook(): Webhook | null {
  let url: URL;
  try {
    url = new URL(process.env.N8N_WEBHOOK_URL?.trim() ?? "");
  } catch {
    return null;
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;

  const secret = process.env.N8N_WEBHOOK_SECRET?.trim();
  return { url: url.href, headers: secret ? { [WEBHOOK_SECRET_HEADER]: secret } : {} };
}
