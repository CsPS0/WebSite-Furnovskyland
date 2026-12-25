import { government, type Duty, type GovernmentRow, type Role } from "@/data/government";
import type { ListedMember } from "./discord";
import { DISCORD_ROLES } from "./governance-config";

export type Holder = { role: Role; name: string; duty: Duty | null };
export type Offices = { government: Holder[]; pm: Holder | null; speaker: string | null; chiefJustice: string | null };

/** What the site shows without Discord. */
export const listedOffices: Offices = { government, pm: null, speaker: null, chiefJustice: null };

const words = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** Titles people put in front of their nickname, e.g. "Acting PM", which the site writes itself where it needs them. */
const TITLE = /^(?:(?:acting|deputy|prime|chief|pm|minister|speaker|justice)\s+)+/i;

/** Server nickname and handle. The account's display name is left out on purpose: it can be someone's real name. */
const fullName = (m: ListedMember) => (m.nickname ? `${m.nickname} (@${m.username})` : `@${m.username}`);
const plainName = (m: ListedMember) => fullName({ ...m, nickname: m.nickname?.replace(TITLE, "") || null });

/** Reads the government from the Discord roles, highest office first and each person once. */
export function officesFrom(members: ListedMember[], listed: GovernmentRow[] = government): Offices {
  const active = members.filter((m) => !m.roles.includes(DISCORD_ROLES.QUARANTINE));
  const holders = (role: string) => active.filter((m) => m.roles.includes(role));
  const entryOf = (m: ListedMember) => listed.find((row) => words(m.nickname ?? m.username).includes(words(row.person)));

  const pmRole = (m: ListedMember): Role => (/\bacting\b/i.test(m.nickname ?? "") ? "acting_pm" : "pm");
  const ranks: [string, (m: ListedMember) => Role][] = [
    [DISCORD_ROLES.PRIME_MINISTER, pmRole],
    [DISCORD_ROLES.DEPUTY_PM, () => "deputy_pm"],
    [DISCORD_ROLES.MINISTER, () => "minister"],
    [DISCORD_ROLES.STATE_SECRETARY, () => "state_secretary"],
  ];
  // Within one rank, the order of the list; people who aren't on it yet come last.
  const place = (m: ListedMember) => {
    const entry = entryOf(m);
    return entry ? listed.indexOf(entry) : listed.length;
  };
  const seen = new Set<ListedMember>();
  const cabinet = ranks.flatMap(([id, role]) =>
    holders(id)
      .filter((m) => !seen.has(m) && seen.add(m))
      .sort((a, b) => place(a) - place(b))
      .map((m) => ({ role: role(m), name: fullName(m), duty: entryOf(m)?.duty ?? null, entry: entryOf(m) })),
  );
  const [speaker, chiefJustice] = [DISCORD_ROLES.SPEAKER, DISCORD_ROLES.CHIEF_JUSTICE].map((id) => {
    const [m] = holders(id);
    return m ? plainName(m) : null;
  });
  // Roles taken away during a change of government leave nothing to show, so the list stands in until they are back.
  if (cabinet.length === 0) return { ...listedOffices, government: listed, speaker, chiefJustice };

  const onLeave = listed.filter((row) => row.role === "pm_on_leave" && !cabinet.some((c) => c.entry === row));
  const rows: Holder[] = cabinet.map(({ role, name, duty }) => ({ role, name, duty }));
  const [first] = holders(DISCORD_ROLES.PRIME_MINISTER);
  rows.splice(first ? 1 : 0, 0, ...onLeave.map(({ role, name, duty }) => ({ role, name, duty })));
  return { government: rows, pm: first ? { ...rows[0], name: plainName(first) } : null, speaker, chiefJustice };
}
