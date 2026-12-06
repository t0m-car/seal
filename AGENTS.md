<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes: APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## How seal runs

- `app/` is a static export (`output: "export"`): no server code, no route handlers that read the request.
- `worker/` is the Cloudflare Worker: API (`worker/api.ts`), D1 queries (`worker/db.ts`), headers and the per-request CSP nonce added to every `<script>` (`worker/html.ts`), hourly purge (`scheduled`).
- Schema changes go in a new file under `migrations/`; `npm run deploy` applies them before deploying.
- After changing `wrangler.jsonc`, run `npm run types`.
- The API docs (`/docs`, `/llms.txt` from `lib/api-docs.ts`) and the reference clients (`public/examples/`) are a public contract: keep them in sync with `worker/api.ts`, and run `npm run smoke` against `npm run preview` before shipping.
