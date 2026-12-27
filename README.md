# seal

Zero-knowledge, one-time secret sharing.

Type a message, get a link. The recipient opens it once, and the secret
disappears. The server stores opaque ciphertext and never sees the
plaintext or the decryption key.

## How it works

```
sender                                  server                 recipient
  │                                       │                        │
  ├─ generate random AES-256 key in browser
  ├─ encrypt message client-side (AES-GCM)
  ├─ POST { iv, ciphertext } ───────────► │
  │                                       │ store opaque blob
  │ ◄─── { id } ──────────────────────────┤
  │                                       │
  ├─ build URL: /s/{id}#<key>             │
  └─ share full URL ─────────────────────────────────────────────► │
                                          │                        │
                                          │ ◄── POST /api/v1/secrets/{id}/open
                                          │  (atomic decrement)
                                          ├─── { iv, ciphertext } ►│
                                          │                        ├─ decrypt with key
                                          │                        │  from URL fragment
                                          │                        └─ show plaintext
```

The key lives in the URL fragment (`#...`). Browsers never transmit fragments
to servers, so the server has no way to learn it.

See [SECURITY.md](./SECURITY.md) for the full threat model.

## API

Scripts and AI agents can create and open secrets too: same encryption, done
on their side. The docs are served by the app itself: `/docs` for humans,
`/llms.txt` for agents, and two reference clients with no setup
(`public/examples/seal.mjs`, `public/examples/seal.py`).

```bash
node public/examples/seal.mjs create "my secret"     # prints the link
node public/examples/seal.mjs open "<link>"          # prints the secret
```

## Stack

- Next.js 16 static export (App Router), TypeScript, Tailwind v4
- One Cloudflare Worker (`worker/`) serves the pages and the API, sets the
  security headers and a per-request CSP nonce, and picks French or English
  (`lang` cookie, then `Accept-Language`)
- Cloudflare D1 (SQLite) for the ciphertexts, an hourly Cron Trigger purges
  expired ones, the Workers rate limiting binding limits each client
- Web Crypto API (AES-256-GCM, PBKDF2-SHA256 for passphrases)

## Run locally

```bash
git clone https://github.com/t0m-car/seal
cd seal
npm install
npm run preview   # build, create the local D1 database, serve on http://localhost:8787
npm run smoke     # end-to-end checks against it (another terminal)
```

For UI work with hot reload, run `npm run dev:api` (Worker on :8787) and
`npm run dev` (Next on :3000, proxies `/api` to the Worker).

## Deploy

On Cloudflare, free plan. Once per account:

```bash
npx wrangler d1 create seal --location weur   # put the id in wrangler.jsonc
```

Then each release:

```bash
npm run deploy    # build, apply D1 migrations, deploy the Worker
```

`NEXT_PUBLIC_SITE_URL` (default `https://ots.nodeo.be`) sets the origin used in
metadata and docs at build time. Custom domains are the `routes` of
`wrangler.jsonc`. `npm run smoke https://your.domain` checks a deployment.

## Features

- **Zero-knowledge:** AES-256-GCM client-side encryption, key never sent to server
- **Optional passphrase:** combine URL key with a passphrase via PBKDF2-SHA256 (600k iterations)
- **Configurable lifetime:** 1 hour to 7 days
- **Configurable openings:** 1 to 10 reads before the secret self-destructs
- **Atomic decrement:** one SQL statement checks, decrements and reads
- **Auto cleanup:** hourly purge of expired records
- **Rate limit:** 20 API requests per minute per IPv4 address or IPv6 /64

## Contributing

Issues and PRs welcome. Please read [SECURITY.md](./SECURITY.md) before
proposing changes to the crypto path.

## License

[MIT](./LICENSE) © Tom Cardoen
