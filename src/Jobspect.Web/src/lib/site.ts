import { headers } from "next/headers";

/**
 * Where this site is, for the links that have to say so in full: previews of a
 * shared page, canonical addresses and the sitemap.
 *
 * Set it once there is a domain. Until then the address a request came in on is
 * the only one known, which is right for whoever is asking.
 */
export async function siteAddress(): Promise<URL> {
  const configured = process.env.JOBSPECT_SITE_URL;
  if (configured !== undefined && configured !== "") return new URL(configured);

  const requested = await headers();
  // A list when there is more than one proxy, the outermost first.
  const [protocol = "http"] = (requested.get("x-forwarded-proto") ?? "http").split(",");

  return new URL(`${protocol.trim()}://${requested.get("host") ?? "localhost"}`);
}
