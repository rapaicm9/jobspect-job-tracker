import type { MetadataRoute } from "next";

import { SIGNED_IN_PREFIXES } from "@/lib/routes";
import { siteAddress } from "@/lib/site";

/** Everything behind an account only ever answers a crawler with the login page. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...SIGNED_IN_PREFIXES] },
    sitemap: new URL("/sitemap.xml", await siteAddress()).href,
  };
}
