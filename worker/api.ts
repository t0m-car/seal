import { z } from "zod";

import { consumeOpening, insertSecret, readMeta } from "./db";

const MAX_CIPHERTEXT_LENGTH = 262_144;
const MAX_BODY_BYTES = 300_000;
const SECRET_ID = /^[A-Za-z0-9_-]{1,64}$/;

const expirationHours = z.number().int().min(1).max(168);
const openings = z.number().int().min(1).max(10);

// v1 only accepts what can decrypt: base64url without padding, a 12-byte IV
// (16 chars) and at least the 16-byte GCM tag (22 chars).
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const createV1 = z.object({
  iv: z.string().regex(/^[A-Za-z0-9_-]{16}$/, "must be 12 bytes, base64url without padding"),
  ciphertext: z
    .string()
    .min(22, "must include the 16-byte GCM tag")
    .max(MAX_CIPHERTEXT_LENGTH)
    .regex(BASE64URL, "must be base64url without padding")
    .refine((s) => s.length % 4 !== 1, "is not valid base64url"),
  expirationHours: expirationHours.default(24),
  openings: openings.default(1),
}).strict();

// Shape used by the web app before v1, validated as loosely as before; kept
// for existing clients.
const BASE64 = /^[A-Za-z0-9+/=_-]+$/;
const createLegacy = z.object({
  iv: z.string().min(1).max(64).regex(BASE64),
  ciphertext: z.string().min(1).max(MAX_CIPHERTEXT_LENGTH).regex(BASE64),
  expirationHours,
  nbOpenings: openings,
});

// Reads the body without ever holding more than the cap; null when over it.
async function readBodyCapped(request: Request): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

type Version = "v1" | "legacy";

function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", ...headers },
  });
}

function methodNotAllowed(allow: string): Response {
  return json({ error: "Method not allowed" }, 405, { allow });
}

export async function handleApi(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response> {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const { success } = await env.RATE_LIMITER.limit({ key: ip });
  if (!success) {
    return json({ error: "Too many requests" }, 429, { "retry-after": "60" });
  }

  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;
  let m: RegExpMatchArray | null;

  if (path === "/api/v1") {
    if (method !== "GET") return methodNotAllowed("GET");
    return json({
      name: "seal",
      version: "v1",
      docs: `${url.origin}/docs`,
      llms: `${url.origin}/llms.txt`,
    });
  }
  if (path === "/api/v1/secrets") {
    if (method !== "POST") return methodNotAllowed("POST");
    return create(request, env, url, "v1");
  }
  if ((m = path.match(/^\/api\/v1\/secrets\/([^/]+)$/))) {
    if (method !== "GET") return methodNotAllowed("GET");
    return meta(env, m[1]);
  }
  if ((m = path.match(/^\/api\/v1\/secrets\/([^/]+)\/open$/))) {
    if (method !== "POST") return methodNotAllowed("POST");
    return open(env, m[1]);
  }

  if (path === "/api/secret") {
    if (method !== "POST") return methodNotAllowed("POST");
    return create(request, env, url, "legacy");
  }
  if ((m = path.match(/^\/api\/secret\/([^/]+)\/meta$/))) {
    if (method !== "GET") return methodNotAllowed("GET");
    return meta(env, m[1]);
  }
  if ((m = path.match(/^\/api\/secret\/([^/]+)$/))) {
    if (method !== "POST") return methodNotAllowed("POST");
    return open(env, m[1]);
  }

  return json({ error: "Not found" }, 404);
}

async function create(
  request: Request,
  env: Env,
  url: URL,
  version: Version,
): Promise<Response> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) {
    return json({ error: "Payload too large" }, 413);
  }

  let raw: string | null;
  try {
    raw = await readBodyCapped(request);
  } catch {
    return json({ error: "Invalid body" }, 400);
  }
  if (raw === null) {
    return json({ error: "Payload too large" }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  let input: { iv: string; ciphertext: string; expirationHours: number; openings: number };
  if (version === "v1") {
    const parsed = createV1.safeParse(body);
    if (!parsed.success) {
      return json(
        {
          error: "Invalid payload",
          issues: parsed.error.issues.map(
            (i) => `${i.path.join(".") || "body"}: ${i.message}`,
          ),
        },
        400,
      );
    }
    input = parsed.data;
  } else {
    const parsed = createLegacy.safeParse(body);
    if (!parsed.success) return json({ error: "Invalid payload" }, 400);
    const { nbOpenings, ...rest } = parsed.data;
    input = { ...rest, openings: nbOpenings };
  }

  try {
    const { id, expiresAt } = await insertSecret(env.DB, input);
    if (version === "legacy") return json({ id });
    return json(
      {
        id,
        url: `${url.origin}/s/${id}`,
        expiresAt: new Date(expiresAt).toISOString(),
        openings: input.openings,
      },
      201,
    );
  } catch (e) {
    console.error("[seal:create]", String(e));
    return json({ error: "Internal error" }, 500);
  }
}

async function meta(env: Env, id: string): Promise<Response> {
  if (!SECRET_ID.test(id)) return json({ error: "Not found" }, 404);
  try {
    const result = await readMeta(env.DB, id);
    if (result === "not-found") return json({ error: "Not found" }, 404);
    if (result === "gone") return json({ error: "Gone" }, 410);
    return json(result);
  } catch (e) {
    console.error("[seal:meta]", String(e));
    return json({ error: "Internal error" }, 500);
  }
}

async function open(env: Env, id: string): Promise<Response> {
  if (!SECRET_ID.test(id)) return json({ error: "Secret unavailable" }, 410);
  try {
    const secret = await consumeOpening(env.DB, id);
    if (!secret) return json({ error: "Secret unavailable" }, 410);
    return json(secret);
  } catch (e) {
    console.error("[seal:open]", String(e));
    return json({ error: "Internal error" }, 500);
  }
}
