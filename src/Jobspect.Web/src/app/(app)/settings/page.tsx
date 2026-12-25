import type { Metadata } from "next";

import { requireSession } from "@/server/dal";

export const metadata: Metadata = { title: "Settings — Jobspect" };

export default async function SettingsPage() {
  await requireSession();

  return null;
}
