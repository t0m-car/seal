import { handleApi } from "./api";
import { purgeExpired } from "./db";
import { serveAsset, withSecurityHeaders } from "./html";
import { preferredLang } from "./lang";

// Every reveal link (/s/<id>) is served by one static page (/s or /fr/s); it
// reads the id from the path and the key from the fragment. Next's own segment
// files (/s/__next.*) stay plain assets.
const REVEAL_PATH = /^\/s\/(?!__next\.)[^/]+\/?$/;

// `wrangler dev` serves plain HTTP on these.
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    if (url.protocol === "http:" && !LOCAL_HOSTS.has(url.hostname)) {
      url.protocol = "https:";
      // Cloudflare also answers plain HTTP on 8080 and others, without TLS there.
      url.port = "";
      return withSecurityHeaders(
        new Response(null, { status: 308, headers: { location: url.href } }),
      );
    }

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return withSecurityHeaders(await handleApi(request, env, url));
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return withSecurityHeaders(
        new Response("Method not allowed", {
          status: 405,
          headers: { allow: "GET, HEAD" },
        }),
      );
    }

    // The home and reveal pages exist in both languages behind one URL, so a
    // shared link opens in the recipient's language.
    let target = url;
    let lang = /^\/fr\/?$/.test(url.pathname) ? "fr" : "en";
    const reveal = REVEAL_PATH.test(url.pathname);
    if (reveal || url.pathname === "/") {
      lang = preferredLang(request.headers);
      const page = `${lang === "fr" ? "/fr" : ""}${reveal ? "/s" : ""}`;
      target = new URL(page || "/", url);
    }

    // No conditional requests: a 304 would reuse cached HTML whose nonce no
    // longer matches the new Content-Security-Policy header.
    const headers = new Headers(request.headers);
    headers.delete("if-none-match");
    headers.delete("if-modified-since");
    const response = await env.ASSETS.fetch(
      new Request(target, { method: request.method, headers }),
    );
    return serveAsset(response, lang);
  },

  async scheduled(_controller, env, ctx): Promise<void> {
    ctx.waitUntil(
      purgeExpired(env.DB).then((count) => {
        if (count > 0) console.log(`[seal:cleanup] purged ${count}`);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
