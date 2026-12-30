import Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

interface Dependencies {
  db: SupabaseClient;
  signingSecret: string | undefined;
  /** Only payments through these links (plink_..., separated by commas) unlock the studio. */
  paymentLinkIds: string | undefined;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const FOREIGN_KEY_VIOLATION = "23503";

const answer = (status: number, text: string) => new Response(text, { status });
const idOf = (value: string | { id: string } | null) => (typeof value === "string" ? value : (value?.id ?? null));

/** Stripe repeats an event until it gets a 2xx answer, so anything that may succeed later returns 500. */
export async function handleStripeEvent(request: Request, deps: Dependencies): Promise<Response> {
  if (request.method !== "POST") return answer(405, "Use POST");
  const { db, signingSecret } = deps;
  const links = (deps.paymentLinkIds ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  if (!signingSecret || !links.length) {
    console.error("[stripe] STRIPE_WEBHOOK_SECRET or STRIPE_PAYMENT_LINK_ID is not set");
    return answer(500, "Not configured");
  }

  let event: Stripe.Event;
  try {
    event = await Stripe.webhooks.constructEventAsync(
      await request.text(),
      request.headers.get("stripe-signature") ?? "",
      signingSecret,
      undefined,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    console.error("[stripe] refused: the signature is missing or wrong");
    return answer(400, "Invalid signature");
  }

  let error: { code: string } | null = null;
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      const link = idOf(session.payment_link);
      if (session.payment_status !== "paid" || !link) break;
      if (links.includes(link)) error = await recordPayment(db, session);
      else console.error("[stripe] paid through a link that is not in STRIPE_PAYMENT_LINK_ID:", link, session.id);
      break;
    }
    case "charge.refunded": {
      const charge = event.data.object;
      const paymentIntent = idOf(charge.payment_intent);
      // `refunded` is true only for a full refund.
      if (charge.refunded && paymentIntent) error = await recordRefund(db, paymentIntent);
      break;
    }
  }
  if (!error) return answer(200, "OK");
  console.error("[stripe] could not be saved:", event.id, error.code);
  return answer(500, "Could not be saved");
}

async function recordPayment(db: SupabaseClient, session: Stripe.Checkout.Session) {
  const reference = session.client_reference_id ?? "";
  const row = {
    checkout_session_id: session.id,
    user_id: UUID.test(reference) ? reference : null,
    payment_intent_id: idOf(session.payment_intent),
    amount_total: session.amount_total,
    currency: session.currency,
    livemode: session.livemode,
  };
  // An existing row is left alone, so a repeated event cannot undo a refund.
  const save = (values: typeof row) =>
    db.from("payments").upsert(values, { onConflict: "checkout_session_id", ignoreDuplicates: true });

  let { error } = await save(row);
  if (error?.code === FOREIGN_KEY_VIOLATION) {
    row.user_id = null; // the account does not exist (any more)
    ({ error } = await save(row));
  }
  if (error) return error;
  if (!row.user_id) console.error("[stripe] paid, but no account matches:", session.id);

  // Stripe does not keep events in order, so the refund may have come first.
  if (row.payment_intent_id) {
    const refund = await db
      .from("stripe_refunds")
      .select("payment_intent_id")
      .eq("payment_intent_id", row.payment_intent_id)
      .limit(1);
    if (refund.error) return refund.error;
    if (refund.data.length) return markRefunded(db, row.payment_intent_id);
  }
  if (row.user_id) await reportSecondPayment(db, row.user_id, row.livemode);
  return null;
}

/** Only informs the owner, so a failure here is not worth a retry. */
async function reportSecondPayment(db: SupabaseClient, userId: string, livemode: boolean) {
  const { data } = await db
    .from("payments")
    .select("checkout_session_id")
    .eq("user_id", userId)
    .eq("status", "paid")
    .eq("livemode", livemode);
  if (data && data.length > 1) {
    console.error("[stripe] this account paid more than once, refund one:", data.map((p) => p.checkout_session_id).join(", "));
  }
}

/**
 * The refund is stored before the payment is updated, and `recordPayment` works the other way round.
 * Whichever runs last therefore sees the other, even when both run at once.
 */
async function recordRefund(db: SupabaseClient, paymentIntent: string) {
  const { error } = await db
    .from("stripe_refunds")
    .upsert({ payment_intent_id: paymentIntent }, { onConflict: "payment_intent_id", ignoreDuplicates: true });
  return error ?? markRefunded(db, paymentIntent);
}

async function markRefunded(db: SupabaseClient, paymentIntent: string) {
  const { error } = await db
    .from("payments")
    .update({ status: "refunded", refunded_at: new Date().toISOString() })
    .eq("payment_intent_id", paymentIntent)
    .eq("status", "paid");
  return error;
}
