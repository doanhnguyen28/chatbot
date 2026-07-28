import en from "./en";
import vi from "./vi";
import type { Translations } from "./vi";

export type Locale = "vi" | "en";

export const translations: Record<Locale, Translations> = { vi, en };
export type { Translations };
