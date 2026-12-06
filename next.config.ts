import { execSync } from "node:child_process";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

import pkg from "./package.json";

function getBuildSha(): string {
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "local";
  }
}

// Production is a static export served by the Worker in worker/, which also
// owns the API, the security headers and the CSP nonce. `next dev` cannot run
// a static export with rewrites, so dev proxies the API to `wrangler dev`.
export default function config(phase: string): NextConfig {
  const base: NextConfig = {
    env: {
      NEXT_PUBLIC_BUILD_SHA: getBuildSha(),
      NEXT_PUBLIC_VERSION: pkg.version,
    },
  };

  if (phase !== PHASE_DEVELOPMENT_SERVER) {
    return { ...base, output: "export" };
  }

  return {
    ...base,
    async rewrites() {
      return [
        { source: "/s/:id", destination: "/s" },
        { source: "/api/:path*", destination: "http://127.0.0.1:8787/api/:path*" },
      ];
    },
  };
}
