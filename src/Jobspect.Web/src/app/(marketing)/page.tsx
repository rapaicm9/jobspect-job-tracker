import type { Metadata } from "next";
import { cookies } from "next/headers";

import { Landing } from "@/features/landing";
import { SESSION_COOKIE } from "@/lib/session-cookie";

export const metadata: Metadata = {
  title: "Jobspect — know where every job application stands",
  description:
    "Track job applications from applied to offer, with reminders for interviews and deadlines and a clear view of where your search stalls.",
  alternates: { canonical: "/" },
};

export default async function Home() {
  // Only whether somebody has been here before, which is all a link needs. The
  // screen behind it decides whether the session is any good, and this page
  // stays up when the store that knows is down.
  const returning = (await cookies()).has(SESSION_COOKIE);

  return <Landing returning={returning} />;
}
