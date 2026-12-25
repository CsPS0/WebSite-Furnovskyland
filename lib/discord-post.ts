import type { Election } from "@/db/schema";
import { DISCORD_ROLES, resultsArePublic } from "./governance-config";
import { dictionaryFor, type Dictionary } from "./dictionaries";
import { fmt, hasLocale, plural } from "./i18n-config";
import { siteUrl } from "./site-url";
import type { TallyResult } from "./tally";

export type PostKind = "opened" | "reminder" | "cancelled" | "result" | "vetoed" | "final" | "gazette";

/** Discord renders <t:…> in each reader's own time zone. */
export const discordTime = (d: Date) => `<t:${Math.floor(d.getTime() / 1000)}:f>`;

const COLORS: Record<PostKind, number> = {
  opened: 0x1e3a5f,
  reminder: 0xd97706,
  cancelled: 0x64748b,
  result: 0xc6a11e,
  vetoed: 0xc61e2c,
  final: 0x10b981,
  gazette: 0x7a1026,
};

/** ANNOUNCE_LANG is one language or a list; the server speaks English and Hungarian. */
function announceLangs() {
  const langs = (process.env.ANNOUNCE_LANG ?? "").split(",").map((l) => l.trim()).filter(hasLocale);
  return langs.length ? [...new Set(langs)] : ["en", "hu"];
}

export const isSnowflake = (id: string | null | undefined): id is string => !!id && /^\d{17,20}$/.test(id);

/** Pings the role people chose to be reminded with, and only when every citizen can vote. */
function voterRole(kind: PostKind, election: Election) {
  const role = process.env.VOTER_ROLE_ID;
  const forEveryone = election.eligibleRoleIds.length === 0 || election.eligibleRoleIds.includes(DISCORD_ROLES.CITIZEN);
  return (kind === "opened" || kind === "reminder") && forEveryone && isSnowflake(role) ? role : null;
}

/** The Discord message: one embed per language. Discord allows 6000 characters over all embeds, so each gets a share. */
export function buildPost(kind: PostKind, election: Election, label: (id: number) => string) {
  const langs = announceLangs();
  const embeds = langs.map((lang, i) => {
    const t = dictionaryFor(lang);
    const text = describe(kind, election, label, t, lang);
    // What the admin wrote exists in one language only, so it isn't repeated.
    const own = i === 0 && (kind === "opened" || kind === "gazette") ? clip(election.description, 2500) : "";
    return {
      title: clip(fmt(t.vote.announce[kind], { title: election.title }), 256),
      description: [own, clip(text, Math.floor(2400 / langs.length))].filter(Boolean).join("\n\n"),
      url: `${siteUrl()}/${lang}/szavazas/${election.id}/`,
      color: COLORS[kind],
    };
  });
  const role = voterRole(kind, election);
  // Only the voter role may ping, never a mention someone wrote into a title or description.
  return { ...(role && { content: `<@&${role}>` }), embeds, allowed_mentions: { parse: [], roles: role ? [role] : [] } };
}

export const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function describe(kind: PostKind, election: Election, label: (id: number) => string, t: Dictionary, lang: string) {
  if (kind === "opened" || kind === "reminder") return `${t.vote.closes}: ${discordTime(election.closesAt)}`;
  if (kind === "cancelled") return t.vote.cancelledNote;
  // Restricted results stay on the website; the channel only learns that the vote moved on.
  if (election.resultsVisibility === "admin_only") return t.vote.onlyAdminsSee;
  if (!resultsArePublic(election.resultsVisibility)) return t.vote.resultsRestricted;
  if (!election.result) return "";

  const [ballotCount, ...rest] = summarize(election.result, label, t, lang).split("\n");
  const lines = [turnout(election.result.total, election.eligibleCount, t, lang) ?? ballotCount, ...rest].join("\n");
  if (kind === "vetoed") return `${t.vote.outcome.vetoed}\n\n${lines}`;
  if (kind === "result" && election.status === "veto_window" && election.vetoEndsAt) {
    return `${lines}\n\n${fmt(t.vote.outcome.veto_window, { date: discordTime(election.vetoEndsAt) })}`;
  }
  return lines;
}

/** "Turnout: 36 of 293 (12%)", or null if nobody knows how many could vote. */
export function turnout(total: number, eligible: number | null, t: Dictionary, lang: string) {
  if (!eligible || eligible < total) return null;
  const percent = new Intl.NumberFormat(lang, { style: "percent" }).format(total / eligible);
  return fmt(t.vote.turnout, { n: total, total: eligible, percent });
}

/** Plain-text result for Discord. */
export function summarize(result: TallyResult, label: (id: number) => string, t: Dictionary, lang: string) {
  const lines = [plural(lang, t.vote.ballots, result.total)];
  if (result.kind === "law") {
    lines.push(`${t.vote.yes}: ${result.counts.yes} · ${t.vote.no}: ${result.counts.no} · ${t.vote.abstain}: ${result.counts.abstain}`);
    lines.push(`**${t.vote.outcome[result.outcome]}**`);
    return lines.join("\n");
  }
  if (result.outcome === "quorum_failed") return [...lines, `**${t.vote.outcome.quorum_failed}**`].join("\n");

  const counts =
    result.kind === "plurality"
      ? result.counts
      : Object.entries(result.rounds.at(-1)?.counts ?? {})
          .map(([id, votes]) => ({ optionId: Number(id), votes }))
          .sort((a, b) => b.votes - a.votes);
  for (const c of counts) lines.push(`${label(c.optionId)}: ${c.votes}`);
  if (result.winners.length) lines.push(`**${t.vote.elected}: ${result.winners.map(label).join(", ")}**`);
  if (result.tied.length) lines.push(`**${t.vote.outcome.tie}: ${result.tied.map(label).join(", ")}**`);
  return lines.join("\n");
}
