import Link from "next/link";
import { connection } from "next/server";
import { getDictionary, getLocale } from "@/lib/i18n";
import { listPassedLaws } from "@/lib/laws";
import { LocalDate } from "./local-date";

/** The laws passed by vote. A new one appears here by itself as soon as it is final. */
export async function LawRegister() {
  await connection();
  const [laws, dict, locale] = [await listPassedLaws(), await getDictionary(), await getLocale()];
  const t = dict.politics.laws;
  if (laws.length === 0) return <p className="px-6 pb-6 text-muted sm:px-8">{t.none}</p>;
  return (
    <div className="table-wrapper" role="region" aria-labelledby="laws-heading" tabIndex={0}>
      <table className="data-table stack-table">
        <thead>
          <tr>
            <th>{t.law}</th>
            <th>{t.inForce}</th>
            <th>{t.votes}</th>
          </tr>
        </thead>
        <tbody>
          {laws.map((law) => (
            <tr key={law.id}>
              <td className="font-semibold">
                <Link href={`/${locale}/szavazas/${law.id}/`}>{law.title}</Link>
              </td>
              <td data-label={t.inForce}><LocalDate date={law.inForceSince} locale={locale} /></td>
              <td data-label={t.votes}>
                {dict.vote.yes} {law.counts.yes} · {dict.vote.no} {law.counts.no} · {dict.vote.abstain} {law.counts.abstain}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
