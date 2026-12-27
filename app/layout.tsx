import type { Metadata } from "next";

import { getSiteUrl } from "@/lib/site-url";

import { Providers } from "./providers";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "One-time secret",
    template: "%s · One-time secret",
  },
  description: "Send a message that disappears once read. Free, no account.",
};

// lang="en" is the build-time default: the Worker rewrites it when it serves a
// French page, so React must not complain about the difference.
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
