import { expect, test } from "bun:test";
import type { GovernmentRow } from "@/data/government";
import { DISCORD_ROLES as R } from "./governance-config";
import { officesFrom } from "./government";

const listed: GovernmentRow[] = [
  { role: "acting_pm", person: "Ada", name: "Acting PM Ada (@ada)", duty: "foreign" },
  { role: "pm_on_leave", person: "Bob", name: "Prime Minister Bob (@bob)", duty: "internal_work" },
  { role: "minister", person: "Bob444", name: "Minister Bob444", duty: "statistics" },
  { role: "minister", person: "Éva Kis", name: "Minister Éva Kis", duty: "communication" },
];
const member = (username: string, nickname: string | null, ...roles: string[]) => ({ username, nickname, roles, joinedAt: null });
const table = (o: ReturnType<typeof officesFrom>) => o.government.map((h) => [h.role, h.name, h.duty]);

test("offices come from the roles, portfolios and leave from the list", () => {
  const offices = officesFrom(
    [
      member("citizen", "Minister of nothing", R.CITIZEN),
      member("newcomer", null, R.MINISTER),
      member("renamed", "Minister Éva Kis 🦊", R.MINISTER),
      member("bob4", "Deputy PM Bob444", R.MINISTER, R.DEPUTY_PM, R.SPEAKER),
      member("ada", "Acting PM Ada", R.PRIME_MINISTER, R.MINISTER),
      member("judge", "Chief Justice Cid", R.CHIEF_JUSTICE),
    ],
    listed,
  );
  expect(table(offices)).toEqual([
    ["acting_pm", "Acting PM Ada (@ada)", "foreign"],
    ["pm_on_leave", "Prime Minister Bob (@bob)", "internal_work"],
    ["deputy_pm", "Deputy PM Bob444 (@bob4)", "statistics"],
    ["minister", "Minister Éva Kis 🦊 (@renamed)", "communication"],
    ["minister", "@newcomer", null],
  ]);
  expect(offices).toMatchObject({ pm: { role: "acting_pm", name: "Ada (@ada)" }, speaker: "Bob444 (@bob4)", chiefJustice: "Cid (@judge)" });
});

test("back from leave, the prime minister is listed once", () => {
  expect(table(officesFrom([member("bob", "PM Bob", R.PRIME_MINISTER)], listed))).toEqual([["pm", "PM Bob (@bob)", "internal_work"]]);
});

test("nobody in quarantine is shown, and without any office holder the list stands in", () => {
  expect(officesFrom([member("ada", "PM Ada", R.PRIME_MINISTER, R.QUARANTINE)], listed)).toMatchObject({ government: listed, pm: null });
});
