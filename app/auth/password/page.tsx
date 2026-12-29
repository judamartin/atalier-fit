import Link from "next/link";
import { AccountFrame } from "@/components/AccountForm";
import { NewPassword } from "@/components/NewPassword";
import { getViewer } from "@/lib/auth";

export default async function Page() {
  return (
    <AccountFrame>
      {(await getViewer()) ? (
        <NewPassword />
      ) : (
        <p className="text-lg leading-relaxed text-muted">
          Your link has expired.{" "}
          <Link href="/" className="text-ink underline underline-offset-4">
            Go to log in
          </Link>{" "}
          and choose “Forgot password?” to get a new one.
        </p>
      )}
    </AccountFrame>
  );
}
