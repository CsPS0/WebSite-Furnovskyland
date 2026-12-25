"use server";

import { createHmac, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { refresh } from "next/cache";
import { canVoteIn, getMember } from "@/lib/discord";
import { getElection, saveBallot } from "@/lib/elections";
import { dictionaryFor } from "@/lib/i18n";
import { cookieOptions, getSessionUser } from "@/lib/session";
import { isValidChoice } from "@/lib/tally";

export type VoteState = { ok?: boolean; error?: string } | null;

const DEVICE_COOKIE = "fl_device";

/** Reads the ballot form: radio/checkbox `choice` values, or `rank-<optionId>` numbers for ranked votes. */
function readChoice(form: FormData, type: string): number[] | "duplicateRank" {
  if (type !== "ranked") return form.getAll("choice").map(Number);
  const ranks = [...form.entries()]
    .filter(([key, value]) => key.startsWith("rank-") && String(value).trim() !== "")
    .map(([key, value]) => ({ id: Number(key.slice(5)), rank: Number(value) }));
  if (ranks.some((r) => !Number.isInteger(r.rank) || r.rank < 1)) return [NaN]; // fails isValidChoice
  // Two options with the same number would be ambiguous, so that ballot is rejected.
  if (new Set(ranks.map((r) => r.rank)).size !== ranks.length) return "duplicateRank";
  return ranks.sort((a, b) => a.rank - b.rank).map((r) => r.id);
}

export async function castVote(_prev: VoteState, form: FormData): Promise<VoteState> {
  const t = dictionaryFor(String(form.get("lang"))).vote;
  const user = await getSessionUser();
  if (!user) return { error: t.loginToVote };

  const election = await getElection(Number(form.get("electionId")));
  const now = new Date();
  if (!election || !["scheduled", "open"].includes(election.status) || now < election.opensAt || now >= election.closesAt) {
    return { error: t.notOpen };
  }

  let member;
  try {
    member = await getMember(user.id);
  } catch {
    return { error: t.error };
  }
  if (!member) return { error: t.notMember };
  if (!canVoteIn(member, election.eligibleRoleIds)) return { error: t.notEligible };

  const choice = readChoice(form, election.type);
  if (choice === "duplicateRank") return { error: t.errors.duplicateRank };
  if (choice.length === 0) return { error: election.type === "ranked" ? t.errors.emptyRank : t.errors.empty };
  if (!isValidChoice(election.type, election.maxPicks, election.options.map((o) => o.id), choice)) {
    return { error: t.invalid };
  }

  const jar = await cookies();
  const knownDevice = jar.get(DEVICE_COOKIE)?.value;
  const deviceId = knownDevice || randomBytes(16).toString("base64url");
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  // Without a secret the IPv4 space could be brute-forced back out of the hash.
  if (!process.env.IP_HASH_SECRET) throw new Error("IP_HASH_SECRET is not set");
  const ipHash = createHmac("sha256", process.env.IP_HASH_SECRET).update(ip).digest("base64url");

  const saved = await saveBallot({ electionId: election.id, userId: user.id, choice, deviceId, ipHash, memberJoinedAt: member.joinedAt });
  if (!saved) return { error: t.notOpen };

  // Only after saving: a new cookie reloads the page, and on a closed vote that would remove the form with the message above.
  if (!knownDevice) jar.set(DEVICE_COOKIE, deviceId, { ...cookieOptions, maxAge: 2 * 365 * 24 * 3600 });
  refresh();
  return { ok: true };
}
