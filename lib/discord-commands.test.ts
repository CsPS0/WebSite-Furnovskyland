import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, test } from "bun:test";
import type { Election } from "@/db/schema";
import { COMMANDS, isFromDiscord, lawReply, replyLang, votesReply } from "./discord-commands";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const keyHex = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
const signed = (body: string, timestamp = "1800000000", key = privateKey) =>
  new Headers({ "x-signature-ed25519": sign(null, Buffer.from(timestamp + body), key).toString("hex"), "x-signature-timestamp": timestamp });

test("only requests signed by Discord for exactly this text and time are accepted", () => {
  expect(isFromDiscord(keyHex, signed("{}"), "{}")).toBe(true);
  expect(isFromDiscord(keyHex, signed("{}"), '{"type":1}')).toBe(false);
  const later = signed("{}");
  later.set("x-signature-timestamp", "1800000001");
  expect(isFromDiscord(keyHex, later, "{}")).toBe(false);
  expect(isFromDiscord(keyHex, signed("{}", undefined, generateKeyPairSync("ed25519").privateKey), "{}")).toBe(false);
  for (const signature of ["", "zz", "00".repeat(64)]) {
    expect(isFromDiscord(keyHex, new Headers({ "x-signature-ed25519": signature, "x-signature-timestamp": "1" }), "{}")).toBe(false);
  }
  expect(isFromDiscord(keyHex, new Headers(), "{}")).toBe(false);
});

const vote = (id: number, title: string) => ({ id, title, opensAt: new Date("2027-01-01"), closesAt: new Date("2027-01-03") }) as Election;
const law = (id: number, title: string) => ({ id, title, inForceSince: new Date("2027-01-03"), counts: { yes: 9, no: 2, abstain: 1 } });
type Embed = { fields: { name: string; value: string }[] };
const fields = (r: ReturnType<typeof lawReply>) => (r.data.embeds?.[0] as Embed | undefined)?.fields ?? [];

describe("replies", () => {
  test("are seen only by the person who asked and ping nobody", () => {
    for (const r of [votesReply([], [], "en"), votesReply([vote(1, "@everyone")], [], "en"), lawReply([law(1, "@everyone")], "", "en"), lawReply([], "@everyone", "en")]) {
      expect(r).toMatchObject({ type: 4, data: { flags: 64, allowed_mentions: { parse: [] } } });
    }
  });

  test("/votes lists open votes before upcoming ones, in the reader's language", () => {
    const list = fields(votesReply([vote(1, "Open")], [vote(2, "Later")], "hu"));
    expect(list.map((f) => f.name)).toEqual(["Open", "Later"]);
    expect(list[0].value).toContain("/hu/szavazas/1/");
    expect(votesReply([], [], "de").data.content).toContain("/de/szavazas/");
  });

  test("/law finds titles without accents or capital letters", () => {
    const laws = [law(1, "Törvény a költségvetésről"), law(2, "Budget Act")];
    expect(fields(lawReply(laws, "KOLTSEG", "en")).map((f) => f.name)).toEqual(["Törvény a költségvetésről"]);
    expect(fields(lawReply(laws, " ", "en"))).toHaveLength(2);
    expect(lawReply(laws, "tax", "en").data.content).toContain("tax");
  });

  test("stay within Discord's limits", () => {
    const many = Array.from({ length: 40 }, (_, i) => law(i, "x".repeat(200)));
    for (const r of [lawReply(many, "", "hu"), votesReply(many.map((l) => vote(l.id, l.title)), [], "hu")]) expect(JSON.stringify(r.data.embeds).length).toBeLessThan(6000);
    for (const c of COMMANDS) {
      expect(c.name).toMatch(/^[a-z]{1,32}$/);
      for (const d of [c, ...("options" in c ? c.options! : [])]) for (const text of [d.description, ...Object.values(d.description_localizations)]) expect(text.length).toBeLessThanOrEqual(100);
    }
  });

  test("the language falls back to English", () => {
    expect(["hu", "de", "en-US", "fr", undefined].map(replyLang)).toEqual(["hu", "de", "en", "en", "en"]);
  });
});
