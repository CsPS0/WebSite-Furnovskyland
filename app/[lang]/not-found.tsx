import Link from "next/link";
import { getDictionary, getLocale } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: (await getDictionary()).notFound.title };
}

export default async function NotFound() {
  const [dict, locale] = [await getDictionary(), await getLocale()];
  const t = dict.notFound;
  return (
    <section className="section">
      <div className="page max-w-3xl text-center">
        <h1 className="section-title">{t.title}</h1>
        <p className="section-subtitle">{t.text}</p>
        <Link href={`/${locale}/`} className="btn-primary">
          {t.home}
        </Link>
      </div>
    </section>
  );
}
