import en from "@/messages/en.json";
import hu from "@/messages/hu.json";
import de from "@/messages/de.json";
import sk from "@/messages/sk.json";
import { hasLocale, type Locale } from "./i18n-config";

export type Dictionary = typeof en;

export const dictionaries: Record<Locale, Dictionary> = { en, hu, de, sk };

/** For everything that isn't a page and so has no language of its own: Server Actions, Route Handlers, Discord posts. */
export function dictionaryFor(locale: string): Dictionary {
  return dictionaries[hasLocale(locale) ? locale : "en"];
}
