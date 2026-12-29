import Link from "next/link";
import { AccountFrame } from "@/components/AccountForm";
import { ConfirmLink } from "@/components/ConfirmLink";

/** Where the links in confirmation and password emails lead. */
export default async function Page({ searchParams }: PageProps<"/auth/confirm">) {
  const { token_hash: token, type } = await searchParams;
  const complete = typeof token === "string" && token && (type === "email" || type === "recovery");
  return (
    <AccountFrame>
      {complete ? (
        <ConfirmLink token={token} type={type} />
      ) : (
        <p className="text-lg leading-relaxed text-muted">
          This link is incomplete. Open it from the email again, or{" "}
          <Link href="/" className="text-ink underline underline-offset-4">
            go to log in
          </Link>
          .
        </p>
      )}
    </AccountFrame>
  );
}
