// Kept apart from i18n.ts so the proxy can use it without pulling in next/root-params.
export const locales = ["en", "hu", "de", "sk"] as const;
export type Locale = (typeof locales)[number];

export const localeNames: Record<Locale, string> = {
  en: "English",
  hu: "Magyar",
  de: "Deutsch",
  sk: "Slovenčina",
};

export const hasLocale = (value: string): value is Locale => (locales as readonly string[]).includes(value);

/** Picks the right plural form, e.g. Slovak "1 hlas, 2 hlasy, 5 hlasov", and fills {n}. */
export function plural(locale: string, forms: { one: string; few: string; other: string }, n: number) {
  const form = new Intl.PluralRules(locale).select(n);
  return fmt(form === "one" || form === "few" ? forms[form] : forms.other, { n });
}

/** Fills {name} placeholders: fmt("Round {n}", { n: 2 }). */
export function fmt(text: string, vars: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? `{${key}}`));
}
