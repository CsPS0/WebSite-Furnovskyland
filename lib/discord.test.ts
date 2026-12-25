import { describe, expect, mock, test } from "bun:test";
import { DISCORD_ROLES } from "./governance-config";

mock.module("server-only", () => ({}));
const { canLogin, canManageParliament, canPublishCampaign, canVoteIn, isAdmin, isEmperor } = await import("./discord");

const member = (...roles: string[]) => ({ roles, joinedAt: null });

describe("someone in quarantine or not yet verified has no powers, whatever office they hold", () => {
  const powers = {
    isAdmin: [isAdmin, DISCORD_ROLES.MODERATOR],
    isEmperor: [isEmperor, DISCORD_ROLES.EMPEROR],
    canManageParliament: [canManageParliament, DISCORD_ROLES.SPEAKER],
    canPublishCampaign: [canPublishCampaign, DISCORD_ROLES.PARTY_LEADER],
    canLogin: [canLogin, DISCORD_ROLES.CITIZEN],
    canVoteInParliament: [(m: ReturnType<typeof member> | null) => canVoteIn(m, [DISCORD_ROLES.MP]), DISCORD_ROLES.MP],
  } as const;
  for (const [name, [allowed, role]] of Object.entries(powers)) {
    test(name, () => {
      expect(allowed(member(role))).toBe(true);
      expect(allowed(member(role, DISCORD_ROLES.QUARANTINE))).toBe(false);
      expect(allowed(member(DISCORD_ROLES.UNVERIFIED, role))).toBe(false);
      expect(allowed(null)).toBe(false);
    });
  }
});

test("a vote without roles is open to every member, one with roles only to them", () => {
  expect(canVoteIn(member(), [])).toBe(true);
  expect(canVoteIn(member(DISCORD_ROLES.CITIZEN), [DISCORD_ROLES.MP])).toBe(false);
});
