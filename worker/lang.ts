import { LANG_COOKIE, type Lang } from "../lib/i18n";

// The visitor's own choice first, then the first of our languages their
// browser asks for, then English.
export function preferredLang(headers: Headers): Lang {
  const chosen = headers
    .get("cookie")
    ?.match(new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=(en|fr)(?:;|$)`))?.[1];
  if (chosen) return chosen as Lang;

  const accepted = (headers.get("accept-language") ?? "")
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().toLowerCase().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      return {
        lang: tag.trim().split("-")[0],
        q: q ? Number(q.split("=")[1]) : 1,
      };
    })
    .filter(({ lang, q }) => (lang === "en" || lang === "fr") && q > 0)
    .sort((a, b) => b.q - a.q);
  return (accepted[0]?.lang as Lang | undefined) ?? "en";
}
