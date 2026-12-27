"use client";

import { useState, type FormEvent } from "react";

import { useLang } from "@/components/lang";
import { Card, Hero } from "@/components/stage";
import { Button, TextButton } from "@/components/ui/button";
import { CopyButton, useCopy } from "@/components/ui/copy-button";
import { PasswordField } from "@/components/ui/password-field";
import {
  buildFragment,
  deriveKeyWithPassphrase,
  encryptText,
  exportKeyB64,
  generateKey,
} from "@/lib/crypto.client";
import { EXPIRY_HOURS, formatDuration } from "@/lib/i18n";

const MAX_MESSAGE_LENGTH = 65_536;
const MIN_PASSWORD_LENGTH = 12;
const MAX_OPENINGS = 10;

type FormError =
  | "emptyMessage"
  | "longMessage"
  | "shortPassword"
  | "failed"
  | "tooMany";

type CreatedLink = {
  url: string;
  hasPassword: boolean;
};

export function CreateSecret() {
  const [link, setLink] = useState<CreatedLink | null>(null);
  const [returning, setReturning] = useState(false);

  if (link) {
    return (
      <LinkReady
        link={link}
        onReset={() => {
          setReturning(true);
          setLink(null);
        }}
      />
    );
  }
  return <CreateForm takeFocus={returning} onCreated={setLink} />;
}

function CreateForm({
  takeFocus,
  onCreated,
}: {
  takeFocus: boolean;
  onCreated: (link: CreatedLink) => void;
}) {
  const { lang, t } = useLang();
  const [message, setMessage] = useState("");
  const [expirationHours, setExpirationHours] = useState(24);
  const [openings, setOpenings] = useState(1);
  const [protect, setProtect] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [busy, setBusy] = useState(false);

  function refuse(reason: FormError, fieldId: string) {
    setError(reason);
    document.getElementById(fieldId)?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!message.trim()) return refuse("emptyMessage", "message");
    if (message.length > MAX_MESSAGE_LENGTH) {
      return refuse("longMessage", "message");
    }
    if (protect && password.length < MIN_PASSWORD_LENGTH) {
      return refuse("shortPassword", "password");
    }

    setError(null);
    setBusy(true);
    try {
      const linkKey = await generateKey();
      const key = protect
        ? await deriveKeyWithPassphrase(linkKey, password)
        : linkKey;
      const payload = await encryptText(message, key);
      const res = await fetch("/api/v1/secrets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, expirationHours, openings }),
      });
      if (!res.ok) {
        setError(res.status === 429 ? "tooMany" : "failed");
        return;
      }
      const { id } = (await res.json()) as { id: string };
      const fragment = buildFragment(await exportKeyB64(linkKey), protect);
      onCreated({
        url: `${window.location.origin}/s/${id}#${fragment}`,
        hasPassword: protect,
      });
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  const messageError =
    error === "emptyMessage" || error === "longMessage"
      ? t.create[error]
      : undefined;

  return (
    <Hero
      title={t.create.title}
      lead={t.create.lead}
      takeFocus={takeFocus}
      aside={
        <>
          <ol className="steps">
            {t.create.how.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="privacy">{t.create.privacy}</p>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="grid gap-5">
        <div>
          <label htmlFor="message">{t.create.message}</label>
          <textarea
            id="message"
            className="field"
            placeholder={t.create.placeholder}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setError(null);
            }}
            aria-invalid={Boolean(messageError)}
            aria-describedby={messageError ? "message-error" : undefined}
          />
          {messageError && (
            <p id="message-error" className="field-error" role="alert">
              {messageError}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 items-end gap-4">
          <div>
            <label htmlFor="expires">{t.create.expires}</label>
            <select
              id="expires"
              className="field"
              value={expirationHours}
              onChange={(e) => setExpirationHours(Number(e.target.value))}
            >
              {EXPIRY_HOURS.map((hours) => (
                <option key={hours} value={hours}>
                  {formatDuration(lang, hours)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="views">{t.create.views}</label>
            <select
              id="views"
              className="field"
              value={openings}
              onChange={(e) => setOpenings(Number(e.target.value))}
            >
              {Array.from({ length: MAX_OPENINGS }, (_, i) => i + 1).map(
                (n) => (
                  <option key={n} value={n}>
                    {t.create.viewCount(n)}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        <div className="grid gap-3">
          <label className="switch-row">
            {t.create.protect}
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={protect}
              onChange={(e) => {
                setProtect(e.target.checked);
                setPassword("");
                setError(null);
              }}
            />
          </label>
          {protect && (
            <PasswordField
              hideLabel
              autoFocus
              placeholder={t.create.passwordHint}
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              error={
                error === "shortPassword" ? t.create.shortPassword : undefined
              }
            />
          )}
        </div>

        <div>
          <Button type="submit" disabled={busy}>
            {busy ? t.create.submitting : t.create.submit}
          </Button>
          {(error === "failed" || error === "tooMany") && (
            <p className="field-error" role="alert">
              {error === "tooMany" ? t.tooMany : t.create.failed}
            </p>
          )}
        </div>
      </form>
    </Hero>
  );
}

function LinkReady({
  link,
  onReset,
}: {
  link: CreatedLink;
  onReset: () => void;
}) {
  const { t } = useLang();
  const clipboard = useCopy(link.url);
  return (
    <Card title={t.link.title} lead={t.link.lead}>
      <input
        className="field"
        aria-label={t.link.label}
        readOnly
        value={link.url}
        onFocus={(e) => e.target.select()}
        onClick={clipboard.copy}
      />
      <CopyButton {...clipboard} label={t.link.copy} />
      {link.hasPassword && <p className="note">{t.link.password}</p>}
      <TextButton onClick={onReset}>{t.link.again}</TextButton>
    </Card>
  );
}
