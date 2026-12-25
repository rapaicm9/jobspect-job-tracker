"use client";

// The measurements only exist in the browser.

import { useReportWebVitals } from "next/web-vitals";

import { routeOf } from "@/lib/routes";
import { VITALS } from "@/lib/vitals";

type Report = Parameters<typeof useReportWebVitals>[0];

// Outside the component because the hook reports again whenever it changes.
const report: Report = ({ name, value }) => {
  const route = routeOf(window.location.pathname);
  if (route === null || !(VITALS as readonly string[]).includes(name)) return;

  // A beacon, because most of these are only final as the page is being left.
  navigator.sendBeacon("/vitals", JSON.stringify({ name, value, route }));
};

export function WebVitals() {
  useReportWebVitals(report);

  return null;
}
