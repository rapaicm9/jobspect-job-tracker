import type { MetadataRoute } from "next";

import { siteAddress } from "@/lib/site";

/** What is worth finding without an account. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = await siteAddress();

  return ["/", "/register", "/login"].map((path) => ({ url: new URL(path, site).href }));
}
