import type { Metadata } from "next";

import { FollowUpPanel } from "@/features/reminders";
import { readFollowUpRule } from "@/features/reminders/server";
import { hasEntitlement, requireSession } from "@/server/dal";

export const metadata: Metadata = { title: "Follow-ups — Jobspect" };

export default async function FollowUpSettingsPage() {
  await requireSession();

  const [read, canSet] = await Promise.all([readFollowUpRule(), hasEntitlement("FollowUpRules")]);

  return <FollowUpPanel read={read} canSet={canSet} />;
}
