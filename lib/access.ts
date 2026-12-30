import "server-only";
import { createDbClient } from "./supabase";

function linkUrl(): URL | null {
  try {
    const url = new URL(process.env.STRIPE_PAYMENT_LINK_URL?.trim() ?? "");
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

const isSandbox = (url: URL | null) => url?.pathname.startsWith("/test_") ?? false;

/** Sandbox payments use fake cards, so they count only while testing and never on the live site. */
const sandboxAllowed = () => process.env.VERCEL_ENV !== "production" && isSandbox(linkUrl());

/** Whether this account has paid. Null when that could not be checked, which must not open anything. */
export async function hasPaid(userId: string): Promise<boolean | null> {
  const supabase = await createDbClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("payments")
    .select("checkout_session_id")
    .eq("user_id", userId)
    .eq("status", "paid")
    .in("livemode", sandboxAllowed() ? [true, false] : [true])
    .limit(1);
  if (error) {
    console.error("[access] payments could not be read:", error.code);
    return null;
  }
  return data.length > 0;
}

/** The Stripe payment link for this account. The ID comes back with the payment and says who paid. */
export function paymentLink(userId: string): string | null {
  const url = linkUrl();
  if (!url) return null;
  if (isSandbox(url) && !sandboxAllowed()) {
    console.error("[access] STRIPE_PAYMENT_LINK_URL is a sandbox link, which the live site does not accept");
    return null;
  }
  url.searchParams.set("client_reference_id", userId);
  return url.href;
}
