import type { Metadata } from "next";

import { DocPage } from "@/components/doc-page";
import { SOURCE_URL } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Security",
  description: "What the server can and cannot see, and what you still trust.",
};

const REVIEW_DATE = "2026-12-27";

const VIEWS = [
  { who: "You", what: "The door code is 4815" },
  { who: "The server", what: "Zk3v9QmX2-pL7dRw0aYt8HsE4nUc_1Bf", mono: true },
  { who: "Your recipient", what: "The door code is 4815" },
];

export default function SecurityPage() {
  return (
    <DocPage
      title="Security"
      lead="What happens to your message, what the server stores, what it never sees, and what you still have to trust."
    >
      <dl className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3">
        {VIEWS.map(({ who, what, mono }) => (
          <div key={who} className="bg-surface p-5">
            <dt className="font-semibold">{who}</dt>
            <dd
              className={
                mono ? "mt-2 font-mono text-[15px] break-all" : "mt-2 text-soft"
              }
            >
              {what}
            </dd>
          </div>
        ))}
      </dl>

      <h2>How encryption works</h2>
      <p>
        When you create a link, your browser generates a random 256-bit key,
        encrypts your message with AES-256-GCM, and sends only the encrypted
        result to the server. The key is added to the link after <code>#</code>,
        a part browsers never send to servers.
      </p>
      <p>
        When the recipient opens the message, the server hands over the
        encrypted text and lowers the number of views left. At zero, it deletes
        the message in the same operation. The recipient&apos;s browser reads
        the key from the link and decrypts the text on their device.
      </p>
      <p>
        An optional password is mixed into the key with PBKDF2-SHA256 (600,000
        iterations). It never leaves the browser either.
      </p>

      <h2>What the server sees</h2>
      <ul>
        <li>The encrypted text and its nonce</li>
        <li>A random ID, a creation date and an expiry date</li>
        <li>The number of views left</li>
        <li>
          Standard request metadata (IP, user agent); the IP is used for rate
          limiting and never written to the database or the Worker&apos;s logs
        </li>
      </ul>

      <h2>What the server cannot see</h2>
      <ul>
        <li>Your message</li>
        <li>The key, which stays in the link</li>
        <li>Your password, or whether you set one</li>
      </ul>

      <h2>What you still trust</h2>
      <ul>
        <li>
          That the JavaScript served to you is the code published in the
          open-source repository
        </li>
        <li>
          That no browser extension or compromised device is reading your screen
        </li>
        <li>
          That the channel you sent the link through is not archived (chat
          backups, email)
        </li>
        <li>That your recipient does not copy the message somewhere unsafe</li>
      </ul>

      <h2>Limits to know</h2>
      <ul>
        <li>
          Anyone who has the whole link can open the message, unless you set a
          password. They then need both.
        </li>
        <li>
          A malicious server could send different JavaScript to a single user;
          the audit trail is npm and git.
        </li>
        <li>
          Someone watching the network can see when messages are created and
          opened.
        </li>
        <li>
          A weak password can be guessed offline by someone who has the link.
          That is why it needs at least 12 characters: prefer a few random
          words.
        </li>
      </ul>

      <h2>Reporting a vulnerability</h2>
      <p>
        Open an issue on the{" "}
        <a
          href={`${SOURCE_URL}/issues`}
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub repository
        </a>{" "}
        for non-sensitive problems. For sensitive ones,{" "}
        <a
          href={`${SOURCE_URL}/security/advisories/new`}
          target="_blank"
          rel="noopener noreferrer"
        >
          report it privately
        </a>{" "}
        first. We aim to acknowledge within 72 hours.
      </p>
      <p>
        Last reviewed on {REVIEW_DATE}.{" "}
        <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
          Read the source on GitHub
        </a>
        .
      </p>
    </DocPage>
  );
}
