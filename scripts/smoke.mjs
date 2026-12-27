#!/usr/bin/env node
// End-to-end checks against a running instance (wrangler dev or production).
//
//   node scripts/smoke.mjs [base-url] [--rate-limit]
//
// Uses the published reference clients and the web app's own crypto module,
// so docs, API and web app are checked against each other. Waits out 429s:
// the API allows 20 requests per minute per IPv4 address or IPv6 /64.

import { execFileSync } from "node:child_process";
import http from "node:http";
import { fileURLToPath } from "node:url";

import {
  buildFragment,
  decryptText,
  deriveKeyWithPassphrase,
  encryptText,
  exportKeyB64,
  generateKey,
  importKeyB64,
  parseFragment,
} from "../lib/crypto.client.ts";
import { createSecret, openSecret } from "../public/examples/seal.mjs";
import { clientKey } from "../worker/client-key.ts";

const args = process.argv.slice(2);
const BASE = (args.find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const UA = { "user-agent": "seal-smoke/1" };
const PY = fileURLToPath(new URL("../public/examples/seal.py", import.meta.url));

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : ` (${detail})`}`);
  if (!ok) failures++;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function retry429(fn) {
  for (let waits = 0; ; waits++) {
    try {
      const result = await fn();
      if (result instanceof Response && result.status === 429) throw new Error("HTTP 429");
      return result;
    } catch (e) {
      if (!String(e.message).includes("429") || waits >= 3) throw e;
      console.log("     rate limited, waiting 61 s");
      await sleep(61_000);
    }
  }
}

const api = (path, init = {}) =>
  retry429(() => fetch(`${BASE}${path}`, { ...init, headers: { ...UA, ...init.headers } }));
const postJson = (path, body) =>
  api(path, { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });

async function page(path, { html = true, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, { headers: { ...UA, ...headers } });
  const body = await res.text();
  const csp = res.headers.get("content-security-policy") ?? "";
  const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
  if (!html) return { res, body };
  const scripts = [
    ...(body.match(/<script\b[^>]*>/g) ?? []),
    ...(body.match(/<link\b[^>]*\bas="script"[^>]*>/g) ?? []),
  ];
  const unsigned = scripts.filter((s) => !s.includes(`nonce="${nonce}"`));
  return { res, body, nonce, scripts, unsigned };
}

// ---- pages
for (const path of ["/", "/fr", "/s/abcdefghijk", "/docs", "/security"]) {
  const { res, nonce, scripts, unsigned } = await page(path);
  check(`page ${path} -> 200 html`, res.status === 200 && res.headers.get("content-type")?.startsWith("text/html"), `${res.status}`);
  check(`page ${path} csp nonce on all ${scripts.length} scripts`, Boolean(nonce) && scripts.length > 0 && unsigned.length === 0, unsigned[0]);
  check(`page ${path} no-store + security headers`,
    res.headers.get("cache-control") === "no-store" && res.headers.get("x-frame-options") === "DENY" && res.headers.get("x-content-type-options") === "nosniff");
}
{
  const a = await page("/");
  const b = await page("/");
  check("nonce changes per request", a.nonce !== b.nonce);
  const reveal = await page("/s/abcdefghijk");
  check("reveal page is the reveal UI", reveal.body.includes("Loading the message"));
  for (const [name, headers, lang] of [
    ["no preference", {}, "en"],
    ["French browser", { "accept-language": "fr-BE,fr;q=0.9,en;q=0.8" }, "fr"],
    ["Dutch then French browser", { "accept-language": "nl-BE,nl;q=0.9,fr;q=0.7,en;q=0.5" }, "fr"],
    ["French browser, English chosen", { "accept-language": "fr", cookie: "a=b; lang=en" }, "en"],
  ]) {
    const words = { en: ["Send a message", "Loading the message"], fr: ["Envoyez un message", "Chargement du message"] }[lang];
    for (const [i, path] of ["/", "/s/abcdefghijk"].entries()) {
      const { body } = await page(path, { headers });
      check(`${path} for ${name} -> ${lang}`, body.includes(`<html lang="${lang}"`) && body.includes(words[i]));
    }
  }
  const segment = await page("/s/__next._tree.txt", { html: false });
  check("/s segment file is not the reveal page", segment.res.status === 200 && !segment.body.includes("<html"), `${segment.res.status}`);
  const missing = await page("/does-not-exist");
  check("unknown page -> 404 html", missing.res.status === 404 && missing.unsigned.length === 0, `${missing.res.status}`);
  const llms = await page("/llms.txt", { html: false });
  check("llms.txt -> text/plain with the API", llms.res.status === 200 && llms.res.headers.get("content-type")?.startsWith("text/plain") && llms.body.includes("/api/v1/secrets"));
  const ex = await page("/examples/seal.mjs", { html: false });
  check("examples/seal.mjs served", ex.res.status === 200 && ex.body.includes("createSecret"));
  const headersFile = await fetch(`${BASE}/_headers`, { headers: UA });
  check("_headers file not served", headersFile.status === 404, `${headersFile.status}`);
}

// ---- plain HTTP is redirected (locally: a public Host header on the dev server).
// Port 8080, which Cloudflare also serves, must not survive in the target.
{
  const { protocol, hostname, port } = new URL(BASE);
  const publicHost = protocol === "https:" ? hostname : "ots.example";
  const res = await new Promise((resolve, reject) => {
    http.get({ hostname, port: protocol === "https:" ? 8080 : port, path: "/s/abcdefghijk?a=1", headers: { ...UA, host: `${publicHost}:8080` } }, (r) => {
      r.resume();
      resolve(r);
    }).on("error", reject);
  });
  check("http -> https redirect, same path", [301, 308].includes(res.statusCode) && res.headers.location === `https://${publicHost}/s/abcdefghijk?a=1`, `${res.statusCode} ${res.headers.location}`);
}

// ---- rate-limit key: IPv4 whole, IPv6 by /64
for (const [ip, key] of [
  ["198.51.100.7", "198.51.100.7"],
  ["2001:db8:1:2::1", "2001:db8:1:2::/64"],
  ["2001:0DB8:1:2:aaaa:bbbb:cccc:dddd", "2001:db8:1:2::/64"],
  ["2001:db8::1", "2001:db8:0:0::/64"],
  ["2001:db8:1:3::1", "2001:db8:1:3::/64"],
  ["::1", "0:0:0:0::/64"],
]) {
  check(`rate-limit key of ${ip}`, clientKey(ip) === key, clientKey(ip));
}

// ---- the reference clients refuse a short passphrase before sending anything
{
  let refused = false;
  try {
    await createSecret("short", { base: BASE, passphrase: "elevenchars" });
  } catch (e) {
    refused = String(e.message).includes("at least 12");
  }
  check("node client refuses an 11-character passphrase", refused);
  let stderr = "";
  try {
    execFileSync("node", [fileURLToPath(new URL("../public/examples/seal.mjs", import.meta.url)), "create", "x", "--passphrase", "--hours", "1"], { env: { ...process.env, SEAL_URL: BASE }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    stderr = String(e.stderr);
  }
  check("node client refuses --passphrase without a value", stderr.includes("needs a value"), stderr);
}

// ---- concurrent opens: exactly one wins (first API calls: full rate-limit budget)
{
  let results = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const link = await retry429(() => createSecret("race", { base: BASE }));
    const id = new URL(link).pathname.split("/").pop();
    results = await Promise.all(
      Array.from({ length: 5 }, () => fetch(`${BASE}/api/v1/secrets/${id}/open`, { method: "POST", headers: UA }).then((r) => r.status)),
    );
    if (!results.includes(429)) break;
    console.log("     race hit the rate limit, waiting 61 s for a fresh budget");
    await sleep(61_000);
  }
  const wins = results.filter((s) => s === 200).length;
  const lost = results.filter((s) => s === 410).length;
  check("5 concurrent opens -> one 200, four 410", wins === 1 && lost === 4, results.join(","));
}

// ---- a truncated key is refused before any opening is spent
{
  const link = await retry429(() => createSecret("truncated", { base: BASE }));
  let refused = false;
  try {
    await openSecret(link.slice(0, -5));
  } catch (e) {
    refused = String(e.message).includes("truncated");
  }
  const id = new URL(link).pathname.split("/").pop();
  const meta = await api(`/api/v1/secrets/${id}`);
  check("truncated key refused, opening kept", refused && meta.status === 200 && (await meta.json()).openings === 1);
}

// ---- a passphrase given for a link without ".p" is refused before opening
{
  const link = await retry429(() => createSecret("no marker", { base: BASE }));
  let refused = false;
  try {
    await openSecret(link, { passphrase: "pw" });
  } catch (e) {
    refused = String(e.message).includes(".p");
  }
  const id = new URL(link).pathname.split("/").pop();
  const meta = await api(`/api/v1/secrets/${id}`);
  check("passphrase without .p refused, opening kept", refused && meta.status === 200);
}

// ---- v1 round trip with the Node reference client
{
  const text = `smoke ${Date.now()} · ünïcödé ✓`;
  const link = await retry429(() => createSecret(text, { base: BASE }));
  check("v1 create returns a link with key", /\/s\/[A-Za-z0-9_-]+#[A-Za-z0-9_-]{43}$/.test(link), link);
  const id = new URL(link).pathname.split("/").pop();
  const meta = await api(`/api/v1/secrets/${id}`);
  const metaBody = await meta.json();
  check("v1 meta -> 1 opening", meta.status === 200 && metaBody.openings === 1, JSON.stringify(metaBody));
  check("v1 open decrypts", (await retry429(() => openSecret(link))) === text);
  const again = await api(`/api/v1/secrets/${id}/open`, { method: "POST" });
  check("v1 second open -> 410", again.status === 410, `${again.status}`);
  const metaGone = await api(`/api/v1/secrets/${id}`);
  check("v1 meta after last open -> 404/410", [404, 410].includes(metaGone.status), `${metaGone.status}`);
}

// ---- passphrase, 2 openings: a wrong passphrase still uses one
{
  const link = await retry429(() => createSecret("with passphrase", { base: BASE, openings: 2, passphrase: "correct horse" }));
  check("passphrase link ends with .p", link.endsWith(".p"));
  let wrongFailed = false;
  try {
    await retry429(() => openSecret(link, { passphrase: "wrong" }));
  } catch (e) {
    wrongFailed = !String(e.message).includes("429");
  }
  check("wrong passphrase fails", wrongFailed);
  check("right passphrase decrypts", (await retry429(() => openSecret(link, { passphrase: "correct horse" }))) === "with passphrase");
}

// ---- legacy routes + the web app's crypto module (create like the old web app)
{
  const urlKey = await generateKey();
  const key = await deriveKeyWithPassphrase(urlKey, "pw");
  const payload = await encryptText("legacy web app", key);
  const res = await postJson("/api/secret", { ...payload, expirationHours: 1, nbOpenings: 2 });
  const { id } = await res.json();
  check("legacy create -> 200 {id}", res.status === 200 && typeof id === "string", `${res.status}`);
  const meta = await api(`/api/secret/${id}/meta`);
  check("legacy meta -> 200", meta.status === 200, `${meta.status}`);
  const fragment = buildFragment(await exportKeyB64(urlKey), true);
  const viaExample = await retry429(() => openSecret(`${BASE}/s/${id}#${fragment}`, { passphrase: "pw" }));
  check("web app secret opens with the reference client", viaExample === "legacy web app");
  const legacyOpen = await api(`/api/secret/${id}`, { method: "POST" });
  const sealed = await legacyOpen.json();
  const info = parseFragment(`#${fragment}`);
  const plain = await decryptText(sealed, await deriveKeyWithPassphrase(await importKeyB64(info.keyB64), "pw"));
  check("legacy open + web app decrypt", legacyOpen.status === 200 && plain === "legacy web app");
  const gone = await api(`/api/secret/${id}`, { method: "POST" });
  check("legacy open after last -> 410", gone.status === 410, `${gone.status}`);
}

// ---- reference client secret opens with the web app's crypto module
{
  const link = await retry429(() => createSecret("example to web app", { base: BASE }));
  const u = new URL(link);
  const res = await api(`/api/v1/secrets/${u.pathname.split("/").pop()}/open`, { method: "POST" });
  const info = parseFragment(u.hash);
  check("reference client secret decrypts in the web app", (await decryptText(await res.json(), await importKeyB64(info.keyB64))) === "example to web app");
}

// ---- Python reference client, both directions
try {
  const env = { ...process.env, SEAL_URL: BASE };
  const pyLink = await retry429(async () => execFileSync("python3", [PY, "create", "from python", "--hours", "1"], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim());
  check("python create -> link", pyLink.includes("/s/") && pyLink.includes("#"), pyLink);
  check("python secret opens in node", (await retry429(() => openSecret(pyLink))) === "from python");
  const jsLink = await retry429(() => createSecret("from node", { base: BASE, passphrase: "correct horse" }));
  const out = await retry429(async () => execFileSync("python3", [PY, "open", jsLink, "--passphrase", "correct horse"], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  check("node secret opens in python (passphrase)", out === "from node", out);
  let refused = false;
  try {
    execFileSync("python3", [PY, "create", "short", "--passphrase", "elevenchars"], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    refused = String(e.stderr).includes("at least 12");
  }
  check("python client refuses an 11-character passphrase", refused);
} catch (e) {
  check("python reference client", false, String(e.message).split("\n")[0]);
}

// ---- validation and errors
{
  const empty = await postJson("/api/v1/secrets", {});
  const emptyBody = await empty.json();
  check("v1 empty payload -> 400 with issues", empty.status === 400 && Array.isArray(emptyBody.issues), JSON.stringify(emptyBody));
  const badJson = await postJson("/api/v1/secrets", "{nope");
  check("invalid JSON -> 400", badJson.status === 400, `${badJson.status}`);
  const validIv = "A".repeat(16);
  const validCt = "B".repeat(24);
  const tooMany = await postJson("/api/v1/secrets", { iv: validIv, ciphertext: validCt, openings: 11 });
  check("openings 11 -> 400", tooMany.status === 400, `${tooMany.status}`);
  const typo = await postJson("/api/v1/secrets", { iv: validIv, ciphertext: validCt, nbOpenings: 2 });
  check("v1 unknown field -> 400", typo.status === 400, `${typo.status}`);
  const shortIv = await postJson("/api/v1/secrets", { iv: "AAAA", ciphertext: validCt });
  check("v1 IV that is not 12 bytes -> 400", shortIv.status === 400, `${shortIv.status}`);
  const noTag = await postJson("/api/v1/secrets", { iv: validIv, ciphertext: "BBBB" });
  check("v1 ciphertext shorter than the GCM tag -> 400", noTag.status === 400, `${noTag.status}`);
  const huge = await postJson("/api/v1/secrets", { iv: validIv, ciphertext: "a".repeat(300_001) });
  check("oversized body -> 413", huge.status === 413, `${huge.status}`);
  const chunks = () =>
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < 40; i++) controller.enqueue(new TextEncoder().encode("x".repeat(10_000)));
        controller.close();
      },
    });
  const chunked = await retry429(() =>
    fetch(`${BASE}/api/v1/secrets`, { method: "POST", headers: { ...UA, "content-type": "application/json" }, body: chunks(), duplex: "half" }),
  );
  check("oversized body without Content-Length -> 413", chunked.status === 413, `${chunked.status}`);
  const unknown = await api("/api/v1/secrets/doesNotExist1");
  check("unknown id -> 404", unknown.status === 404, `${unknown.status}`);
  const badId = await api("/api/v1/secrets/bad!id/open", { method: "POST" });
  check("malformed id open -> 410", badId.status === 410, `${badId.status}`);
  const wrongMethod = await api("/api/v1/secrets");
  check("GET on create -> 405", wrongMethod.status === 405 && wrongMethod.headers.get("allow") === "POST", `${wrongMethod.status}`);
  const index = await api("/api/v1");
  const indexBody = await index.json();
  check("GET /api/v1 points to the docs", index.status === 200 && indexBody.llms?.endsWith("/llms.txt"));
  check("API responses are no-store", index.headers.get("cache-control") === "no-store");
}

// ---- rate limit (opt-in: it blocks this IP for a minute)
if (args.includes("--rate-limit")) {
  await sleep(61_000);
  const statuses = [];
  for (let i = 0; i < 40; i++) {
    statuses.push((await fetch(`${BASE}/api/v1/secrets/doesNotExist1`, { headers: UA })).status);
  }
  const limited = statuses.indexOf(429);
  check("rate limit kicks in", limited > 0, statuses.join(","));
  if (limited > 0) console.log(`     first 429 after ${limited} requests`);
}

console.log(failures === 0 ? "\nall checks passed" : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
