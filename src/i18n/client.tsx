"use client";

import { createContext, useContext, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { DICTS, LANG_COOKIE, LANGS, makeT, type Lang, type T } from "./index";

const Ctx = createContext<{ lang: Lang; t: T }>({ lang: "en", t: makeT(DICTS.en) });

export function I18nProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const value = useMemo(() => ({ lang, t: makeT(DICTS[lang]) }), [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useT() {
  return useContext(Ctx);
}

function persistLang(l: Lang) {
  document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
}

const SHORT: Record<Lang, string> = { en: "EN", hi: "हि", ta: "த" };

export function LanguageSwitcher({ variant = "light" }: { variant?: "light" | "dark" }) {
  const { lang, t } = useT();
  const router = useRouter();
  const set = (l: Lang) => {
    persistLang(l);
    router.refresh();
  };
  return (
    <div
      role="group"
      aria-label={t("lang.label")}
      className={`inline-flex items-center gap-0.5 rounded-lg p-0.5 text-xs ${variant === "dark" ? "bg-white/10" : "border border-border bg-card"}`}
    >
      <Languages className={`mx-1 h-3.5 w-3.5 ${variant === "dark" ? "text-white/60" : "text-muted"}`} aria-hidden />
      {LANGS.map((l) => (
        <button
          key={l}
          onClick={() => set(l)}
          title={t(`lang.${l}`)}
          aria-pressed={lang === l}
          className={`rounded-md px-2 py-1 font-medium transition ${
            lang === l
              ? variant === "dark" ? "bg-white text-stone-900" : "bg-brand text-white shadow-sm dark:text-[#1c1917]"
              : variant === "dark" ? "text-white/70 hover:text-white" : "text-muted hover:text-foreground"
          }`}
        >
          {SHORT[l]}
        </button>
      ))}
    </div>
  );
}
