import { lang } from "next/root-params";
import { notFound } from "next/navigation";
import { dictionaries, type Dictionary } from "./dictionaries";
import { hasLocale, type Locale } from "./i18n-config";

export { dictionaryFor, type Dictionary } from "./dictionaries";
export { fmt, hasLocale, localeNames, locales, plural, type Locale } from "./i18n-config";

/** The current page's locale, from the [lang] root segment. Server Components only. */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  if (!hasLocale(value)) notFound();
  return value;
}

export async function getDictionary(): Promise<Dictionary> {
  return dictionaries[await getLocale()];
}
