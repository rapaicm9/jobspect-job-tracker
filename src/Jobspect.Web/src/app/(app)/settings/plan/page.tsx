import type { Metadata } from "next";

import { PlanPanel } from "@/features/billing";
import { getAccount, getPlan, requireSession } from "@/server/dal";

export const metadata: Metadata = { title: "Plan — Jobspect" };

export default async function PlanPage() {
  await requireSession();

  const [plan, account] = await Promise.all([getPlan(), getAccount()]);
  // Null only when the session went between the check above and this read, and
  // the next navigation says so.
  if (plan === null) return null;

  return <PlanPanel plan={plan} timeZoneId={account?.timeZoneId ?? null} />;
}
