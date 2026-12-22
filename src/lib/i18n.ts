import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import en from "../locales/en/translation.json";

const languages = ["en", "fr", "pt", "es", "sw"] as const;
export type SupportedLanguage = typeof languages[number];

export const LANGUAGE_OPTIONS: { value: SupportedLanguage; label: string; nativeLabel: string }[] = [
  { value: "en", label: "English", nativeLabel: "English" },
  { value: "fr", label: "French", nativeLabel: "Français" },
  { value: "pt", label: "Portuguese", nativeLabel: "Português" },
  { value: "es", label: "Spanish", nativeLabel: "Español" },
  { value: "sw", label: "Swahili", nativeLabel: "Kiswahili" },
];

// Translations are bundled by Vite rather than fetched from /locales at runtime,
// because absolute fetch paths break when Electron loads the app from file://.
// English ships in the main bundle; other languages load on demand.
const lazyBundles = import.meta.glob<{ default: Record<string, unknown> }>([
  "../locales/*/translation.json",
  "!../locales/en/translation.json",
]);

async function ensureLanguage(lng: string) {
  const code = lng.split("-")[0];
  if (code === "en" || i18n.hasResourceBundle(code, "translation")) return;
  const loader = lazyBundles[`../locales/${code}/translation.json`];
  if (!loader) return;
  try {
    const mod = await loader();
    i18n.addResourceBundle(code, "translation", mod.default, true, true);
  } catch (e) {
    console.warn(`Failed to load translations for ${code}`, e);
  }
}

i18n.on("languageChanged", (lng) => {
  void ensureLanguage(lng);
});

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: "en",
    supportedLngs: [...languages],
    nonExplicitSupportedLngs: true,
    defaultNS: "translation",
    partialBundledLanguages: true,
    resources: { en: { translation: en } },
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
      lookupLocalStorage: "maestro_language",
    },
  });

void ensureLanguage(i18n.language);

export default i18n;
