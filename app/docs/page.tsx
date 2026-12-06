import type { Metadata } from "next";
import { Bot, Download } from "lucide-react";

import { readExample } from "@/lib/api-docs";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "api",
  description:
    "Create and open one-time secrets from code or an AI agent. You encrypt, the server stores ciphertext.",
};

const LINK =
  "text-foreground hover:text-primary border-border-strong hover:border-primary border-b pb-px transition-colors";

export default function DocsPage() {
  const site = getSiteUrl();
  const js = readExample("seal.mjs");
  const py = readExample("seal.py");

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-3">
        <div className="font-mono text-fg-dim text-[11px] tracking-[0.14em] uppercase">
          api · v1
        </div>
        <h1>Use seal from code.</h1>
        <p className="text-fg-muted max-w-[600px] text-base leading-relaxed">
          Same promise as the web app: you encrypt on your side, the server
          stores ciphertext it cannot read. Three calls, no account, no key to
          manage.
        </p>
      </section>

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-bg-elev p-[18px_20px]">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-primary">
          <Bot className="size-3.5" />
          with an ai agent
        </div>
        <p className="text-fg-muted text-[14.5px] leading-relaxed">
          Give this to Claude or any agent that can run code. It reads the
          instructions, encrypts on your machine and hands you the link.
        </p>
        <Code>{`Read ${site}/llms.txt, then share this as a one-time seal link: <your secret>`}</Code>
        <p className="text-fg-muted text-[13.5px] leading-relaxed">
          Anything you type in a chat is visible to the AI provider. To keep
          the secret out of the conversation, ask the agent to read it from
          your clipboard instead:{" "}
          <span className="font-mono text-foreground">
            pbpaste | node seal.mjs create
          </span>
          .
        </p>
      </div>

      <div className="flex flex-col">
        <Section num="01" title="How it works">
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li>Generate a random 32-byte key and a 12-byte IV.</li>
            <li>Encrypt the secret with AES-256-GCM.</li>
            <li>
              Send the IV and the ciphertext. You get back an id and a URL.
            </li>
            <li>
              Share the URL with the key appended after{" "}
              <span className="font-mono text-foreground">#</span>. Browsers
              never send that part to the server.
            </li>
          </ol>
        </Section>

        <Section num="02" title="Endpoints">
          <Endpoint
            method="POST"
            path="/api/v1/secrets"
            what="Store a secret. expirationHours 1–168 (default 24), openings 1–10 (default 1)."
          >
            {`{ "iv": "…", "ciphertext": "…", "expirationHours": 24, "openings": 1 }

201 { "id": "k8Fq2mXp9aL", "url": "${site}/s/k8Fq2mXp9aL",
      "expiresAt": "2026-12-07T14:00:00.000Z", "openings": 1 }`}
          </Endpoint>
          <Endpoint
            method="GET"
            path="/api/v1/secrets/:id"
            what="Status, without using an opening."
          >
            {`200 { "openings": 1, "expiresAt": "2026-12-07T14:00:00.000Z" }
404 unknown or fully opened · 410 expired (404 once purged, within the hour)`}
          </Endpoint>
          <Endpoint
            method="POST"
            path="/api/v1/secrets/:id/open"
            what="Get the ciphertext. Uses up one opening; the secret is deleted after the last one."
          >
            {`200 { "iv": "…", "ciphertext": "…" }
410 opened, expired or unknown`}
          </Endpoint>
        </Section>

        <Section num="03" title="Encryption details">
          <ul className="sec-list" data-tone="ok">
            <li>AES-256-GCM, 12-byte IV, 16-byte tag appended to the ciphertext</li>
            <li>
              <span className="font-mono text-foreground">iv</span> and{" "}
              <span className="font-mono text-foreground">ciphertext</span> in
              base64url without padding, same encoding for the key in the link
            </li>
            <li>
              Optional passphrase: AES key = PBKDF2-HMAC-SHA256(passphrase,
              salt = link key, 600,000 rounds). The link then ends with{" "}
              <span className="font-mono text-foreground">.p</span>. Send the
              passphrase through another channel.
            </li>
          </ul>
        </Section>

        <Section num="04" title="Reference clients">
          <p>
            Both create and open secrets, passphrase included. Use them as
            they are, or copy the two functions you need.
          </p>
          <Example
            title="seal.mjs · Node 20+, no dependencies"
            href="/examples/seal.mjs"
            code={js}
          />
          <Example
            title="seal.py · Python 3.9+, pip install cryptography"
            href="/examples/seal.py"
            code={py}
          />
        </Section>

        <Section num="05" title="Limits and errors">
          <ul className="sec-list" data-tone="warn">
            <li>20 requests per minute per IP, then 429 (retry after 60 s)</li>
            <li>
              ciphertext up to 262,144 characters, a secret of about 190 KB
              (400 above); request body up to 300 KB (413 above)
            </li>
            <li>
              400 for an invalid payload: the{" "}
              <span className="font-mono text-foreground">issues</span> field
              says what is wrong
            </li>
            <li>Send a User-Agent header</li>
          </ul>
        </Section>
      </div>

      <div className="border-border flex flex-col gap-2 border-t pt-4 text-fg-muted text-[13px] leading-relaxed">
        <p>
          v1 is stable: changes will only add fields. For agents, the same
          documentation is at{" "}
          <a className={LINK} href="/llms.txt">
            /llms.txt
          </a>
          . Threat model:{" "}
          <a className={LINK} href="/security">
            /security
          </a>
          .
        </p>
      </div>
    </div>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="bg-surface-2 border-border max-w-full overflow-x-auto rounded-lg border p-3.5 font-mono text-[12px] leading-relaxed text-foreground">
      {children}
    </pre>
  );
}

function Endpoint({
  method,
  path,
  what,
  children,
}: {
  method: string;
  path: string;
  what: string;
  children: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="font-mono text-primary text-[12px] font-semibold">
          {method}
        </span>
        <span className="font-mono text-foreground text-[13px]">{path}</span>
      </div>
      <p className="text-[13.5px]">{what}</p>
      <Code>{children}</Code>
    </div>
  );
}

function Example({
  title,
  href,
  code,
}: {
  title: string;
  href: string;
  code: string;
}) {
  return (
    <details className="border-border rounded-lg border">
      <summary className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 font-mono text-[12px] text-foreground">
        <span>{title}</span>
        <a
          href={href}
          download
          className="text-fg-muted hover:text-foreground inline-flex items-center gap-1.5 transition-colors"
        >
          <Download className="size-3" />
          download
        </a>
      </summary>
      <div className="border-border border-t p-2">
        <Code>{code}</Code>
      </div>
    </details>
  );
}

function Section({
  num,
  title,
  children,
}: {
  num: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-6 first:border-t-0 first:pt-2">
      <div className="flex items-center gap-2.5 font-mono text-[11.5px] font-medium uppercase tracking-[0.08em] text-fg-dim">
        <span className="inline-grid place-items-center size-[22px] rounded-full border border-border font-mono text-[10px] text-fg-muted">
          {num}
        </span>
        <span>chapter</span>
      </div>
      <h2 className="text-[22px] font-medium tracking-tight">{title}</h2>
      <div className="flex flex-col gap-4 text-fg-muted text-[14.5px] leading-relaxed">
        {children}
      </div>
    </div>
  );
}
