#!/usr/bin/env node
// End-to-end checks against a running seal (wrangler dev or production).
//
//   node scripts/smoke.mjs [base-url] [--rate-limit]
//
// Uses the published reference clients and the web app's own crypto module,
// so docs, API and web app are checked against each other. Waits out 429s:
// the API allows 20 requests per minute per IP.

import { execFileSync } from "node:child_process";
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
  for (;;) {
    try {
      const result = await fn();
      if (result instanceof Response && result.status === 429) throw new Error("HTTP 429");
      return result;
    } catch (e) {
      if (!String(e.message).includes("429")) throw e;
      console.log("     rate limited, waiting 61 s");
      await sleep(61_000);
    }
  }
}

const api = (path, init = {}) =>
  retry429(() => fetch(`${BASE}${path}`, { ...init, headers: { ...UA, ...init.headers } }));
const postJson = (path, body) =>
  api(path, { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });

async function page(path, { html = true } = {}) {
  const res = await fetch(`${BASE}${path}`, { headers: UA });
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
for (const path of ["/", "/s/abcdefghijk", "/docs", "/security"]) {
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
  check("reveal page is the reveal UI", reveal.body.includes("sealed secret"));
  const missing = await page("/does-not-exist");
  check("unknown page -> 404 html", missing.res.status === 404 && missing.unsigned.length === 0, `${missing.res.status}`);
  const llms = await page("/llms.txt", { html: false });
  check("llms.txt -> text/plain with the API", llms.res.status === 200 && llms.res.headers.get("content-type")?.startsWith("text/plain") && llms.body.includes("/api/v1/secrets"));
  const ex = await page("/examples/seal.mjs", { html: false });
  check("examples/seal.mjs served", ex.res.status === 200 && ex.body.includes("createSecret"));
  const headersFile = await fetch(`${BASE}/_headers`, { headers: UA });
  check("_headers file not served", headersFile.status === 404, `${headersFile.status}`);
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

// ---- concurrent opens: exactly one wins
{
  const link = await retry429(() => createSecret("race", { base: BASE }));
  const id = new URL(link).pathname.split("/").pop();
  const results = await Promise.all(
    Array.from({ length: 5 }, () => fetch(`${BASE}/api/v1/secrets/${id}/open`, { method: "POST", headers: UA }).then((r) => r.status)),
  );
  const wins = results.filter((s) => s === 200).length;
  check("5 concurrent opens -> exactly one 200", wins === 1 && results.every((s) => s === 200 || s === 410 || s === 429), results.join(","));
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
  const pyLink = await retry429(async () => execFileSync("python3", [PY, "create", "from python", "--hours", "1"], { env, encoding: "utf8" }).trim());
  check("python create -> link", pyLink.includes("/s/") && pyLink.includes("#"), pyLink);
  check("python secret opens in node", (await retry429(() => openSecret(pyLink))) === "from python");
  const jsLink = await retry429(() => createSecret("from node", { base: BASE, passphrase: "pp" }));
  const out = execFileSync("python3", [PY, "open", jsLink, "--passphrase", "pp"], { env, encoding: "utf8" });
  check("node secret opens in python (passphrase)", out === "from node", out);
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
  const tooMany = await postJson("/api/v1/secrets", { iv: "aaaa", ciphertext: "bbbb", openings: 11 });
  check("openings 11 -> 400", tooMany.status === 400, `${tooMany.status}`);
  const huge = await postJson("/api/v1/secrets", { iv: "aaaa", ciphertext: "a".repeat(300_001) });
  check("oversized body -> 413", huge.status === 413, `${huge.status}`);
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
