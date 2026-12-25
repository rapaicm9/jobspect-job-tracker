import type { Metadata } from "next";

import { Landing } from "@/features/landing";

export const metadata: Metadata = {
  title: "Jobspect — every job application in one pipeline",
  description:
    "Track job applications from applied to offer, with reminders for interviews and deadlines and a clear view of where your search stalls.",
};

export default function Home() {
  return <Landing />;
}
