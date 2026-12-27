#!/usr/bin/env python3
"""seal reference client. Python 3.9+, `pip install cryptography`.

Encrypts on your machine: the server only ever receives ciphertext.

    python3 seal.py create "my secret" [--hours 24] [--openings 1] [--passphrase pw]
    pbpaste | python3 seal.py create          # read the secret from stdin
    python3 seal.py open "https://ots.nodeo.be/s/<id>#<key>" [--passphrase pw]

SEAL_URL overrides the server (default https://ots.nodeo.be).
"""
import argparse
import base64
import json
import os
import re
import sys
import urllib.error
import urllib.request
from urllib.parse import urlsplit

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

MIN_PASSPHRASE_LENGTH = 12
BASE = os.environ.get("SEAL_URL", "https://ots.nodeo.be")
HEADERS = {"content-type": "application/json", "user-agent": "seal-example/1"}


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def unb64url(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def aes_key(link_key: bytes, passphrase=None) -> bytes:
    """The link key encrypts the secret, unless there is a passphrase:
    then AES key = PBKDF2-SHA256(passphrase, salt = link key, 600,000 rounds)."""
    if not passphrase:
        return link_key
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=link_key, iterations=600_000)
    return kdf.derive(passphrase.encode())


def post(url: str, body=None) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method="POST", headers=HEADERS)
    try:
        with urllib.request.urlopen(req) as res:
            return json.load(res)
    except urllib.error.HTTPError as e:
        if e.code == 410:
            raise SystemExit("seal: already opened, expired or unknown")
        raise SystemExit(f"seal: HTTP {e.code} {e.read().decode()}")


def create_secret(text: str, hours=24, openings=1, passphrase=None, base=BASE) -> str:
    if passphrase is not None and len(passphrase) < MIN_PASSPHRASE_LENGTH:
        raise SystemExit(f"seal: the passphrase needs at least {MIN_PASSPHRASE_LENGTH} characters")
    link_key = os.urandom(32)
    iv = os.urandom(12)
    ciphertext = AESGCM(aes_key(link_key, passphrase)).encrypt(iv, text.encode(), None)
    created = post(f"{base}/api/v1/secrets", {
        "iv": b64url(iv),
        "ciphertext": b64url(ciphertext),
        "expirationHours": hours,
        "openings": openings,
    })
    # The key goes after "#": browsers never send that part to the server.
    return f"{created['url']}#{b64url(link_key)}{'.p' if passphrase else ''}"


def open_secret(link: str, passphrase=None) -> str:
    parts = urlsplit(link)
    secret_id = parts.path.rstrip("/").split("/")[-1]
    fragment = parts.fragment
    needs_passphrase = fragment.endswith(".p")
    key_text = fragment[:-2] if needs_passphrase else fragment
    # Checked before opening: a truncated link would otherwise burn the secret.
    if not re.fullmatch(r"[A-Za-z0-9_-]{43}", key_text):
        raise SystemExit("seal: the key after # is missing or truncated")
    if needs_passphrase and not passphrase:
        raise SystemExit("seal: this link needs a passphrase")
    if passphrase and not needs_passphrase:
        raise SystemExit('seal: passphrase given but the link has no ".p" ending; check the link')
    # Opening consumes one of the secret's openings, even if decryption fails later.
    sealed = post(f"{parts.scheme}://{parts.netloc}/api/v1/secrets/{secret_id}/open")
    link_key = unb64url(key_text)
    key = aes_key(link_key, passphrase if needs_passphrase else None)
    return AESGCM(key).decrypt(unb64url(sealed["iv"]), unb64url(sealed["ciphertext"]), None).decode()


def main() -> None:
    parser = argparse.ArgumentParser(description="seal reference client")
    sub = parser.add_subparsers(dest="command", required=True)
    create = sub.add_parser("create")
    create.add_argument("text", nargs="?")
    create.add_argument("--hours", type=int, default=24)
    create.add_argument("--openings", type=int, default=1)
    create.add_argument("--passphrase")
    opener = sub.add_parser("open")
    opener.add_argument("link")
    opener.add_argument("--passphrase")
    args = parser.parse_args()

    if args.command == "create":
        # `echo` and most pipes add a final newline that is not part of the secret.
        text = args.text if args.text is not None else sys.stdin.read().removesuffix("\n").removesuffix("\r")
        print(create_secret(text, args.hours, args.openings, args.passphrase))
    else:
        sys.stdout.write(open_secret(args.link, args.passphrase))


if __name__ == "__main__":
    main()
