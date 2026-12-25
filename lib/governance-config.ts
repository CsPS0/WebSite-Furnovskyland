import type { ResultsVisibility } from "@/db/schema";

export const DISCORD_ROLES = {
  EMPEROR: "836272651814830140",
  VOTUM_ADMIN: "1135221429164584960",
  WEBMASTER: "1566045077980053524",
  MODERATOR: "1033089906001584129",
  PRIME_MINISTER: "836273968058859581",
  DEPUTY_PM: "978721383678894091",
  SPEAKER: "1491734052355444849",
  MINISTER: "836274885226397726",
  STATE_SECRETARY: "1564418967441903688",
  MP: "1490455424812454149",
  SENATE_PRESIDENT: "983038650449264650",
  SENATOR: "1006845578270998538",
  PARTY_LEADER: "891932223169765387",
  CAMPAIGNING: "999227153415671909",
  BUREAU_OFFICER: "1564419081405337630",
  CHIEF_JUSTICE: "1066679871343968396",
  CONSTITUTIONAL_COURT: "1180863370681909380",
  CITIZEN: "836275657892954122",
  QUARANTINE: "879725345677410304",
  UNVERIFIED: "875780258962505739",
} as const;

/** Names for the roles above, used when a role has to be named and Discord's own list doesn't have it. */
export const DISCORD_ROLE_NAMES: Record<string, string> = {
  [DISCORD_ROLES.EMPEROR]: "Emperor",
  [DISCORD_ROLES.VOTUM_ADMIN]: "Votum Admin",
  [DISCORD_ROLES.WEBMASTER]: "Webmaster",
  [DISCORD_ROLES.MODERATOR]: "Moderator",
  [DISCORD_ROLES.PRIME_MINISTER]: "Prime Minister",
  [DISCORD_ROLES.DEPUTY_PM]: "Deputy Prime Minister",
  [DISCORD_ROLES.SPEAKER]: "Speaker of the House",
  [DISCORD_ROLES.MINISTER]: "Minister of the Government",
  [DISCORD_ROLES.STATE_SECRETARY]: "State Secretary",
  [DISCORD_ROLES.MP]: "Member of Parliament",
  [DISCORD_ROLES.SENATE_PRESIDENT]: "Senate President",
  [DISCORD_ROLES.SENATOR]: "Senator",
  [DISCORD_ROLES.PARTY_LEADER]: "Party Leader",
  [DISCORD_ROLES.CAMPAIGNING]: "Campaigning",
  [DISCORD_ROLES.BUREAU_OFFICER]: "Bureau Officer",
  [DISCORD_ROLES.CHIEF_JUSTICE]: "Chief Justice",
  [DISCORD_ROLES.CONSTITUTIONAL_COURT]: "Constitutional Court",
  [DISCORD_ROLES.CITIZEN]: "Citizen of Furnovskyland",
};

/** `key` points to the category and description in messages/*.json (governance.channels). */
export const DISCORD_VOTE_CHANNELS = [
  { id: "852198106627047474", key: "elections", name: "#『🗳』elections" },
  { id: "871702306352144405", key: "citizenPolls", name: "#『✅』citizen-polls『❌』" },
  { id: "1490456420444016871", key: "parliament", name: "#the-parliament" },
  { id: "1563296282712481963", key: "gazette", name: "#federal-gazette" },
  { id: "902150505130782760", key: "throneHall", name: "#『📢』throne-hall『🎂』" },
  { id: "1434952634938167337", key: "ministry", name: "#『📢』ministry-announcements" },
  { id: "1006845281687580672", key: "senate", name: "#the-senate" },
] as const;

/**
 * What a new law vote starts with. Constitution of 2026: more than half of the 15 members must take part (Art. 5(5)),
 * and the Emperor signs or returns the law within five days (Art. 6(3)).
 */
export const LAW_VOTE_DEFAULTS = { quorum: 8, vetoHours: 120 };

/** Labels and descriptions are in messages/*.json (governance.presets). */
export const ROLE_ACCESS_PRESETS = [
  { id: "everyone", roleIds: [] as string[] },
  { id: "citizens", roleIds: [DISCORD_ROLES.CITIZEN] },
  { id: "parliament", roleIds: [DISCORD_ROLES.MP, DISCORD_ROLES.SPEAKER] },
  {
    id: "cabinet",
    roleIds: [
      DISCORD_ROLES.PRIME_MINISTER,
      DISCORD_ROLES.DEPUTY_PM,
      DISCORD_ROLES.MINISTER,
      DISCORD_ROLES.STATE_SECRETARY,
    ],
  },
  { id: "supremeCourt", roleIds: [DISCORD_ROLES.CHIEF_JUSTICE, DISCORD_ROLES.CONSTITUTIONAL_COURT] },
  { id: "senate", roleIds: [DISCORD_ROLES.SENATOR, DISCORD_ROLES.SENATE_PRESIDENT] },
] as const;

/** Where laws are published once they are final. */
export const GAZETTE_CHANNEL_ID = "1563296282712481963";

/** Only listed channels: the id goes into a Bot API URL path, so anything else could reach other endpoints. */
export const isVoteChannelId = (id: string) => DISCORD_VOTE_CHANNELS.some((c) => c.id === id);

/** Whether a closed vote's tally may go to everyone, including the Discord announcement. */
export const resultsArePublic = (vis: ResultsVisibility | null | undefined) => vis !== "eligible_only" && vis !== "admin_only";

export function channelName(channelId: string | null | undefined) {
  if (!channelId) return null;
  return DISCORD_VOTE_CHANNELS.find((c) => c.id === channelId)?.name ?? `#channel-${channelId}`;
}
