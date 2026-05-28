import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: "en",
    supportedLngs: ["en", "fr", "pt", "es", "sw"],
    defaultNS: "translation",
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
      lookupLocalStorage: "maestro_language",
    },
    backend: {
      loadPath: "/locales/{{lng}}/{{ns}}.json",
    },
    resources: undefined,
  });

// Load translations dynamically
const languages = ["en", "fr", "pt", "es", "sw"] as const;
export type SupportedLanguage = typeof languages[number];

export const LANGUAGE_OPTIONS: { value: SupportedLanguage; label: string; nativeLabel: string }[] = [
  { value: "en", label: "English", nativeLabel: "English" },
  { value: "fr", label: "French", nativeLabel: "Français" },
  { value: "pt", label: "Portuguese", nativeLabel: "Português" },
  { value: "es", label: "Spanish", nativeLabel: "Español" },
  { value: "sw", label: "Swahili", nativeLabel: "Kiswahili" },
];

async function loadTranslations() {
  for (const lang of languages) {
    try {
      const module = await fetch(`/locales/${lang}/translation.json`);
      const data = await module.json();
      i18n.addResourceBundle(lang, "translation", data, true, true);
    } catch (e) {
      console.warn(`Failed to load translations for ${lang}`, e);
    }
  }
}

loadTranslations();

export default i18n;
