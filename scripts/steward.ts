// Steward: changes settings on the Discord server through the website's bot, run from an admin's computer only.
// The bot needs a role with Administrator while it does so, above the roles it should change. Take that role away
// afterwards: the website doesn't need it, and the bot's token is also stored where the website is hosted.
//
//   bun run steward look                     saves the server's current roles, channels and settings
//   bun run steward preview <plan.json>      shows every change and a code; changes nothing
//   bun run steward apply <plan.json> <code> makes exactly the changes that were shown, checks them, writes an undo plan
//
// The code belongs to one plan and one state of the server: if either has changed since the preview, nothing is applied.
// Steward can't delete channels, roles or messages, because Discord can't bring them back.
//
// A plan is { "changes": [...] }; each change may have a "why", which also goes into the server's audit log:
//   { "setting": "/", "set": { "description": "..." } }             the server itself, or one of SETTINGS below
//   { "role": "<id>", "set": { "name": "..." }, "add": ["VIEW_CHANNEL"], "remove": ["ADMINISTRATOR"] }
//   { "channel": "<id>", "set": { "topic": "..." } }
//   { "channel": "<id>", "for": "<role or member id>", "allow": [...], "deny": [...], "inherit": [...] }
//   { "member": "<id>", "set": { "nick": "..." }, "add": ["<role id>"], "remove": ["<role id>"] }
//   { "new": "/roles", "set": { "name": "Voter" } }                 one of NEW below
//   { "post": "<channel id>", "set": { "content": "..." } }
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const API = "https://discord.com/api/v10";
const SETTINGS = /^\/(|welcome-screen|widget|onboarding|(auto-moderation\/rules|emojis|scheduled-events)\/\d+)$/;
const NEW = /^\/(roles|channels|auto-moderation\/rules|scheduled-events)$/;

// In the order of their bits, from Discord's documentation; the gaps are unused bits.
const PERMISSIONS = [
  "CREATE_INSTANT_INVITE", "KICK_MEMBERS", "BAN_MEMBERS", "ADMINISTRATOR", "MANAGE_CHANNELS", "MANAGE_GUILD", "ADD_REACTIONS",
  "VIEW_AUDIT_LOG", "PRIORITY_SPEAKER", "STREAM", "VIEW_CHANNEL", "SEND_MESSAGES", "SEND_TTS_MESSAGES", "MANAGE_MESSAGES",
  "EMBED_LINKS", "ATTACH_FILES", "READ_MESSAGE_HISTORY", "MENTION_EVERYONE", "USE_EXTERNAL_EMOJIS", "VIEW_GUILD_INSIGHTS",
  "CONNECT", "SPEAK", "MUTE_MEMBERS", "DEAFEN_MEMBERS", "MOVE_MEMBERS", "USE_VAD", "CHANGE_NICKNAME", "MANAGE_NICKNAMES",
  "MANAGE_ROLES", "MANAGE_WEBHOOKS", "MANAGE_GUILD_EXPRESSIONS", "USE_APPLICATION_COMMANDS", "REQUEST_TO_SPEAK", "MANAGE_EVENTS",
  "MANAGE_THREADS", "CREATE_PUBLIC_THREADS", "CREATE_PRIVATE_THREADS", "USE_EXTERNAL_STICKERS", "SEND_MESSAGES_IN_THREADS",
  "USE_EMBEDDED_ACTIVITIES", "MODERATE_MEMBERS", "VIEW_CREATOR_MONETIZATION_ANALYTICS", "USE_SOUNDBOARD",
  "CREATE_GUILD_EXPRESSIONS", "CREATE_EVENTS", "USE_EXTERNAL_SOUNDS", "SEND_VOICE_MESSAGES", "", "", "SEND_POLLS",
  "USE_EXTERNAL_APPS", "PIN_MESSAGES", "BYPASS_SLOWMODE",
];
/** Permissions that let someone take over, empty or silence the server; the preview marks whoever gets one. */
const POWERFUL = new Set([
  "ADMINISTRATOR", "MANAGE_GUILD", "MANAGE_ROLES", "MANAGE_CHANNELS", "MANAGE_WEBHOOKS", "MANAGE_MESSAGES", "MANAGE_THREADS",
  "BAN_MEMBERS", "KICK_MEMBERS", "MODERATE_MEMBERS", "MENTION_EVERYONE",
]);

export function bitsOf(names: string[]) {
  return names.reduce((bits, name) => {
    // "bit 47" is how namesOf writes a permission that isn't in the list, so that an undo plan can bring it back.
    const bit = /^bit \d+$/.test(name) ? Number(name.slice(4)) : PERMISSIONS.indexOf(name);
    if (!name || bit < 0) throw new Error(`There is no permission called "${name}"`);
    return bits | (1n << BigInt(bit));
  }, 0n);
}
export const namesOf = (bits: bigint) =>
  Array.from({ length: 64 }, (_, i) => i).filter((i) => bits & (1n << BigInt(i))).map((i) => PERMISSIONS[i] || `bit ${i}`);

/** Text from the plan or from Discord as it may appear in a preview: hidden characters, line breaks and text direction become visible. */
const plain = (text: string) => text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`);
const quote = (text: unknown) => JSON.stringify(text);

type Json = Record<string, unknown>;
type Role = { id: string; name: string; position: number; permissions: string } & Json;
type Overwrite = { id: string; type: 0 | 1; allow: string; deny: string };
type Channel = { id: string; name: string; permission_overwrites?: Overwrite[] } & Json;
type State = { guild: Json; roles: Role[]; channels: Channel[]; me: { id: string; top: number; admin: boolean } };
type Change = {
  why?: string; setting?: string; role?: string; channel?: string; for?: string; member?: string; new?: string; post?: string;
  set?: Json; add?: string[]; remove?: string[]; allow?: string[]; deny?: string[]; inherit?: string[];
};
export type Plan = { changes: Change[] };
/** One request to Discord, with what it changes. `undo` is the change that takes it back; `readBack` finds the new value afterwards. */
type Step = {
  title: string; why?: string; method: string; path: string; before: Json | null; after: Json;
  undo: Change | null; readBack: ((state: State) => unknown) | string | null;
};

const KEYS = ["why", "setting", "role", "channel", "for", "member", "new", "post", "set", "add", "remove", "allow", "deny", "inherit"];
const TARGETS = ["setting", "role", "channel", "member", "new", "post"] as const;

export function steward({ token, guildId, folder, send = fetch }: { token: string; guildId: string; folder: string; send?: typeof fetch }) {
  const guildPath = `/guilds/${guildId}`;

  async function call<T = Json>(method: string, url: string, body?: Json, reason?: string): Promise<T> {
    if (!/^(\/[\w@-]+)+$/.test(url)) throw new Error(`Steward doesn't send requests to ${url}`);
    for (let attempt = 1; ; attempt++) {
      const res = await send(`${API}${url}`, {
        method,
        headers: {
          Authorization: `Bot ${token}`,
          "Content-Type": "application/json",
          ...(reason && { "X-Audit-Log-Reason": encodeURIComponent(reason).slice(0, 500).replace(/%[0-9A-F]?$/, "") }),
        },
        ...(body && { body: JSON.stringify(body) }),
      });
      if (res.status === 429 && attempt < 5) {
        await new Promise((done) => setTimeout(done, Number(res.headers.get("retry-after") ?? 1) * 1000 + 100));
        continue;
      }
      if (!res.ok) throw new Error(`Discord refused ${method} ${url}: ${res.status} ${(await res.text()).slice(0, 500)}`);
      return (res.status === 204 ? {} : await res.json()) as T;
    }
  }

  async function read(): Promise<State> {
    const user = await call<{ id: string }>("GET", "/users/@me");
    const [guild, channels, member] = await Promise.all([
      call<Json & { roles: Role[] }>("GET", guildPath),
      call<Channel[]>("GET", `${guildPath}/channels`),
      call<{ roles: string[] }>("GET", `${guildPath}/members/${user.id}`),
    ]);
    const { roles, ...rest } = guild;
    const own = roles.filter((r) => member.roles.includes(r.id));
    const top = Math.max(0, ...own.map((r) => r.position));
    const admin = own.some((r) => BigInt(r.permissions) & bitsOf(["ADMINISTRATOR"]));
    return { guild: rest, roles, channels, me: { id: user.id, top, admin } };
  }

  /** Turns one change of the plan into requests; leaves out what is already as wanted. */
  async function stepsFor(change: Change, state: State): Promise<Step[]> {
    const unknown = Object.keys(change).filter((k) => !KEYS.includes(k));
    if (unknown.length > 0) throw new Error(`Unknown word in the plan: ${unknown.join(", ")}`);
    const target = TARGETS.filter((k) => change[k] !== undefined);
    if (target.length !== 1) throw new Error(`Each change needs exactly one of ${TARGETS.join(", ")}`);
    const { why, set = {}, add = [], remove = [] } = change;
    // IDs become part of the address of a request, so nothing but digits may get there.
    for (const id of [change.role, change.channel, change.for, change.member, change.post]) {
      if (id !== undefined && !/^\d+$/.test(id)) throw new Error(`${quote(id)} is not an ID`);
    }

    const roleById = (id: string) => {
      const role = state.roles.find((r) => r.id === id);
      if (!role) throw new Error(`There is no role with the ID ${id}`);
      return role;
    };
    const editable = (id: string) => {
      const role = roleById(id);
      if (role.position >= state.me.top && role.id !== guildId) throw new Error(`The role "${role.name}" is above the bot's own role: move the bot's role up first`);
      return role;
    };

    switch (target[0]) {
      case "setting": {
        const setting = change.setting!;
        if (!SETTINGS.test(setting)) throw new Error(`Steward can't change the setting ${setting}`);
        const url = setting === "/" ? guildPath : guildPath + setting;
        const now = setting === "/" ? state.guild : sendable(await call("GET", url));
        const [before, after] = difference(now, set);
        return after
          ? [{ title: setting === "/" ? "The server" : `Server setting ${setting}`, why, method: setting === "/onboarding" ? "PUT" : "PATCH", path: url, before, after, undo: { setting, set: before }, readBack: url }]
          : [];
      }
      case "role": {
        const role = editable(change.role!);
        const permissions = (BigInt(String(set.permissions ?? role.permissions)) | bitsOf(add)) & ~bitsOf(remove);
        const [before, after] = difference(role, { ...set, permissions: String(permissions) });
        return after
          ? [{ title: `Role ${quote(role.name)} (${role.id})`, why, method: "PATCH", path: `${guildPath}/roles/${role.id}`, before, after, undo: { role: role.id, set: before }, readBack: (s) => s.roles.find((r) => r.id === role.id) }]
          : [];
      }
      case "channel": {
        const channel = state.channels.find((c) => c.id === change.channel);
        if (!channel) throw new Error(`There is no channel with the ID ${change.channel}`);
        if (!change.for) {
          if ("permission_overwrites" in set) throw new Error('Use "for", "allow" and "deny" to change who can do what in a channel');
          const [before, after] = difference(channel, set);
          return after
            ? [{ title: `Channel #${channel.name} (${channel.id})`, why, method: "PATCH", path: `/channels/${channel.id}`, before, after, undo: { channel: channel.id, set: before }, readBack: (s) => s.channels.find((c) => c.id === channel.id) }]
            : [];
        }
        const role = state.roles.find((r) => r.id === change.for);
        const [allow, deny, inherit] = [change.allow, change.deny, change.inherit].map((names) => bitsOf(names ?? []));
        const find = (c: Channel | undefined) => c?.permission_overwrites?.find((o) => o.id === change.for);
        const now = find(channel) ?? { allow: "0", deny: "0" };
        const old = { allow: BigInt(now.allow), deny: BigInt(now.deny) };
        const wanted = { allow: String((old.allow & ~deny & ~inherit) | allow), deny: String((old.deny & ~allow & ~inherit) | deny) };
        if (wanted.allow === now.allow && wanted.deny === now.deny) return [];
        const undo = { allow: namesOf(old.allow & ~BigInt(wanted.allow)), deny: namesOf(old.deny & ~BigInt(wanted.deny)) };
        const cleared = (BigInt(wanted.allow) | BigInt(wanted.deny)) & ~(old.allow | old.deny);
        return [{
          title: `Channel #${channel.name} (${channel.id}), access for ${role ? `the role ${quote(role.name)} (${role.id})` : `the member ${change.for}`}`, why, method: "PUT",
          path: `/channels/${channel.id}/permissions/${change.for}`, before: { allow: now.allow, deny: now.deny }, after: { type: role ? 0 : 1, ...wanted },
          undo: { channel: channel.id, for: change.for, ...undo, inherit: namesOf(cleared) },
          readBack: (s) => find(s.channels.find((c) => c.id === channel.id)),
        }];
      }
      case "member": {
        const url = `${guildPath}/members/${change.member}`;
        const member = await call<{ nick: string | null; roles: string[]; user: { username: string } }>("GET", url);
        const wanted = [...new Set([...member.roles.filter((id) => !remove.includes(id)), ...add])];
        for (const id of [...add, ...remove]) editable(id);
        const [before, after] = difference(member, { ...set, roles: wanted });
        const undo = { member: change.member, set: "nick" in before ? { nick: before.nick } : {}, add: remove.filter((id) => member.roles.includes(id)), remove: add.filter((id) => !member.roles.includes(id)) };
        return after ? [{ title: `Member @${member.user.username} (${change.member})`, why, method: "PATCH", path: url, before, after, undo, readBack: url }] : [];
      }
      case "new": {
        if (!NEW.test(change.new!)) throw new Error(`Steward can't create ${change.new}`);
        const after = change.new === "/roles" ? { permissions: "0", ...set } : set;
        for (const o of (set.permission_overwrites ?? []) as Overwrite[]) {
          if ((o.type === 0) !== state.roles.some((r) => r.id === o.id)) throw new Error(`${quote(o.id)} needs type 0 for a role or type 1 for a member`);
        }
        return [{ title: `New: ${change.new}`, why, method: "POST", path: guildPath + change.new, before: null, after, undo: null, readBack: null }];
      }
      case "post": {
        const channel = state.channels.find((c) => c.id === change.post);
        if (!channel) throw new Error(`There is no channel with the ID ${change.post}`);
        // A post never pings anyone unless the plan says so itself.
        const after = { allowed_mentions: { parse: [] }, ...set };
        return [{ title: `New message in #${channel.name} (${channel.id})`, why, method: "POST", path: `/channels/${channel.id}/messages`, before: null, after, undo: null, readBack: null }];
      }
    }
  }

  async function prepare(plan: Plan) {
    const state = await read();
    const steps: Step[] = [];
    const problems: string[] = [];
    // Without it Discord also hides private channels, and a plan could stop halfway.
    if (!state.me.admin) problems.push("The bot has no role with Administrator right now: give it one first");
    for (const [i, change] of plan.changes.entries()) {
      try {
        steps.push(...(await stepsFor(change, state)));
      } catch (error) {
        problems.push(`Change ${i + 1}: ${(error as Error).message}`);
      }
    }
    const paths = steps.filter((s) => s.before).map((s) => s.path);
    const twice = paths.filter((p, i) => paths.indexOf(p) !== i);
    if (twice.length > 0) problems.push(`The plan changes the same thing twice: ${[...new Set(twice)].join(", ")}`);
    const lines = steps.map((s, i) => [`${i + 1}. ${s.title}`, ...(s.why ? [`   Why: ${s.why}`] : []), ...describe(s, state).map((l) => `   ${l}`)].map(plain).join("\n"));
    // Also covers the text that was shown, such as what a role that someone gets may do.
    const code = createHash("sha256").update(JSON.stringify([lines, steps.map((s) => [s.method, s.path, s.before, s.after])])).digest("hex").slice(0, 8);
    return { state, steps, lines, problems: problems.map(plain), code };
  }

  const stamp = () => new Date().toISOString().slice(0, 19).replaceAll(":", "-");
  async function store(name: string, data: unknown) {
    await mkdir(folder, { recursive: true });
    const file = path.join(folder, name);
    await writeFile(file, JSON.stringify(data, null, 2));
    return file;
  }

  return {
    async look() {
      const state = await read();
      const file = await store(`server-${stamp()}.json`, state);
      return `${state.guild.name}: ${state.roles.length} roles, ${state.channels.length} channels. Saved to ${file}`;
    },

    async preview(plan: Plan) {
      const { steps, problems, code, lines } = await prepare(plan);
      if (problems.length > 0) return { code: null, text: [...lines, "", "These changes can't be made, so nothing can be applied yet:", ...problems].join("\n") };
      if (steps.length === 0) return { code: null, text: "The server already looks like this plan. Nothing to change." };
      return { code, text: [...lines, "", `${steps.length} changes. Nothing has been changed yet. Code: ${code}`].join("\n") };
    },

    async apply(plan: Plan, code: string) {
      const { state, steps, problems, code: current } = await prepare(plan);
      if (problems.length > 0) throw new Error(problems.join("\n"));
      if (steps.length === 0) return { done: 0, wrong: [], undoFile: null, text: "The server already looks like this plan. Nothing to change." };
      if (code !== current) throw new Error("The plan or the server has changed since the preview. Nothing was applied: look at a new preview first.");

      const time = stamp();
      await store(`before-${time}.json`, state);
      const undo: Change[] = [];
      const byHand: string[] = [];
      let undoFile: string | null = null;
      let failure: string | null = null;
      let done = 0;
      for (const step of steps) {
        try {
          const answer = await call(step.method, step.path, step.after, `Steward: ${step.why ?? step.title}`);
          done++;
          if (step.undo) undo.unshift({ ...step.undo, why: `Undo: ${step.title}` });
          else byHand.push(`${step.title} (ID ${answer.id})`);
          // Written after every step, so that a crash halfway can be taken back as well.
          undoFile = await store(`undo-${time}.json`, { changes: undo });
        } catch (error) {
          failure = `${step.title}: ${(error as Error).message}`;
          break;
        }
      }

      const after = await read();
      const wrong: string[] = [];
      for (const step of steps.slice(0, done)) {
        if (!step.readBack) continue;
        const now = typeof step.readBack === "string" ? sendable(await call("GET", step.readBack)) : step.readBack(after);
        const nothingLeft = now === undefined && step.after.allow === "0" && step.after.deny === "0";
        if (!nothingLeft && !matches(now, step.after)) wrong.push(step.title);
      }
      const text = [
        `${done} of ${steps.length} changes made and read back.`,
        ...(failure ? [`Stopped at: ${failure}`] : []),
        ...wrong.map((title) => `Not as planned: ${title}`),
        ...(byHand.length > 0 ? [`Undo can't remove what is new: ${byHand.join(", ")}`] : []),
        ...(undoFile ? [`Undo plan: ${undoFile}`] : []),
      ].map(plain).join("\n");
      return { done, wrong, failure, undoFile, text };
    },
  };
}

type Choice = { id?: string; title: string; emoji?: { id: string | null; name: string | null; animated?: boolean } | null; role_ids?: string[] } & Json;
type Question = { id?: string; title: string; options: Choice[] } & Json;

/** Discord shows the emoji of a join question's choice as an object, but only takes it back as separate fields. */
function sendable(now: Json): Json {
  if (!Array.isArray(now.prompts)) return now;
  const choice = ({ emoji, ...rest }: Choice) => ({ ...rest, emoji_id: emoji?.id ?? null, emoji_name: emoji?.name ?? null, emoji_animated: emoji?.animated ?? false });
  return { ...now, prompts: (now.prompts as Question[]).map((q) => ({ ...q, options: q.options.map(choice) })) };
}

/** The wanted fields that differ from now, as [old values, new values]; the second is null if nothing differs. */
function difference(now: Json, wanted: Json): [Json, Json | null] {
  const keys = Object.keys(wanted).filter((k) => !matches(now[k], wanted[k]));
  const pick = (from: Json) => Object.fromEntries(keys.map((k) => [k, from[k] ?? null]));
  return [pick(now), keys.length > 0 ? pick(wanted) : null];
}

/** Whether `now` has everything `wanted` asks for; Discord adds fields of its own to nested settings. */
function matches(now: unknown, wanted: unknown): boolean {
  if (Array.isArray(wanted)) return Array.isArray(now) && now.length === wanted.length && wanted.every((w, i) => (typeof w === "string" ? now.includes(w) && wanted.includes(now[i]) : matches(now[i], w)));
  if (wanted && typeof wanted === "object") return !!now && typeof now === "object" && Object.entries(wanted).every(([k, w]) => matches((now as Json)[k], w));
  return (now ?? null) === (wanted ?? null);
}

function describe({ before, after }: Step, state: State): string[] {
  const roleName = (id: string) => `${quote(state.roles.find((r) => r.id === id)?.name ?? "unknown")} (${id})`;
  const show = (value: unknown) => (value === null || value === "" ? "nothing" : quote(value));
  const lines: string[] = [];
  const warn = (bits: bigint, of = "") => {
    const strong = namesOf(bits).filter((name) => POWERFUL.has(name));
    if (strong.length > 0) lines.push(`CAREFUL, powerful${of}: ${strong.join(", ")}`);
  };
  /** Whoever gets a role gets what it may do on the whole server and in single channels. */
  const warnOfRoles = (ids: string[]) => {
    for (const id of new Set(ids)) {
      const inChannels = state.channels.flatMap((c) => c.permission_overwrites ?? []).filter((o) => o.id === id);
      warn(inChannels.reduce((bits, o) => bits | BigInt(o.allow), BigInt(state.roles.find((r) => r.id === id)?.permissions ?? 0)), `, the role ${roleName(id)} has`);
    }
  };
  for (const [key, value] of Object.entries(after)) {
    if (key === "type" && "allow" in after) continue;
    if (["permissions", "allow", "deny"].includes(key)) {
      const [old, now] = [BigInt(String(before?.[key] ?? 0)), BigInt(String(value))];
      const [gained, lost] = [namesOf(now & ~old), namesOf(old & ~now)];
      const word = { permissions: ["Gets", "Loses"], allow: ["Allowed now", "No longer explicitly allowed"], deny: ["Denied now", "No longer denied"] }[key]!;
      if (gained.length > 0) lines.push(`${word[0]}: ${gained.join(", ")}`);
      if (lost.length > 0) lines.push(`${word[1]}: ${lost.join(", ")}`);
      if (key !== "deny") warn(now & ~old);
    } else if (key === "roles") {
      const [old, now] = [(before?.roles ?? []) as string[], value as string[]];
      const gained = now.filter((id) => !old.includes(id));
      lines.push(...gained.map((id) => `Gets the role ${roleName(id)}`), ...old.filter((id) => !now.includes(id)).map((id) => `Loses the role ${roleName(id)}`));
      warnOfRoles(gained);
    } else if (key === "permission_overwrites") {
      for (const o of value as Overwrite[]) {
        const [allow, deny] = [BigInt(o.allow ?? 0), BigInt(o.deny ?? 0)];
        lines.push(`Access for ${o.type === 0 ? `the role ${roleName(o.id)}` : `the member ${o.id}`}: allowed ${namesOf(allow).join(", ") || "nothing"}; denied ${namesOf(deny).join(", ") || "nothing"}`);
        warn(allow);
      }
    } else if (key === "prompts") {
      // One line for each question or choice that differs, instead of the whole list twice. Found by ID, because titles can repeat.
      const parts = (questions: unknown) =>
        (questions as Question[]).flatMap(({ options, ...q }) => [
          { id: q.id, name: `Question ${quote(q.title)}`, text: JSON.stringify(q), roles: [] as string[] },
          ...options.map((o) => ({ id: o.id, name: `Question ${quote(q.title)}, choice ${quote(o.title)}`, text: JSON.stringify({ ...o, role_ids: (o.role_ids ?? []).map((id) => roleName(id).replaceAll('"', "")) }), roles: o.role_ids ?? [] })),
        ]);
      const [left, now, count] = [parts(before?.prompts ?? []), parts(value), lines.length];
      const order = (list: typeof now, other: typeof now) => list.map((p) => p.id).filter((id) => id && other.some((p) => p.id === id)).join();
      if (order(left, now) !== order(now, left)) lines.push("The order of the questions or choices changes");
      for (const part of now) {
        const at = left.findIndex((p) => p.id && p.id === part.id);
        const [old] = at < 0 ? [] : left.splice(at, 1); // each only once, so a second one with the same ID shows up as new
        if (!old) lines.push(`New: ${part.name}: ${part.text}`);
        else if (old.text !== part.text || old.name !== part.name) lines.push(`${old.name}: ${old.text} -> ${part.name}: ${part.text}`);
        warnOfRoles(part.roles.filter((id) => !old?.roles.includes(id)));
      }
      lines.push(...left.map((p) => `Removed: ${p.name}`));
      if (lines.length === count) lines.push(`prompts: ${show(before?.prompts)} -> ${show(value)}`);
    } else {
      lines.push(before ? `${key}: ${show(before[key])} -> ${show(value)}` : `${key}: ${show(value)}`);
    }
  }
  return lines;
}

if (import.meta.main) {
  const [command, file, code] = process.argv.slice(2);
  const { DISCORD_BOT_TOKEN: token, DISCORD_GUILD_ID: guildId } = process.env; // Bun reads them from .env.local
  if (!token || !guildId) {
    console.error("DISCORD_BOT_TOKEN and DISCORD_GUILD_ID have to be set in .env.local.");
    process.exit(1);
  }
  const bot = steward({ token, guildId, folder: "docs/steward" });
  const plan = async () => JSON.parse(await readFile(file, "utf8")) as Plan;
  if (command === "look") console.log(await bot.look());
  else if (command === "preview" && file) console.log((await bot.preview(await plan())).text);
  else if (command === "apply" && file && code) console.log((await bot.apply(await plan(), code)).text);
  else console.log("Use: look | preview <plan.json> | apply <plan.json> <code>");
}
