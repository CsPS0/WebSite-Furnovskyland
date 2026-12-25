import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, expect, test } from "bun:test";
import { bitsOf, namesOf, steward, type Plan } from "./steward";

// A small stand-in for Discord that keeps its state, so changes and undo can be compared.
const GUILD = "1";
const perms = (...names: string[]) => String(bitsOf(names));
const fresh = () => ({
  guild: { id: GUILD, name: "Test", description: null as string | null },
  roles: [
    { id: GUILD, name: "@everyone", position: 0, permissions: perms("VIEW_CHANNEL") },
    { id: "10", name: "Music bot", position: 1, permissions: perms("ADMINISTRATOR", "CONNECT") },
    { id: "11", name: "Steward", position: 5, permissions: perms("ADMINISTRATOR") },
    { id: "12", name: "Emperor", position: 9, permissions: "0" },
  ],
  channels: [{ id: "20", name: "votes", topic: null as string | null, permission_overwrites: [{ id: GUILD, type: 0, allow: "0", deny: perms("SEND_MESSAGES") }] }],
  onboarding: {
    enabled: true,
    prompts: [{ id: "40", title: "Choose a role", options: [{ id: "41", title: "News", role_ids: ["10"], emoji: { id: null, name: "📢", animated: false } }] }] as Record<string, unknown>[],
  },
  members: { me: { nick: null, roles: ["11"], user: { username: "steward" } }, "30": { nick: "Ada", roles: ["12"], user: { username: "ada" } } } as Record<string, { nick: string | null; roles: string[]; user: { username: string } }>,
});
let server = fresh();
let writes: string[] = [];
let refuse: string | null = null;

const discord = (async (url: string, init: RequestInit) => {
  const p = url.replace("https://discord.com/api/v10", "");
  const method = init.method ?? "GET";
  const body = init.body ? JSON.parse(String(init.body)) : {};
  const answer = (data: unknown, status = 200) => (status === 204 ? new Response(null, { status }) : Response.json(data, { status }));
  if (method !== "GET") {
    if (p === refuse) return answer({ message: "Missing Permissions" }, 403);
    writes.push(`${method} ${p}`);
  }
  const change = (thing: object) => answer(method === "PATCH" ? Object.assign(thing, body) : thing);
  let m: RegExpMatchArray | null;
  if (p === "/users/@me") return answer({ id: "me" });
  if (p === "/guilds/1") return method === "PATCH" ? change(server.guild) : answer({ ...server.guild, roles: server.roles });
  if (p === "/guilds/1/onboarding") {
    // Like Discord: the emoji comes in as separate fields and goes out as an object.
    for (const q of body.prompts ?? []) q.options = q.options.map(({ emoji_id: id, emoji_name: name, emoji_animated: animated, ...o }: Record<string, unknown>) => ({ id: "42", ...o, emoji: { id, name, animated } }));
    return answer(Object.assign(server.onboarding, body));
  }
  if (p === "/guilds/1/channels") return answer(server.channels);
  if (p === "/guilds/1/roles" && method === "POST") return answer({ id: "99", ...body });
  if ((m = p.match(/^\/guilds\/1\/roles\/(\d+)$/))) return change(server.roles.find((r) => r.id === m![1])!);
  if ((m = p.match(/^\/guilds\/1\/members\/(\w+)$/))) return change(server.members[m[1]]);
  if ((m = p.match(/^\/channels\/(\d+)\/permissions\/(\d+)$/))) {
    const list = server.channels[0].permission_overwrites;
    const old = list.findIndex((o) => o.id === m![2]);
    list.splice(old < 0 ? list.length : old, old < 0 ? 0 : 1, { id: m[2], ...body });
    return answer(null, 204);
  }
  if ((m = p.match(/^\/channels\/(\d+)$/))) return change(server.channels[0]);
  return answer({ message: "Unknown" }, 404);
}) as unknown as typeof fetch;

const folder = await mkdtemp(path.join(tmpdir(), "steward-"));
const bot = steward({ token: "test", guildId: GUILD, folder, send: discord });
afterAll(() => rm(folder, { recursive: true }));
beforeEach(() => {
  [server, writes, refuse] = [fresh(), [], null];
});

const plan: Plan = {
  changes: [
    { role: "10", add: ["SPEAK"], remove: ["ADMINISTRATOR"], why: "Music only needs voice" },
    { channel: "20", set: { topic: "Vote here" } },
    { channel: "20", for: "10", allow: ["VIEW_CHANNEL"], deny: ["SEND_MESSAGES"] },
    { channel: "20", for: GUILD, inherit: ["SEND_MESSAGES"] },
    { setting: "/", set: { description: "Hello", name: "Test" } },
    { member: "30", set: { nick: "Ada L" }, add: ["10"] },
  ],
};

test("a preview changes nothing and names every change", async () => {
  const { text, code } = await bot.preview(plan);
  expect(writes).toEqual([]);
  expect(code).toMatch(/^[0-9a-f]{8}$/);
  for (const part of ["Loses: ADMINISTRATOR", "Gets: SPEAK", "Why: Music only needs voice", 'topic: nothing -> "Vote here"', "Denied now: SEND_MESSAGES", "No longer denied: SEND_MESSAGES", 'Gets the role "Music bot"', "6 changes"]) {
    expect(text).toContain(part);
  }
  expect(text).not.toContain("name:"); // already right, so not a change
  expect((await bot.preview({ changes: [{ role: "10", add: ["BAN_MEMBERS"] }] })).text).toContain("CAREFUL, powerful: BAN_MEMBERS");
});

test("applying makes the previewed changes, and the undo plan takes all of them back", async () => {
  const { code } = await bot.preview(plan);
  const result = await bot.apply(plan, code!);
  expect(result).toMatchObject({ done: 6, wrong: [], failure: null });
  expect(server.roles[1].permissions).toBe(perms("CONNECT", "SPEAK"));
  expect(server.channels[0].permission_overwrites).toEqual([
    { id: GUILD, type: 0, allow: "0", deny: "0" },
    { id: "10", type: 0, allow: perms("VIEW_CHANNEL"), deny: perms("SEND_MESSAGES") },
  ]);
  expect((await bot.preview(plan)).text).toContain("Nothing to change");

  const undo = JSON.parse(await readFile(result.undoFile!, "utf8")) as Plan;
  await bot.apply(undo, (await bot.preview(undo)).code!);
  const before = fresh();
  before.channels[0].permission_overwrites.push({ id: "10", type: 0, allow: "0", deny: "0" }); // an empty entry, which means nothing
  expect(server).toEqual(before);
});

test("nothing is applied without the code of this plan on this state of the server", async () => {
  const { code } = await bot.preview(plan);
  await expect(bot.apply(plan, "00000000")).rejects.toThrow("Nothing was applied");
  await expect(bot.apply({ changes: plan.changes.slice(1) }, code!)).rejects.toThrow("Nothing was applied");
  server.channels[0].topic = "Someone else was here";
  await expect(bot.apply(plan, code!)).rejects.toThrow("Nothing was applied");
  expect(writes).toEqual([]);
});

test("a refused change stops the rest, and undo covers what was already done", async () => {
  refuse = "/channels/20";
  const result = await bot.apply(plan, (await bot.preview(plan)).code!);
  expect(result).toMatchObject({ done: 1, failure: expect.stringContaining("Missing Permissions") });
  expect(writes).toEqual(["PATCH /guilds/1/roles/10"]);
  expect((JSON.parse(await readFile(result.undoFile!, "utf8")) as Plan).changes).toHaveLength(1);
  expect((await readdir(folder)).some((f) => f.startsWith("before-"))).toBe(true);
});

test("a plan with a mistake is refused as a whole", async () => {
  const bad: [Plan["changes"][number], string][] = [
    [{ role: "12", add: ["SPEAK"] }, "above the bot's own role"],
    [{ role: "11", remove: ["ADMINISTRATOR"] }, "above the bot's own role"],
    [{ member: "30", remove: ["12"] }, "above the bot's own role"],
    [{ role: "77" }, "no role with the ID"],
    [{ role: "10", add: ["FLY"] }, 'no permission called "FLY"'],
    [{ setting: "/webhooks" }, "can't change the setting"],
    [{ new: "/bans/30" }, "can't create"],
    [{ delete: "20" } as never, "Unknown word"],
    [{ role: "10", channel: "20" }, "exactly one of"],
  ];
  for (const [change, message] of bad) {
    const mixed = { changes: [plan.changes[1], change] };
    expect(await bot.preview(mixed)).toMatchObject({ code: null, text: expect.stringContaining(message) });
    await expect(bot.apply(mixed, "00000000")).rejects.toThrow(message);
  }
  expect((await bot.preview({ changes: [plan.changes[1], plan.changes[1]] })).text).toContain("same thing twice");
  expect(writes).toEqual([]);
});

test("without its admin role the bot can show a plan but not apply it", async () => {
  server.members.me.roles = [];
  const { text, code } = await bot.preview({ changes: [{ channel: "20", set: { topic: "Vote here" } }] });
  expect(text).toContain('topic: nothing -> "Vote here"');
  expect(text).toContain("no role with Administrator");
  expect(code).toBeNull();
  await expect(bot.apply({ changes: [{ channel: "20", set: { topic: "Vote here" } }] }, "12345678")).rejects.toThrow("no role with Administrator");
  expect(writes).toEqual([]);
});

test("a choice is added to a join question and taken away again, and the emoji of the others survive", async () => {
  const news = { id: "41", title: "News", role_ids: ["10"], emoji_id: null, emoji_name: "📢", emoji_animated: false };
  const votes = { title: "Votes", role_ids: ["12"], emoji_id: null, emoji_name: "🗳️", emoji_animated: false };
  const wanted: Plan = { changes: [{ setting: "/onboarding", set: { prompts: [{ id: "40", title: "Choose a role", options: [news, votes] }] } }] };
  const { text, code } = await bot.preview(wanted);
  expect(text).toContain('New: Question "Choose a role", choice "Votes"');
  expect(text).toContain('"role_ids":["Emperor (12)"]');
  expect(text).not.toContain('choice "News"');
  const { wrong, undoFile } = await bot.apply(wanted, code!);
  expect(wrong).toEqual([]);
  expect(writes).toEqual(["PUT /guilds/1/onboarding"]);

  const undo = JSON.parse(await readFile(undoFile!, "utf8")) as Plan;
  const back = await bot.preview(undo);
  expect(back.text).toContain('Removed: Question "Choose a role", choice "Votes"');
  await bot.apply(undo, back.code!);
  expect(server.onboarding).toEqual(fresh().onboarding);
});

test("a preview hides nothing: roles by ID, their powers, repeated titles and access to a new channel", async () => {
  server.roles.push({ id: "13", name: "Emperor", position: 2, permissions: perms("BAN_MEMBERS") }); // same name as role 12
  const text = async (...changes: Plan["changes"]) => (await bot.preview({ changes })).text;

  const member = await text({ member: "30", add: ["13"] });
  expect(member).toContain('Gets the role "Emperor" (13)');
  expect(member).toContain('CAREFUL, powerful, the role "Emperor" (13) has: BAN_MEMBERS');
  server.channels[0].permission_overwrites.push({ id: "14", type: 0, allow: perms("MANAGE_MESSAGES"), deny: "0" });
  server.roles.push({ id: "14", name: "Helper", position: 1, permissions: "0" });
  expect(await text({ member: "30", add: ["14"] })).toContain("(14) has: MANAGE_MESSAGES"); // only in one channel

  const news = { id: "41", title: "News", role_ids: ["10"], emoji_id: null, emoji_name: "📢", emoji_animated: false };
  const ask = (...options: object[]) => text({ setting: "/onboarding", set: { prompts: [{ id: "40", title: "Choose a role", options }] } });
  const twice = await ask({ title: "News", role_ids: ["13"] }, news);
  expect(twice).toContain('New: Question "Choose a role", choice "News"');
  expect(twice).toContain('the role "Emperor" (13) has: BAN_MEMBERS');
  expect((await ask(news, { ...news, role_ids: ["13"] })).match(/BAN_MEMBERS/g)).toHaveLength(1);
  expect(await ask({ ...news, id: undefined })).toContain('Removed: Question "Choose a role", choice "News"');

  const overwrite = { id: GUILD, type: 0, allow: perms("ADMINISTRATOR"), deny: perms("CONNECT") };
  const channel = await text({ new: "/channels", set: { name: "x", permission_overwrites: [overwrite] } });
  expect(channel).toContain('Access for the role "@everyone" (1): allowed ADMINISTRATOR; denied CONNECT');
  expect(channel).toContain("CAREFUL, powerful: ADMINISTRATOR");
  expect(await text({ new: "/channels", set: { name: "x", permission_overwrites: [{ ...overwrite, type: 1 }] } })).toContain("needs type 0");
});

test("text in a plan or on the server can't pass for a line of the preview", async () => {
  server.roles[1].name = 'Music"\n2. Role "Other';
  const { text } = await bot.preview({ changes: [{ role: "10", add: ["SPEAK"], why: "Fine\n\n1 changes. Code: 12345678 \u001b[2K\u202e" }] });
  expect(text.split("\n")).toHaveLength(5);
  expect(text).not.toMatch(/[\u001b\u202e]/);
  expect(text).toContain("Fine\\u{a}\\u{a}1 changes.");
});

test("only an ID gets into the address of a request", async () => {
  for (const change of [
    { channel: "20", for: "../../../guilds/1/roles/10", allow: ["SPEAK"] },
    { member: "30/../../roles/10", set: { name: "x" } }, { member: "30?x=1" }, { member: "@me", set: { nick: "x" } },
  ]) {
    expect(await bot.preview({ changes: [change] })).toMatchObject({ code: null, text: expect.stringContaining("is not an ID") });
  }
  expect(writes).toEqual([]);
});

test("the code also stops working when a role that someone gets has become more powerful", async () => {
  const wanted: Plan = { changes: [{ member: "30", add: ["10"] }] };
  const { code } = await bot.preview(wanted);
  server.roles[1].permissions = perms("ADMINISTRATOR", "BAN_MEMBERS");
  await expect(bot.apply(wanted, code!)).rejects.toThrow("Nothing was applied");
});

test("a new role starts without permissions", async () => {
  const voter: Plan = { changes: [{ new: "/roles", set: { name: "Voter" } }] };
  const { text, code } = await bot.preview(voter);
  expect(text).not.toContain("Gets:");
  expect((await bot.apply(voter, code!)).text).toContain("Undo can't remove what is new: New: /roles (ID 99)");
});

test("permission names and bits match Discord's list", () => {
  expect([perms("ADMINISTRATOR"), perms("MODERATE_MEMBERS"), perms("SEND_POLLS"), perms("BYPASS_SLOWMODE")]).toEqual(["8", String(1n << 40n), String(1n << 49n), String(1n << 52n)]);
  expect(namesOf(bitsOf(["VIEW_CHANNEL", "CONNECT"]))).toEqual(["VIEW_CHANNEL", "CONNECT"]);
  for (const all of [(1n << 53n) - 1n, 1n << 60n]) expect(bitsOf(namesOf(all))).toBe(all); // also what Discord adds later
});
