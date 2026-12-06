import { z } from "zod";

import { consumeOpening, insertSecret, readMeta } from "./db";

const MAX_CIPHERTEXT_LENGTH = 262_144;
const MAX_BODY_LENGTH = 300_000;
const BASE64 = /^[A-Za-z0-9+/=_-]+$/;
const SECRET_ID = /^[A-Za-z0-9_-]{1,64}$/;

const iv = z.string().min(1).max(64).regex(BASE64);
const ciphertext = z.string().min(1).max(MAX_CIPHERTEXT_LENGTH).regex(BASE64);
const expirationHours = z.number().int().min(1).max(168);
const openings = z.number().int().min(1).max(10);

const createV1 = z.object({
  iv,
  ciphertext,
  expirationHours: expirationHours.default(24),
  openings: openings.default(1),
});

// Shape used by the web app before v1; kept for existing clients.
const createLegacy = z.object({
  iv,
  ciphertext,
  expirationHours,
  nbOpenings: openings,
});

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
  if (declared > MAX_BODY_LENGTH) {
    return json({ error: "Payload too large" }, 413);
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return json({ error: "Invalid body" }, 400);
  }
  if (raw.length > MAX_BODY_LENGTH) {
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
