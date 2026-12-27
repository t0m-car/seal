"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

import { LANG_COOKIE, MESSAGES, type Lang, type Messages } from "@/lib/i18n";

type LangContextValue = { lang: Lang; t: Messages; toggleLang: () => void };

const LangContext = createContext<LangContextValue | null>(null);

export function LangProvider({
  initial,
  children,
}: {
  initial: Lang;
  children: ReactNode;
}) {
  const [lang, setLang] = useState(initial);

  function toggleLang() {
    const next: Lang = lang === "en" ? "fr" : "en";
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax${secure}`;
    document.documentElement.lang = next;
    // /fr is always French; / follows the cookie.
    if (/^\/fr\/?$/.test(window.location.pathname)) {
      window.history.replaceState(null, "", "/");
    }
    setLang(next);
  }

  return (
    <LangContext value={{ lang, t: MESSAGES[lang], toggleLang }}>
      {children}
    </LangContext>
  );
}

export function useLang(): LangContextValue {
  const value = useContext(LangContext);
  if (!value) throw new Error("useLang needs a LangProvider");
  return value;
}
