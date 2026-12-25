import "server-only";
import { DISCORD_ROLE_NAMES, DISCORD_ROLES } from "./governance-config";

const API = "https://discord.com/api/v10";

export type Member = { roles: string[]; joinedAt: Date | null };
export type GuildRole = { id: string; name: string };

/** Local testing without a Discord app: DEV_FAKE_LOGIN=1 plus DEV_FAKE_ROLES='{"1001":["admin"]}'. Never active in production. */
export const devFake = process.env.DEV_FAKE_LOGIN === "1" && process.env.NODE_ENV !== "production";

const roleList = (name: string, defaults: string[] = []) => {
  const fromEnv = (process.env[name] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return fromEnv.length > 0 ? fromEnv : defaults;
};

const DEFAULT_EMPEROR_ROLES: string[] = [DISCORD_ROLES.EMPEROR];
const DEFAULT_ADMIN_ROLES: string[] = [
  DISCORD_ROLES.EMPEROR,
  DISCORD_ROLES.VOTUM_ADMIN,
  DISCORD_ROLES.WEBMASTER,
  DISCORD_ROLES.MODERATOR,
];
// Admins and emperors get in through isAdmin/isEmperor, so ADMIN_ROLE_IDS in env stays the only admin list.
const PARLIAMENT_MANAGER_ROLES: string[] = [
  DISCORD_ROLES.PRIME_MINISTER,
  DISCORD_ROLES.DEPUTY_PM,
  DISCORD_ROLES.SPEAKER,
  DISCORD_ROLES.BUREAU_OFFICER,
];
const CAMPAIGN_ROLES: string[] = [
  ...PARLIAMENT_MANAGER_ROLES,
  DISCORD_ROLES.MINISTER,
  DISCORD_ROLES.MP,
  DISCORD_ROLES.PARTY_LEADER,
  DISCORD_ROLES.CAMPAIGNING,
];

/** Every permission below goes through this: someone in quarantine or not yet verified has none, whatever office they hold. */
const hasRole = (m: Member | null, roles: readonly string[]) =>
  !!m &&
  !m.roles.includes(DISCORD_ROLES.QUARANTINE) &&
  !m.roles.includes(DISCORD_ROLES.UNVERIFIED) &&
  m.roles.some((r) => roles.includes(r));

export const isAdmin = (m: Member | null) => hasRole(m, roleList("ADMIN_ROLE_IDS", DEFAULT_ADMIN_ROLES));
export const isEmperor = (m: Member | null) => hasRole(m, roleList("EMPEROR_ROLE_IDS", DEFAULT_EMPEROR_ROLES));
export const canManageParliament = (m: Member | null) => isAdmin(m) || isEmperor(m) || hasRole(m, PARLIAMENT_MANAGER_ROLES);
export const canPublishCampaign = (m: Member | null) => isAdmin(m) || isEmperor(m) || hasRole(m, CAMPAIGN_ROLES);
export const hasLoginWhitelist = () => roleList("LOGIN_ROLE_IDS").length > 0;
export const canLogin = (m: Member | null) => {
  if (!m) return false;
  if (m.roles.includes(DISCORD_ROLES.QUARANTINE) || m.roles.includes(DISCORD_ROLES.UNVERIFIED)) return false;
  const allowed = roleList("LOGIN_ROLE_IDS");
  return allowed.length === 0 || m.roles.some((r) => allowed.includes(r));
};
/** Whether this member may take part in a vote. No roles means every member who can log in. */
export const canVoteIn = (m: Member | null, eligibleRoleIds: string[]) =>
  canLogin(m) && (eligibleRoleIds.length === 0 || hasRole(m, eligibleRoleIds));

async function bot(path: string, signal?: AbortSignal) {
  return fetch(`${API}${path}`, {
    headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` },
    cache: "no-store",
    signal,
  });
}

// Short per-instance cache so one page render doesn't ask Discord several times.
const memberCache = new Map<string, { at: number; member: Member | null }>();
const MEMBER_TTL = 60_000;

/** The user's roles on the Furnovskyland server, or null if they aren't a member. */
export async function getMember(userId: string): Promise<Member | null> {
  if (devFake) {
    const roles = JSON.parse(process.env.DEV_FAKE_ROLES ?? "{}")[userId];
    return roles ? { roles, joinedAt: new Date("2024-01-01") } : null;
  }
  const hit = memberCache.get(userId);
  if (hit && Date.now() - hit.at < MEMBER_TTL) return hit.member;

  const res = await bot(`/guilds/${process.env.DISCORD_GUILD_ID}/members/${userId}`);
  if (res.status === 404) {
    memberCache.set(userId, { at: Date.now(), member: null });
    return null;
  }
  if (!res.ok) throw new Error(`Discord member lookup failed: ${res.status}`);
  const data = (await res.json()) as { roles: string[]; joined_at: string | null };
  const member = { roles: data.roles, joinedAt: data.joined_at ? new Date(data.joined_at) : null };
  memberCache.set(userId, { at: Date.now(), member });
  return member;
}

let publicKey: string | null = null;

/** The key Discord signs its requests to the site with. It never changes, so each server instance asks once. */
export async function getPublicKey() {
  if (publicKey || !process.env.DISCORD_BOT_TOKEN) return publicKey;
  try {
    const res = await bot("/applications/@me", AbortSignal.timeout(2000));
    if (res.ok) publicKey = ((await res.json()) as { verify_key: string }).verify_key;
  } catch (error) {
    console.warn("[discord] could not get the application's key", error);
  }
  return publicKey;
}

export type ListedMember = Member & { username: string; nickname: string | null };

/** Everyone on the server except bots. */
export async function listMembers(signal?: AbortSignal): Promise<ListedMember[]> {
  if (devFake) {
    return Object.entries(JSON.parse(process.env.DEV_FAKE_ROLES ?? "{}") as Record<string, string[]>).map(([id, roles]) => ({
      username: `test${id}`,
      nickname: null,
      roles,
      joinedAt: new Date("2024-01-01"),
    }));
  }
  type Row = { user: { id: string; username: string; bot?: boolean }; nick: string | null; roles: string[]; joined_at: string | null };
  const PAGE = 1000;
  const members: ListedMember[] = [];
  for (let after = "0"; ; ) {
    const res = await bot(`/guilds/${process.env.DISCORD_GUILD_ID}/members?limit=${PAGE}&after=${after}`, signal);
    if (!res.ok) throw new Error(`Discord member list failed: ${res.status}`);
    const rows = (await res.json()) as Row[];
    for (const { user, nick, roles, joined_at } of rows) {
      if (!user.bot) members.push({ username: user.username, nickname: nick, roles, joinedAt: joined_at ? new Date(joined_at) : null });
    }
    if (rows.length < PAGE) return members;
    after = rows[rows.length - 1].user.id;
  }
}

/** All server roles except @everyone, highest first, for the admin form. */
export async function getGuildRoles(signal?: AbortSignal): Promise<GuildRole[]> {
  if (devFake) {
    return [
      { id: "admin", name: "Admin" },
      { id: "emperor", name: "Emperor" },
      { id: "senator", name: "Senator" },
    ];
  }
  const res = await bot(`/guilds/${process.env.DISCORD_GUILD_ID}/roles`, signal);
  if (!res.ok) throw new Error(`Discord roles lookup failed: ${res.status}`);
  const roles = (await res.json()) as (GuildRole & { position: number; managed: boolean })[];
  return roles
    .filter((r) => r.id !== process.env.DISCORD_GUILD_ID && !r.managed)
    .sort((a, b) => b.position - a.position)
    .map(({ id, name }) => ({ id, name }));
}

// Public vote pages show role names, so Discord is asked rarely, and never waited on for long.
let roleListCache: { at: number; roles: GuildRole[] } = { at: 0, roles: [] };

/** Names of the given roles, or null if any can't be named, e.g. while Discord is unreachable. */
export async function roleNames(ids: string[]): Promise<string[] | null> {
  if (ids.some((id) => !DISCORD_ROLE_NAMES[id]) && Date.now() - roleListCache.at > MEMBER_TTL) {
    const roles = await getGuildRoles(AbortSignal.timeout(3000)).catch(() => roleListCache.roles);
    roleListCache = { at: Date.now(), roles };
  }
  const names = ids.map((id) => DISCORD_ROLE_NAMES[id] ?? roleListCache.roles.find((r) => r.id === id)?.name);
  return names.every((name) => name !== undefined) ? names : null;
}

export function avatarUrl(userId: string, avatar: string | null) {
  return avatar
    ? `https://cdn.discordapp.com/avatars/${userId}/${avatar}.png?size=64`
    : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(userId) >> 22n) % 6}.png`;
}
