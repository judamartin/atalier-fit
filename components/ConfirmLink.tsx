"use client";

import Link from "next/link";
import { callAccount } from "@/lib/account-client";
import { AccountForm } from "./AccountForm";

/** Mail scanners open links by themselves, so the token is only used once someone presses the button. */
export function ConfirmLink({ token, type }: { token: string; type: "email" | "recovery" }) {
  const recovery = type === "recovery";
  return (
    <AccountForm
      title={recovery ? "Choose a new password" : "Confirm your email"}
      intro={recovery ? "Continue to set a new password for your account." : "One more step, and your account is ready."}
      submitLabel={recovery ? "Continue" : "Confirm email"}
      onSubmit={async () => {
        await callAccount("POST", "/api/account/confirm", { token, type });
        window.location.replace(recovery ? "/auth/password" : "/");
      }}
      helpFor={() => (
        <p className="mt-2">
          <Link href="/" className="text-ink underline underline-offset-4">
            Go to log in
          </Link>
        </p>
      )}
    />
  );
}
