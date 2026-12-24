"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n-config";

// Error pages run in the browser and can't read messages/*.json, so the few texts are here.
const TEXTS: Record<Locale, { title: string; text: string; retry: string; home: string }> = {
  en: {
    title: "This page could not be loaded",
    text: "Something went wrong on our side. Try again, or come back a little later.",
    retry: "Try again",
    home: "Go to the home page",
  },
  hu: {
    title: "Az oldalt nem sikerült betölteni",
    text: "Hiba történt a mi oldalunkon. Próbáld újra, vagy nézz vissza később.",
    retry: "Újrapróbálkozás",
    home: "Tovább a főoldalra",
  },
  de: {
    title: "Diese Seite konnte nicht geladen werden",
    text: "Bei uns ist ein Fehler aufgetreten. Bitte versuche es erneut oder komm später wieder.",
    retry: "Erneut versuchen",
    home: "Zur Startseite",
  },
  sk: {
    title: "Stránku sa nepodarilo načítať",
    text: "Na našej strane nastala chyba. Skús to znova alebo sa vráť neskôr.",
    retry: "Skúsiť znova",
    home: "Prejsť na domovskú stránku",
  },
};

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  const lang = String(useParams().lang);
  const locale = hasLocale(lang) ? lang : "en";
  const t = TEXTS[locale];
  return (
    <section className="section">
      <div className="page max-w-3xl text-center">
        <h1 className="section-title">{t.title}</h1>
        <p className="section-subtitle">{t.text}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={retry} className="btn-primary">
            {t.retry}
          </button>
          <Link href={`/${locale}/`} className="btn-ghost">
            {t.home}
          </Link>
        </div>
      </div>
    </section>
  );
}
