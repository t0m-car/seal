# Security model

seal is a zero-knowledge one-time secret sharing service. This document
describes precisely what the server can and cannot see, and what trust the
design still requires.

## Cryptography

- **AES-256-GCM** for symmetric encryption (authenticated, tampering detected)
- **PBKDF2-SHA256, 600,000 iterations** for combining a URL key with a
  passphrase (OWASP 2023 recommendation)
- All cryptographic operations use the browser's
  [Web Crypto API](https://developer.mozilla.org/docs/Web/API/Web_Crypto_API),
  with no third-party crypto library bundled

## What the server learns

| Data | Stored | Reason |
|---|---|---|
| Ciphertext | yes | Necessary for retrieval |
| IV (12 bytes, base64url) | yes | Necessary for decryption |
| Creation timestamp | yes | Diagnostics, cleanup |
| Expiration timestamp | yes | Auto-purge logic |
| Openings remaining | yes | Burn-on-read counter |
| Approximate plaintext size | inferable from ciphertext length | unavoidable |
| Client IP | not stored by seal | Rate-limit key at the edge; never written to the database or the Worker's logs (Cloudflare's own analytics still see it) |

## What the server cannot learn

- The plaintext message
- The decryption key (lives only in the URL fragment, which browsers do not
  transmit in HTTP requests)
- The passphrase, if one is set
- Whether decryption succeeded for the recipient

## Trust assumptions

The cryptographic guarantees rely on:

1. The JavaScript served to your browser matches the open-source code.
   Self-host or audit the bundle for the highest assurance. The public
   instance runs on Cloudflare (Workers + D1), which serves that code.
2. The browser's Web Crypto API implementation is not compromised.
3. The recipient's device is not compromised.
4. You share the URL through a channel the attacker does not control. If you
   send both the URL **and** a passphrase, send them through separate channels.

## Known limitations

- **Lose the fragment, lose the secret.** Many chat clients and email
  renderers strip URL fragments. Test your sharing path or use the "copy link"
  button.
- **Wrong passphrase consumes an opening.** The server cannot verify a
  passphrase without consuming a read, since it does not know the passphrase.
  The website keeps the ciphertext in memory, so a mistyped passphrase can be
  retried on the same page without consuming another one.
- **A weak passphrase can be guessed offline** by whoever has the link: the
  link lets them fetch the ciphertext, then nothing limits the guesses. The
  website and the reference clients ask for at least 12 characters; prefer a
  few random words. The server cannot enforce this on other clients.
- **An opened secret is untrusted text.** An AI agent that opens one must treat
  it as data: the sender may have written instructions in it.
- **JavaScript required** to decrypt.
- **Metadata leakage**: an observer with database access learns when secrets
  were created, when they expire, and roughly how large the plaintext was.
- **Rate limiting is per Cloudflare location** and approximate (Workers rate
  limiting binding), counted per IPv4 address or IPv6 /64: it slows abuse down,
  it does not guarantee an exact cap or stop someone with many networks.
- **Database history**: D1 keeps a point-in-time history (7 days on the free
  plan, 30 on paid) that cannot be turned off. A burned or expired secret's
  ciphertext stays in that history for that long. It is unreadable without
  the link, and only the account owner can restore it.
- **API clients** do their own encryption. Anything typed into an AI chat is
  visible to the AI provider: have an agent read secrets from a file or the
  clipboard rather than from the conversation.

## Reporting vulnerabilities

For non-sensitive issues, open a GitHub issue at
https://github.com/t0m-car/seal/issues.

For sensitive vulnerabilities (anything that could let an attacker read
secrets they should not be able to read), email **tom@tomca.be** privately
first, or open a private security advisory on GitHub. Coordinated
disclosure is appreciated; acknowledgment within 72 hours.
