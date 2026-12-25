import type { MetadataRoute } from "next";

import { SIGNED_IN_PREFIXES } from "@/lib/routes";

/** Everything behind an account only ever answers a crawler with the login page. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: [...SIGNED_IN_PREFIXES] } };
}
