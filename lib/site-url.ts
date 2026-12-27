// Canonical origin baked into metadata and the API docs at build time.
const DEFAULT_SITE_URL = "https://ots.nodeo.be";

export const SOURCE_URL = "https://github.com/t0m-car/seal";

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL).replace(/\/$/, "");
}
