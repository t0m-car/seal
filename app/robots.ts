import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  const site = getSiteUrl().replace(/\/$/, "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/s/", "/api/"] },
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
