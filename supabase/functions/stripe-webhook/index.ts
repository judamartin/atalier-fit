import { createClient } from "@supabase/supabase-js";
import { handleStripeEvent } from "./handler.ts";

const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
// This key bypasses row level security: people can read their payments but never write them.
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

Deno.serve((request) =>
  handleStripeEvent(request, {
    db,
    signingSecret: Deno.env.get("STRIPE_WEBHOOK_SECRET")?.trim(),
    paymentLinkIds: Deno.env.get("STRIPE_PAYMENT_LINK_ID"),
  }),
);
