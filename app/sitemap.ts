import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-static";

const ROUTES = ["/", "/fr", "/docs", "/security"];

export default function sitemap(): MetadataRoute.Sitemap {
  const site = getSiteUrl().replace(/\/$/, "");
  const lastModified = new Date();
  return ROUTES.map((path) => ({ url: `${site}${path}`, lastModified }));
}
