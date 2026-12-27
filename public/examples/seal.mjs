#!/usr/bin/env node
// seal reference client. Node 20+, no dependencies.
// Encrypts on your machine: the server only ever receives ciphertext.
//
//   node seal.mjs create "my secret" [--hours 24] [--openings 1] [--passphrase pw]
//   pbpaste | node seal.mjs create            # read the secret from stdin
//   node seal.mjs open "https://ots.nodeo.be/s/<id>#<key>" [--passphrase pw]
//
// SEAL_URL overrides the server (default https://ots.nodeo.be).

import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

const MIN_PASSPHRASE_LENGTH = 12;
const BASE = process.env.SEAL_URL ?? "https://ots.nodeo.be";
const HEADERS = { "content-type": "application/json", "user-agent": "seal-example/1" };

const b64url = (bytes) => Buffer.from(bytes).toString("base64url");
const unb64url = (text) => new Uint8Array(Buffer.from(text, "base64url"));

// The key in the link encrypts the secret, unless there is a passphrase:
// then AES key = PBKDF2-SHA256(passphrase, salt = link key, 600,000 rounds).
async function aesKey(linkKey, passphrase, usage) {
  if (!passphrase) {
    return crypto.subtle.importKey("raw", linkKey, "AES-GCM", false, [usage]);
  }
  const pw = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: linkKey, iterations: 600_000, hash: "SHA-256" },
    pw, { name: "AES-GCM", length: 256 }, false, [usage]);
}

export async function createSecret(text, { hours = 24, openings = 1, passphrase, base = BASE } = {}) {
  if (passphrase != null && passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new Error(`seal: the passphrase needs at least ${MIN_PASSPHRASE_LENGTH} characters`);
  }
  const linkKey = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await aesKey(linkKey, passphrase, "encrypt");
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, key, new TextEncoder().encode(text));

  const res = await fetch(`${base}/api/v1/secrets`, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify({
      iv: b64url(iv),
      ciphertext: b64url(new Uint8Array(ciphertext)),
      expirationHours: hours,
      openings,
    }),
  });
  if (!res.ok) throw new Error(`seal: HTTP ${res.status} ${await res.text()}`);
  const { url } = await res.json();
  // The key goes after "#": browsers never send that part to the server.
  return `${url}#${b64url(linkKey)}${passphrase ? ".p" : ""}`;
}

export async function openSecret(link, { passphrase } = {}) {
  const { origin, pathname, hash } = new URL(link);
  const id = pathname.split("/").filter(Boolean).pop();
  const fragment = hash.slice(1);
  const needsPassphrase = fragment.endsWith(".p");
  const keyText = needsPassphrase ? fragment.slice(0, -2) : fragment;
  // Checked before opening: a truncated link would otherwise burn the secret.
  if (!/^[A-Za-z0-9_-]{43}$/.test(keyText)) throw new Error("seal: the key after # is missing or truncated");
  if (needsPassphrase && !passphrase) throw new Error("seal: this link needs a passphrase");
  if (!needsPassphrase && passphrase) throw new Error('seal: passphrase given but the link has no ".p" ending; check the link');

  // Opening consumes one of the secret's openings, even if decryption fails later.
  const res = await fetch(`${origin}/api/v1/secrets/${id}/open`, { method: "POST", headers: HEADERS });
  if (res.status === 410) throw new Error("seal: already opened, expired or unknown");
  if (!res.ok) throw new Error(`seal: HTTP ${res.status} ${await res.text()}`);
  const { iv, ciphertext } = await res.json();

  const linkKey = unb64url(keyText);
  const key = await aesKey(linkKey, needsPassphrase ? passphrase : undefined, "decrypt");
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: unb64url(iv) }, key, unb64url(ciphertext));
  return new TextDecoder().decode(plaintext);
}

async function main(argv) {
  const [command, ...rest] = argv;
  const flags = {};
  const args = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].startsWith("--")) {
      const name = rest[i].slice(2);
      if (++i >= rest.length || /^--(hours|openings|passphrase)$/.test(rest[i])) throw new Error(`seal: --${name} needs a value`);
      flags[name] = rest[i];
    } else args.push(rest[i]);
  }
  if (command === "create") {
    let text = args[0];
    if (text === undefined) {
      const chunks = [];
      for await (const chunk of process.stdin) chunks.push(chunk);
      // `echo` and most pipes add a final newline that is not part of the secret.
      text = Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
    }
    console.log(await createSecret(text, {
      hours: flags.hours ? Number(flags.hours) : undefined,
      openings: flags.openings ? Number(flags.openings) : undefined,
      passphrase: flags.passphrase,
    }));
  } else if (command === "open" && args[0]) {
    process.stdout.write(await openSecret(args[0], { passphrase: flags.passphrase }));
  } else {
    console.error('usage: node seal.mjs create "text" | node seal.mjs open <link>');
    process.exit(2);
  }
}

function isMain() {
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false; // imported, or no script file (stdin, REPL)
  }
}

if (isMain()) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
