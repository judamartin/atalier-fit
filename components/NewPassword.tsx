"use client";

import { callAccount } from "@/lib/account-client";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { AccountForm, Field } from "./AccountForm";

export function NewPassword() {
  return (
    <AccountForm
      title="Choose a new password"
      intro="Your other devices will be signed out."
      submitLabel="Save password"
      onSubmit={async ({ password }) => {
        await callAccount("PUT", "/api/password", { password });
        window.location.replace("/");
      }}
    >
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD_LENGTH}
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        autoFocus
      />
    </AccountForm>
  );
}
