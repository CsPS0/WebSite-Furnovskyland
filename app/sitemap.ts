import type { MetadataRoute } from "next";
import { locales } from "@/lib/i18n-config";
import { siteUrl } from "@/lib/site-url";

const PAGES = ["", "politika/", "szavazas/", "tortenelem/", "minecraft/", "kultura/", "egyeb/"];

/** The public pages in every language. Single votes are reached from the vote list. */
export default function sitemap(): MetadataRoute.Sitemap {
  const url = (lang: string, page: string) => `${siteUrl()}/${lang}/${page}`;
  return PAGES.flatMap((page) =>
    locales.map((lang) => ({
      url: url(lang, page),
      alternates: { languages: Object.fromEntries(locales.map((l) => [l, url(l, page)])) },
    })),
  );
}
