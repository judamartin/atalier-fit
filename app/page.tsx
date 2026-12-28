import { cookies } from "next/headers";
import { AccessGate } from "@/components/AccessGate";
import { Studio } from "@/components/Studio";
import { SESSION_COOKIE, authConfigured, passcodeSkipped, verifySession } from "@/lib/auth";

export default async function Page() {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  // This only picks the screen. /api/try-on checks the session itself.
  if (passcodeSkipped()) return <Studio canSignOut={false} />;
  return verifySession(session) ? <Studio canSignOut /> : <AccessGate configured={authConfigured()} />;
}
