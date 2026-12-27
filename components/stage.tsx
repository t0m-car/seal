"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { LangProvider, useLang } from "@/components/lang";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Lang } from "@/lib/i18n";
import { SOURCE_URL } from "@/lib/site-url";

export function Stage({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    <LangProvider initial={lang}>
      <div className="stage">
        <Header />
        <main className="container-page flex flex-1 flex-col">{children}</main>
        <Footer />
      </div>
    </LangProvider>
  );
}

// takeFocus is set on screens that replace another one, so keyboard and screen
// reader users land on what just changed.
function Title({
  takeFocus,
  children,
}: {
  takeFocus: boolean;
  children: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!takeFocus) return;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [takeFocus]);

  return (
    <h1 ref={heading} tabIndex={-1}>
      {children}
    </h1>
  );
}

// The home screen: words on the left, a panel with the form on the right.
export function Hero({
  title,
  lead,
  aside,
  takeFocus,
  children,
}: {
  title: string;
  lead: string;
  aside: ReactNode;
  takeFocus: boolean;
  children: ReactNode;
}) {
  return (
    <div className="hero">
      <div className="hero-words">
        <Title takeFocus={takeFocus}>{title}</Title>
        <p className="lead">{lead}</p>
        <div className="hero-aside">{aside}</div>
      </div>
      <section className="panel">{children}</section>
    </div>
  );
}

// Every other screen: one card in the middle, with one thing to do.
export function Card({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children: ReactNode;
}) {
  return (
    <section className="panel card">
      <Title takeFocus>{title}</Title>
      {lead && <p className="lead">{lead}</p>}
      <div className="card-body">{children}</div>
    </section>
  );
}

function Header() {
  const { lang, t, toggleLang } = useLang();
  return (
    <header className="container-page flex h-[68px] items-center justify-end md:h-[84px]">
      <div className="controls">
        <button
          type="button"
          onClick={toggleLang}
          lang={lang === "en" ? "fr" : "en"}
          className="h-11 pr-2 pl-4 text-base font-medium"
        >
          {t.otherLang}
        </button>
        <ThemeToggle label={t.theme} />
      </div>
    </header>
  );
}

function Footer() {
  const { t } = useLang();
  return (
    <footer className="container-page flex flex-wrap items-center gap-x-8 pb-5 text-[15px] leading-9 text-soft">
      <nav className="flex gap-5 underline underline-offset-4">
        {/* Real requests, so that the Worker sets the language of the page. */}
        <a href="/security">{t.footer.security}</a>
        <a href="/docs">{t.footer.api}</a>
        <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
          {t.footer.source}
        </a>
      </nav>
      <p>{t.footer.by}</p>
    </footer>
  );
}
