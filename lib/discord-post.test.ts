import { afterEach, describe, expect, test } from "bun:test";
import type { Election } from "@/db/schema";
import { buildPost } from "./discord-post";
import { DISCORD_ROLES } from "./governance-config";

const ROLE = "123456789012345678";
const vote = (extra: Partial<Election> = {}) =>
  ({
    id: 7, title: "Budget @everyone", description: "Please read <@&999999999999999999>.", type: "law", eligibleRoleIds: [], resultsVisibility: "after_close",
    status: "open", closesAt: new Date("2027-01-02T12:00:00Z"), vetoEndsAt: null, eligibleCount: 293,
    result: { kind: "law", total: 36, counts: { yes: 30, no: 5, abstain: 1 }, outcome: "passed" }, ...extra,
  }) as Election;
const post = (kind: Parameters<typeof buildPost>[0], extra?: Partial<Election>) => buildPost(kind, vote(extra), String);

afterEach(() => {
  delete process.env.VOTER_ROLE_ID;
  delete process.env.ANNOUNCE_LANG;
});

describe("Discord posts", () => {
  test("come in English and Hungarian unless set otherwise", () => {
    const titles = () => post("reminder").embeds.map((e) => e.title);
    expect(titles()).toEqual(["⏰ Last day to vote: Budget @everyone", "⏰ Utolsó nap a szavazásra: Budget @everyone"]);
    process.env.ANNOUNCE_LANG = "de";
    expect(titles()).toEqual(["⏰ Letzter Tag zum Abstimmen: Budget @everyone"]);
  });

  test("ping only the voter role, only for votes open to all citizens, and only when it helps to vote", () => {
    expect(post("opened")).toMatchObject({ allowed_mentions: { parse: [], roles: [] } });
    process.env.VOTER_ROLE_ID = ROLE;
    for (const eligibleRoleIds of [[], [DISCORD_ROLES.CITIZEN]]) {
      expect(post("opened", { eligibleRoleIds })).toMatchObject({ content: `<@&${ROLE}>`, allowed_mentions: { parse: [], roles: [ROLE] } });
    }
    for (const quiet of [post("result"), post("cancelled"), post("gazette"), post("reminder", { eligibleRoleIds: [DISCORD_ROLES.MP] })]) {
      expect(quiet.content).toBeUndefined();
      expect(quiet.allowed_mentions).toEqual({ parse: [], roles: [] });
    }
  });

  test("show the turnout, or just the ballots if nobody knows how many could vote", () => {
    expect(post("result").embeds[0].description).toStartWith("Turnout: 36 of 293 (12%)\nYes: 30");
    expect(post("result", { eligibleCount: null }).embeds[0].description).toStartWith("36 ballots\nYes: 30");
    expect(post("result", { eligibleCount: 20 }).embeds[0].description).toStartWith("36 ballots"); // members left since
  });

  test("never give numbers before the vote is over or when they are restricted", () => {
    const texts = [post("opened"), post("reminder"), post("cancelled"), ...(["admin_only", "eligible_only"] as const).map((v) => post("result", { resultsVisibility: v }))];
    for (const p of texts) expect(JSON.stringify(p.embeds)).not.toMatch(/\b(36|30|293|12%)\b/);
  });

  test("fit Discord's limits even with the longest texts", () => {
    const long = { title: "t".repeat(200), description: "d".repeat(4000) };
    for (const kind of ["opened", "result", "gazette"] as const) {
      const { embeds } = buildPost(kind, vote({ ...long, result: { kind: "plurality", total: 50, outcome: "decided", winners: [1], tied: [], counts: Array.from({ length: 50 }, (_, i) => ({ optionId: i, votes: 1 })) } }), () => "x".repeat(200));
      expect(embeds.reduce((n, e) => n + e.title.length + e.description.length, 0)).toBeLessThan(6000);
      for (const e of embeds) expect(e.title.length).toBeLessThanOrEqual(256);
    }
  });
});
