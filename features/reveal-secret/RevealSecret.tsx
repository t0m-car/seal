"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";

import { useLang } from "@/components/lang";
import { Card } from "@/components/stage";
import { Button, HomeLink } from "@/components/ui/button";
import { CopyButton, useCopy } from "@/components/ui/copy-button";
import { PasswordField } from "@/components/ui/password-field";
import {
  decryptText,
  deriveKeyWithPassphrase,
  importKeyB64,
  parseFragment,
  type EncryptedPayload,
  type FragmentInfo,
} from "@/lib/crypto.client";

type State =
  | { kind: "loading" }
  | { kind: "gone" | "incomplete" | "damaged" }
  | { kind: "ready"; id: string; info: FragmentInfo }
  | { kind: "read"; plaintext: string };

type OpenError = "wrongPassword" | "failed" | "tooMany";

// A 32-byte key in base64url without padding. A truncated key is caught here,
// before an opening is spent on a secret that could not be decrypted.
const LINK_KEY = /^[A-Za-z0-9_-]{43}$/;

// Reveal links are /s/<id>; one static page serves them all.
function idFromPath(pathname: string): string | null {
  return pathname.match(/^\/s\/([A-Za-z0-9_-]+)\/?$/)?.[1] ?? null;
}

async function loadState(): Promise<State> {
  const id = idFromPath(window.location.pathname);
  if (!id) return { kind: "gone" };
  const info = parseFragment(window.location.hash);
  if (!info || !LINK_KEY.test(info.keyB64)) return { kind: "incomplete" };
  try {
    const res = await fetch(`/api/v1/secrets/${id}`);
    if (res.status === 404 || res.status === 410) return { kind: "gone" };
  } catch {
    // The status could not be loaded; opening may still work.
  }
  return { kind: "ready", id, info };
}

export function RevealSecret() {
  const { t } = useLang();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let current = true;
    loadState().then((next) => {
      if (current) setState(next);
    });
    return () => {
      current = false;
    };
  }, []);

  switch (state.kind) {
    case "loading":
      return (
        <div className="grid flex-1 place-items-center" role="status">
          <Loader2 className="size-7 animate-spin" />
          <span className="sr-only">{t.open.loading}</span>
        </div>
      );
    case "gone":
    case "incomplete":
    case "damaged":
      return (
        <Card
          key={state.kind}
          title={t[state.kind].title}
          lead={t[state.kind].lead}
        >
          <HomeLink>{t.send}</HomeLink>
        </Card>
      );
    case "ready":
      return <OpenMessage {...state} onDone={setState} />;
    case "read":
      return <ReadMessage plaintext={state.plaintext} />;
  }
}

function OpenMessage({
  id,
  info,
  onDone,
}: {
  id: string;
  info: FragmentInfo;
  onDone: (state: State) => void;
}) {
  const { t } = useLang();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<OpenError | null>(null);
  const [busy, setBusy] = useState(false);
  // Fetching the ciphertext spends an opening, maybe the last one. It is kept
  // so that a mistyped password can be corrected without spending another.
  const fetched = useRef<EncryptedPayload | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const failure = await open();
    if (failure) {
      setError(failure);
      setBusy(false);
      if (failure === "wrongPassword") {
        document.getElementById("password")?.focus();
      }
    }
  }

  async function open(): Promise<OpenError | null> {
    if (!fetched.current) {
      try {
        const res = await fetch(`/api/v1/secrets/${id}/open`, {
          method: "POST",
        });
        if (res.status === 410) {
          onDone({ kind: "gone" });
          return null;
        }
        if (!res.ok) return res.status === 429 ? "tooMany" : "failed";
        fetched.current = (await res.json()) as EncryptedPayload;
      } catch {
        return "failed";
      }
    }
    try {
      const linkKey = await importKeyB64(info.keyB64);
      const key = info.hasPassphrase
        ? await deriveKeyWithPassphrase(linkKey, password)
        : linkKey;
      const plaintext = await decryptText(fetched.current, key);
      onDone({ kind: "read", plaintext });
    } catch {
      if (info.hasPassphrase) return "wrongPassword";
      onDone({ kind: "damaged" });
    }
    return null;
  }

  return (
    <Card title={t.open.title}>
      <form onSubmit={submit} noValidate className="grid gap-5">
        {info.hasPassphrase && (
          <PasswordField
            placeholder={t.open.passwordHint}
            autoComplete="off"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            error={error === "wrongPassword" ? t.open.wrongPassword : undefined}
          />
        )}
        <div>
          <Button
            type="submit"
            disabled={busy || (info.hasPassphrase && !password)}
          >
            {busy ? t.open.submitting : t.open.submit}
          </Button>
          {(error === "failed" || error === "tooMany") && (
            <p className="field-error" role="alert">
              {error === "tooMany" ? t.tooMany : t.open.failed}
            </p>
          )}
        </div>
      </form>
    </Card>
  );
}

function ReadMessage({ plaintext }: { plaintext: string }) {
  const { t } = useLang();
  const clipboard = useCopy(plaintext);
  return (
    <Card title={t.read.title} lead={t.read.lead}>
      <div className="message" tabIndex={0}>
        {plaintext}
      </div>
      <CopyButton {...clipboard} label={t.read.copy} />
      <HomeLink>{t.send}</HomeLink>
    </Card>
  );
}
