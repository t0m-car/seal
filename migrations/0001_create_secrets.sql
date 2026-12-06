-- Ciphertext only: the key never reaches the server (it lives in the URL fragment).
-- Times are Unix epoch milliseconds.
CREATE TABLE secrets (
  id          TEXT PRIMARY KEY,
  iv          TEXT NOT NULL,
  ciphertext  TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  openings    INTEGER NOT NULL CHECK (openings >= 0)
);

CREATE INDEX secrets_expires_at ON secrets (expires_at);
