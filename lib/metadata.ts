import type { Metadata } from "next";
import { getLocale, locales } from "./i18n";

/** The site's own address, for absolute links. */
export function siteUrl() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.SITE_URL || (host ? `https://${host}` : "http://localhost:3000")).replace(/\/+$/, "");
}

/** Title plus canonical and hreflang links for a page at /{lang}/{path}. */
export async function pageMetadata(path: string, title?: string, description?: string): Promise<Metadata> {
  const locale = await getLocale();
  return {
    ...(title && { title }),
    ...(description && { description }),
    alternates: {
      canonical: `/${locale}/${path}`,
      languages: Object.fromEntries(locales.map((l) => [l, `/${l}/${path}`])),
    },
  };
}
