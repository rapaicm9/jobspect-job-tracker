/** The measurements worth keeping. The browser reports others, which are not. */
export const VITALS = ["CLS", "FCP", "INP", "LCP", "TTFB"] as const;
export type Vital = (typeof VITALS)[number];
