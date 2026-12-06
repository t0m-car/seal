const ID_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const ID_LENGTH = 11;
const HOUR_MS = 3_600_000;

export type NewSecret = {
  iv: string;
  ciphertext: string;
  expirationHours: number;
  openings: number;
};

export type SecretMeta = { openings: number; expiresAt: string };

// 64 symbols, so `byte & 63` keeps every symbol equally likely (66 bits per id).
function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH));
  let id = "";
  for (const b of bytes) id += ID_ALPHABET[b & 63];
  return id;
}

export async function insertSecret(
  db: D1Database,
  secret: NewSecret,
  now = Date.now(),
): Promise<{ id: string; expiresAt: number }> {
  const expiresAt = now + secret.expirationHours * HOUR_MS;
  for (let attempt = 0; ; attempt++) {
    const id = newId();
    try {
      await db
        .prepare(
          "INSERT INTO secrets (id, iv, ciphertext, created_at, expires_at, openings) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        )
        .bind(id, secret.iv, secret.ciphertext, now, expiresAt, secret.openings)
        .run();
      return { id, expiresAt };
    } catch (e) {
      if (attempt < 2 && /UNIQUE|PRIMARY KEY/i.test(String(e))) continue;
      throw e;
    }
  }
}

export async function readMeta(
  db: D1Database,
  id: string,
  now = Date.now(),
): Promise<SecretMeta | "not-found" | "gone"> {
  const row = await db
    .prepare("SELECT openings, expires_at FROM secrets WHERE id = ?1")
    .bind(id)
    .first<{ openings: number; expires_at: number }>();
  if (!row) return "not-found";
  if (row.openings <= 0 || row.expires_at <= now) return "gone";
  return {
    openings: row.openings,
    expiresAt: new Date(row.expires_at).toISOString(),
  };
}

// One statement checks, decrements and reads: D1 runs writes one at a time,
// so two concurrent opens can never share the same opening.
export async function consumeOpening(
  db: D1Database,
  id: string,
  now = Date.now(),
): Promise<{ iv: string; ciphertext: string } | null> {
  const row = await db
    .prepare(
      "UPDATE secrets SET openings = openings - 1 WHERE id = ?1 AND expires_at > ?2 AND openings > 0 RETURNING iv, ciphertext, openings",
    )
    .bind(id, now)
    .first<{ iv: string; ciphertext: string; openings: number }>();
  if (!row) return null;
  if (row.openings === 0) {
    // A failed delete is harmless: a row at 0 openings can no longer be read,
    // and the hourly purge removes it.
    await db
      .prepare("DELETE FROM secrets WHERE id = ?1 AND openings <= 0")
      .bind(id)
      .run()
      .catch((e: unknown) => console.error("[seal:open] delete failed", String(e)));
  }
  return { iv: row.iv, ciphertext: row.ciphertext };
}

export async function purgeExpired(
  db: D1Database,
  now = Date.now(),
): Promise<number> {
  const result = await db
    .prepare("DELETE FROM secrets WHERE expires_at <= ?1 OR openings <= 0")
    .bind(now)
    .run();
  return result.meta.changes;
}
