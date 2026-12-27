const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
};

function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export function withSecurityHeaders(
  response: Response,
  extra: Record<string, string> = {},
): Response {
  const out = new Response(response.body, response);
  for (const [name, value] of Object.entries({ ...SECURITY_HEADERS, ...extra })) {
    out.headers.set(name, value);
  }
  return out;
}

// The build output is static, so every <script> in it is ours: each one gets
// this response's nonce, and 'strict-dynamic' trusts what they load. Script
// preloads need it too, or the browser blocks them before the real load.
export function serveAsset(response: Response, lang: string): Response {
  const type = response.headers.get("content-type") ?? "";
  if (!type.startsWith("text/html")) return withSecurityHeaders(response);

  const nonce = btoa(
    String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))),
  );
  const sign = {
    element(el: Element) {
      el.setAttribute("nonce", nonce);
    },
  };
  const rewritten = new HTMLRewriter()
    .on("html", {
      element(el) {
        el.setAttribute("lang", lang);
      },
    })
    .on("script", sign)
    .on('link[rel="preload"][as="script"]', sign)
    .on('link[rel="modulepreload"]', sign)
    .transform(response);
  const out = withSecurityHeaders(rewritten, {
    "content-security-policy": contentSecurityPolicy(nonce),
    // A cached page would carry an old nonce that no longer matches the header.
    "cache-control": "no-store",
  });
  out.headers.delete("etag");
  out.headers.delete("last-modified");
  return out;
}
