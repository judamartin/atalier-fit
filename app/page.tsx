import { AccountFrame } from "@/components/AccountForm";
import { AuthGate } from "@/components/AuthGate";
import { Studio } from "@/components/Studio";
import { getViewer } from "@/lib/auth";
import { authConfigured } from "@/lib/supabase";

export default async function Page() {
  // This only picks the screen. /api/try-on checks the session itself.
  const viewer = await getViewer();
  if (viewer) return <Studio viewer={viewer} />;
  if (authConfigured()) return <AuthGate />;
  return (
    <AccountFrame>
      <p className="text-lg leading-relaxed text-muted">
        The studio is not set up yet. Its owner needs to add the account settings listed in the README.
      </p>
    </AccountFrame>
  );
}
