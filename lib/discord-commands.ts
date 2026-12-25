import { createPublicKey, verify } from "node:crypto";
import type { Election } from "@/db/schema";
import { clip, discordTime } from "./discord-post";
import { dictionaryFor } from "./dictionaries";
import { fmt, hasLocale } from "./i18n-config";
import type { PassedLaw } from "./laws";
import { siteUrl } from "./site-url";

/** The languages of this site that Discord also offers; Slovak isn't one of them. */
const translations = (key: "votes" | "law" | "query") => ({
  description: dictionaryFor("en").bot[key],
  description_localizations: { hu: dictionaryFor("hu").bot[key], de: dictionaryFor("de").bot[key] },
});

/** Sent to Discord by scripts/register-commands.ts. */
export const COMMANDS = [
  { name: "votes", ...translations("votes") },
  { name: "law", ...translations("law"), options: [{ type: 3, name: "query", ...translations("query"), max_length: 100 }] },
];

/** Whether a request really comes from Discord, which signs each one with the application's Ed25519 key. */
export function isFromDiscord(publicKeyHex: string, headers: Headers, body: string) {
  const signature = headers.get("x-signature-ed25519") ?? "";
  const timestamp = headers.get("x-signature-timestamp") ?? "";
  if (!/^[0-9a-f]{128}$/i.test(signature) || !/^[0-9a-f]{64}$/i.test(publicKeyHex)) return false;
  // Node wants the raw key wrapped in its standard container; these are the fixed bytes in front of an Ed25519 key.
  const der = Buffer.from(`302a300506032b6570032100${publicKeyHex}`, "hex");
  const key = createPublicKey({ key: der, format: "der", type: "spki" });
  return verify(null, Buffer.from(timestamp + body), key, Buffer.from(signature, "hex"));
}

/** Discord sends "en-US", "hu", "de" and so on. */
export const replyLang = (locale: string | undefined) => {
  const lang = locale?.split("-")[0] ?? "";
  return hasLocale(lang) ? lang : "en";
};

/** A reply that only the person who typed the command sees. */
export const reply = (data: { content?: string; embeds?: object[] }) => ({
  type: 4,
  data: { ...data, flags: 64, allowed_mentions: { parse: [] } },
});

const LIMIT = 10; // keeps a reply short and far below Discord's 6000 characters
const field = (name: string, value: string) => ({ name: clip(name, 200), value });

export function votesReply(open: Election[], upcoming: Election[], lang: string) {
  const t = dictionaryFor(lang);
  const list = `${siteUrl()}/${lang}/szavazas/`;
  const link = (e: Election) => `${siteUrl()}/${lang}/szavazas/${e.id}/`;
  const fields = [
    ...open.map((e) => field(e.title, `${t.vote.closes}: ${discordTime(e.closesAt)}\n${link(e)}`)),
    ...upcoming.map((e) => field(e.title, `${t.vote.opens}: ${discordTime(e.opensAt)}\n${link(e)}`)),
  ];
  if (fields.length === 0) return reply({ content: `${t.bot.noVotes}\n${list}` });
  return reply({ embeds: [{ title: t.nav.votes, url: list, color: 0x1e3a5f, fields: fields.slice(0, LIMIT) }] });
}

/** Lower case and without accents, so "torveny" finds "Törvény". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function lawReply(laws: PassedLaw[], query: string, lang: string) {
  const t = dictionaryFor(lang);
  const register = `${siteUrl()}/${lang}/politika/#laws`;
  const found = laws.filter((law) => plain(law.title).includes(plain(query.trim())));
  if (found.length === 0) {
    return reply({ content: `${laws.length === 0 ? t.politics.laws.none : fmt(t.bot.noLaw, { query: clip(query.trim(), 100) })}\n${register}` });
  }
  const fields = found.slice(0, LIMIT).map((law) => {
    const votes = `${t.vote.yes} ${law.counts.yes} · ${t.vote.no} ${law.counts.no} · ${t.vote.abstain} ${law.counts.abstain}`;
    return field(law.title, `${t.politics.laws.inForce}: ${discordDate(law.inForceSince)}\n${votes}\n${siteUrl()}/${lang}/szavazas/${law.id}/`);
  });
  return reply({ embeds: [{ title: t.politics.laws.title, url: register, color: 0x7a1026, fields }] });
}

const discordDate = (d: Date) => `<t:${Math.floor(d.getTime() / 1000)}:D>`;
