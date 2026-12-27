import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// Production is a static export served by the Worker in worker/, which also
// owns the API, the security headers and the CSP nonce. `next dev` cannot run
// a static export with rewrites, so dev proxies the API to `wrangler dev`.
export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) {
    return { output: "export" };
  }

  return {
    async rewrites() {
      // Stand-in for the language choice of worker/lang.ts, header only.
      const french = [
        { type: "header" as const, key: "accept-language", value: "fr.*" },
      ];
      return {
        beforeFiles: [
          { source: "/", has: french, destination: "/fr" },
          { source: "/s/:id", has: french, destination: "/fr/s" },
          { source: "/s/:id", destination: "/s" },
          {
            source: "/api/:path*",
            destination: "http://127.0.0.1:8787/api/:path*",
          },
        ],
      };
    },
  };
}
