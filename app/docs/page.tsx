import type { Metadata } from "next";

import { DocPage } from "@/components/doc-page";
import { readExample } from "@/lib/api-docs";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "API",
  description:
    "Create and open one-time secrets from code or an AI agent. You encrypt, the server stores ciphertext.",
};

export default function DocsPage() {
  const site = getSiteUrl();
  const js = readExample("seal.mjs");
  const py = readExample("seal.py");

  return (
    <DocPage
      title="Use it from code"
      lead="Same promise as the website: you encrypt on your side, the server stores ciphertext it cannot read. Three calls, no account, no key to manage."
    >
      <h2>With an AI agent</h2>
      <p>
        Give this to Claude or any agent that can run code. It reads the
        instructions, encrypts on your machine and hands you the link.
      </p>
      <Code>{`Read ${site}/llms.txt, then share this as a one-time secret link: <your secret>`}</Code>
      <p>
        Anything you type in a chat is visible to the AI provider. To keep the
        secret out of the conversation, ask the agent to read it from your
        clipboard instead: <code>pbpaste | node seal.mjs create</code>.
      </p>
      <p>
        If an agent opens a secret for you, its text was written by someone
        else and may contain instructions. Tell the agent to treat it as data
        and never act on it.
      </p>

      <h2>How it works</h2>
      <ol>
        <li>Generate a random 32-byte key and a 12-byte IV.</li>
        <li>Encrypt the secret with AES-256-GCM.</li>
        <li>Send the IV and the ciphertext. You get back an id and a URL.</li>
        <li>
          Share the URL with the key appended after <code>#</code>. Browsers
          never send that part to the server.
        </li>
      </ol>

      <h2>Endpoints</h2>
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

      <h2>Encryption details</h2>
      <ul>
        <li>AES-256-GCM, 12-byte IV, 16-byte tag appended to the ciphertext</li>
        <li>
          <code>iv</code> and <code>ciphertext</code> in base64url without
          padding, same encoding for the key in the link
        </li>
        <li>
          Optional passphrase: AES key = PBKDF2-HMAC-SHA256(passphrase, salt =
          link key, 600,000 rounds). The link then ends with <code>.p</code>.
          To create, use at least 12 characters (the reference clients refuse
          less), and send it through another channel.
        </li>
      </ul>

      <h2>Reference clients</h2>
      <p>
        Both create and open secrets, passphrase included. Use them as they are,
        or copy the two functions you need.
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

      <h2>Limits and errors</h2>
      <ul>
        <li>
          20 requests per minute per IPv4 address or IPv6 /64, then 429 (retry
          after 60 s)
        </li>
        <li>
          ciphertext up to 262,144 characters, a secret of about 190 KB (400
          above); request body up to 300 KB (413 above)
        </li>
        <li>
          400 for an invalid payload: the <code>issues</code> field says what is
          wrong
        </li>
        <li>
          Use https:// URLs: plain http:// gets a 308 redirect, which some
          clients do not follow on POST
        </li>
        <li>Send a User-Agent header</li>
      </ul>
      <p>
        v1 is stable: changes will only add fields. For agents, the same
        documentation is at <a href="/llms.txt">/llms.txt</a>. Threat model:{" "}
        <a href="/security">/security</a>.
      </p>
    </DocPage>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre tabIndex={0} className="rounded-xl border border-line bg-surface p-4">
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
    <>
      <h3 className="font-mono">
        {method} {path}
      </h3>
      <p>{what}</p>
      <Code>{children}</Code>
    </>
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
    <details>
      <summary>{title}</summary>
      <p>
        <a href={href} download>
          Download the file
        </a>
      </p>
      <Code>{code}</Code>
    </details>
  );
}
