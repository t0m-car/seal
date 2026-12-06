// Canonical origin baked into metadata and the API docs at build time.
const DEFAULT_SITE_URL = "https://ots.nodeo.be";

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL).replace(/\/$/, "");
}
