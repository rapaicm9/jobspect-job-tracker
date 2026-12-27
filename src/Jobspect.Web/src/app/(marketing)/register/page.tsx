import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CredentialForm, register } from "@/features/auth";
import { listCountries } from "@/lib/time-zones";
import { verifySession } from "@/server/dal";
import { SiteHeader } from "@/ui/site-header";

export const metadata: Metadata = {
  title: "Create an account — Jobspect",
  alternates: { canonical: "/register" },
};

export default async function RegisterPage() {
  const state = await verifySession();
  if (state.status === "active") redirect("/applications");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Create an account
          </h1>
          <p className="text-sm text-muted-foreground">
            Free, with unlimited applications. Delete your account whenever you like.
          </p>
          <p className="text-sm text-muted-foreground">
            Already have one?{" "}
            <Link
              href="/login"
              className="relative text-primary underline underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-3.5"
            >
              Sign in
            </Link>
            .
          </p>
        </div>

        <CredentialForm
          action={register}
          submitLabel="Create an account"
          pendingLabel="Creating account…"
          passwordAutoComplete="new-password"
          // Stated before submitting rather than discovered afterwards. The API
          // enforces these and answers with every unmet rule at once; showing them
          // up front means most people never see that list.
          passwordHint="At least 8 characters, with an uppercase letter, a lowercase letter, a number and a symbol. There is no password reset yet, so save your password somewhere safe."
          countries={listCountries()}
        />
      </main>
    </>
  );
}
