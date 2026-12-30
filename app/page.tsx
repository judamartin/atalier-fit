import { redirect } from "next/navigation";
import { AccountFrame } from "@/components/AccountForm";
import { AuthGate } from "@/components/AuthGate";
import { Paywall } from "@/components/Paywall";
import { Studio } from "@/components/Studio";
import { hasPaid, paymentLink } from "@/lib/access";
import { getViewer } from "@/lib/auth";
import { authConfigured } from "@/lib/supabase";

export default async function Page({ searchParams }: PageProps<"/">) {
  // This only picks the screen. /api/try-on checks the session and the payment itself.
  const returned = (await searchParams).payment === "done";
  const viewer = await getViewer();
  if (viewer) {
    const paid = await hasPaid(viewer.id);
    if (paid && returned) redirect("/");
    if (paid) return <Studio viewer={viewer} />;
    // While waiting for a payment, a failed check is simply repeated.
    if (paid === false || returned) {
      return (
        <AccountFrame>
          <Paywall key={String(returned)} viewer={viewer} payUrl={paymentLink(viewer.id)} returned={returned} />
        </AccountFrame>
      );
    }
    return <Notice>Your access could not be checked right now. Reload the page in a moment.</Notice>;
  }
  if (authConfigured()) return <AuthGate />;
  return (
    <Notice>The studio is not set up yet. Its owner needs to add the account settings listed in the README.</Notice>
  );
}

function Notice({ children }: { children: string }) {
  return (
    <AccountFrame>
      <p className="text-lg leading-relaxed text-muted">{children}</p>
    </AccountFrame>
  );
}
