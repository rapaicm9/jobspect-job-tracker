import type { Metadata } from "next";

import { FollowUpPanel, readFollowUpRule } from "@/features/reminders";
import { hasEntitlement, requireSession } from "@/server/dal";

export const metadata: Metadata = { title: "Follow-ups — Jobspect" };

export default async function FollowUpSettingsPage() {
  await requireSession();

  const [read, canSet] = await Promise.all([readFollowUpRule(), hasEntitlement("FollowUpRules")]);

  return <FollowUpPanel read={read} canSet={canSet} />;
}
