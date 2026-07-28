import { createContext, useContext, useEffect, useState } from "react";
import { translations, type Locale, type Translations } from "../i18n";

interface LanguageCtx {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: Translations;
}

const Ctx = createContext<LanguageCtx>(null!);
export const useLanguage = () => useContext(Ctx);

function initialLocale(): Locale {
  const saved = localStorage.getItem("locale");
  if (saved === "vi" || saved === "en") return saved;
  return "vi"; // mặc định tiếng Việt
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = (l: Locale) => {
    setLocaleState(l);
    localStorage.setItem("locale", l);
  };

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = translations[locale].appName;
  }, [locale]);

  const t = translations[locale];

  return <Ctx.Provider value={{ locale, setLocale, t }}>{children}</Ctx.Provider>;
}
