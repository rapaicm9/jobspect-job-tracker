import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import localFont from "next/font/local";

import { WebVitals } from "@/features/vitals";
import { siteAddress } from "@/lib/site";
import { parseTheme, THEME_COOKIE, THEME_GROUND, themeClass, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

import "./globals.css";

// Self-hosted rather than fetched: the Content-Security-Policy allows
// `font-src 'self'` and nothing else, so a font from a CDN would be blocked at
// runtime. One variable file covers every weight the UI uses. Licence in
// ../styles/fonts/OFL.txt.
const geistSans = localFont({
  src: "../styles/fonts/geist-variable.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: await siteAddress(),
    title: "Jobspect",
    description: "Track every job application through one pipeline.",
    openGraph: { siteName: "Jobspect", type: "website" },
    twitter: { card: "summary_large_image" },
  };
}

async function currentTheme(): Promise<Theme> {
  return parseTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export async function generateViewport(): Promise<Viewport> {
  return {
    // Reaches under a phone's rounded edges, which is what makes the safe-area
    // insets anything but zero.
    viewportFit: "cover",
    themeColor: THEME_GROUND[await currentTheme()],
  };
}

// Every route, including the marketing page, renders per request. This is what
// a nonce-based CSP costs: Next stamps the nonce during server rendering by
// reading it off the request, and a page generated at build time has no request
// to read - so its scripts ship unnonced and `strict-dynamic` refuses them.
// Declared once here rather than per route, because there is no page in this
// application that could be shared between two users anyway.
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Server-rendered rather than set by a script, so the first paint is already
  // the right theme. A class applied afterwards makes every `transition-colors`
  // in the tree animate out of the old palette.
  const theme = await currentTheme();

  return (
    <html lang="en" className={cn(geistSans.variable, themeClass(theme), "h-full antialiased")}>
      <body className="min-h-full flex flex-col">
        <WebVitals />
        {/* A stacking context for the page, so that whatever opens over it is over all of
            it. What covers the page behind an open menu has no z-index of its own, and
            without this a row, a heading or a bar that has one is still there to press. */}
        <div className="isolate flex flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
