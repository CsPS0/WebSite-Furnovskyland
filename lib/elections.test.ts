import { beforeEach, describe, expect, mock, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq, sql } from "drizzle-orm";
import * as schema from "../db/schema";

// An in-memory database, and no announcements: these tests must never reach .pglite, Neon or Discord.
const db = drizzle(new PGlite(), { schema });
mock.module("server-only", () => ({}));
// Runs once, just before closeIfDue saves a result, to let something happen between its count and its save.
let beforeSaving = async () => {};
const withSeam: typeof db = new Proxy(db, {
  get: (target, key, self) =>
    key !== "with"
      ? Reflect.get(target, key, self)
      : (...queries: Parameters<typeof db.with>) => ({
          select: () => ({
            from: async (source: never) => {
              const run = beforeSaving;
              beforeSaving = async () => {};
              await run();
              return target.with(...queries).select().from(source);
            },
          }),
        }),
});
mock.module("@/db", () => ({ getDb: async () => withSeam }));
const announce = mock<(kind: string, election: unknown) => Promise<void>>(async () => {});
const posted = () => announce.mock.calls.map(([kind]) => kind);
mock.module("./announce", () => ({ announce }));
let eligible: number | null = 10;
mock.module("./turnout", () => ({ countEligibleVoters: async () => eligible }));

const { cancelElection, displayStatus, getElection, getUserBallot, needsSync, saveBallot, sendDuePosts, shownStatus, syncElection, vetoElection } = await import("./elections");
const { listPassedLaws } = await import("./laws");

await migrate(db, { migrationsFolder: "drizzle" });
await db.insert(schema.users).values(["ada", "bob", "cid"].map((id) => ({ id, name: id })));

const HOUR = 3600_000;
const fromNow = (hours: number) => new Date(Date.now() + hours * HOUR);

async function makeVote(extra: Partial<typeof schema.elections.$inferInsert> = {}) {
  const [{ id }] = await db
    .insert(schema.elections)
    .values({ title: "Test", type: "law", status: "open", opensAt: fromNow(-1), closesAt: fromNow(1), createdBy: "ada", ...extra })
    .returning({ id: schema.elections.id });
  await db.insert(schema.options).values(["yes", "no", "abstain"].map((label, position) => ({ electionId: id, label, position })));
  return (await getElection(id))!;
}

const cast = (electionId: number, userId: string, ...choice: number[]) =>
  saveBallot({ electionId, userId, choice, deviceId: "device", ipHash: "ip", memberJoinedAt: new Date("2024-01-01") });

const setVote = (id: number, set: Partial<typeof schema.elections.$inferInsert>) =>
  db.update(schema.elections).set(set).where(eq(schema.elections.id, id));

const setVoided = (electionId: number, voided: boolean) =>
  db.update(schema.ballots).set({ voided }).where(eq(schema.ballots.electionId, electionId));

const choicesOf = async (id: number) =>
  (await db.select().from(schema.ballots).where(eq(schema.ballots.electionId, id)).orderBy(schema.ballots.id)).map((b) => [b.userId, b.choice]);

/** Makes every change to an existing ballot fail, as if the database broke down at that moment. */
async function refuseBallotChanges() {
  await db.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
  await db.execute(sql`create trigger refuse before update on ballots for each row execute function refuse()`);
}
const allowBallotChanges = () => db.execute(sql`drop function refuse cascade`);

beforeEach(() => announce.mockClear());

describe("saveBallot", () => {
  test("stores a ballot with its choices in order", async () => {
    const vote = await makeVote({ type: "ranked" });
    const [a, b, c] = vote.options.map((o) => o.id);
    expect(await cast(vote.id, "ada", c, a, b)).toBe(true);
    expect(await getUserBallot(vote.id, "ada")).toMatchObject({
      choice: [c, a, b],
      deviceId: "device",
      ipHash: "ip",
      memberJoinedAt: new Date("2024-01-01"),
      voided: false,
    });
  });

  test("a changed vote replaces the choice but not the admin decision or the first vote time", async () => {
    const vote = await makeVote();
    const [yes, no] = vote.options.map((o) => o.id);
    await cast(vote.id, "ada", yes);
    await setVoided(vote.id, true);
    const first = (await getUserBallot(vote.id, "ada"))!;
    expect(await cast(vote.id, "ada", no)).toBe(true);
    expect(await getUserBallot(vote.id, "ada")).toMatchObject({ id: first.id, choice: [no], voided: true, createdAt: first.createdAt });
  });

  test("remembers every device and connection a voter used", async () => {
    const vote = await makeVote();
    const ballot = { electionId: vote.id, userId: "ada", choice: [vote.options[0].id], memberJoinedAt: null };
    for (const n of [1, 2, 1, 3]) await saveBallot({ ...ballot, deviceId: `device${n}`, ipHash: `ip${n}` });
    const saved = (await getUserBallot(vote.id, "ada"))!;
    expect(saved).toMatchObject({ deviceId: "device3", ipHash: "ip3" });
    expect(saved.earlierDeviceIds.toSorted()).toEqual(["device1", "device2"]);
    expect(saved.earlierIpHashes.toSorted()).toEqual(["ip1", "ip2"]);
  });

  test("refuses once the closing time has passed and keeps the earlier choice", async () => {
    const vote = await makeVote();
    const [yes, no] = vote.options.map((o) => o.id);
    await cast(vote.id, "ada", yes);
    await setVote(vote.id, { closesAt: fromNow(-0.01) }); // still marked open: the job that closes it is late
    expect(await cast(vote.id, "ada", no)).toBe(false);
    expect(await cast(vote.id, "bob", no)).toBe(false);
    expect((await getUserBallot(vote.id, "ada"))!.choice).toEqual([yes]);
    expect(await getUserBallot(vote.id, "bob")).toBeNull();
  });

  test("refuses a vote that is counted, cancelled or not open yet", async () => {
    for (const set of [{ status: "final" }, { status: "closed" }, { status: "cancelled" }, { status: "draft" }, { opensAt: fromNow(0.5) }] as const) {
      const vote = await makeVote(set);
      expect(await cast(vote.id, "ada", vote.options[0].id)).toBe(false);
    }
  });

  test("accepts a vote whose opening time has passed before the job marked it open", async () => {
    const vote = await makeVote({ status: "scheduled" });
    expect(await cast(vote.id, "ada", vote.options[0].id)).toBe(true);
  });
});

test("there is no result before the vote closes, and voided ballots are left out of it", async () => {
  const vote = await makeVote();
  const [yes, no] = vote.options.map((o) => o.id);
  await cast(vote.id, "ada", yes);
  await cast(vote.id, "bob", no);
  await cast(vote.id, "cid", no);
  await db.update(schema.ballots).set({ voided: true }).where(eq(schema.ballots.id, (await getUserBallot(vote.id, "bob"))!.id));
  await syncElection(vote.id);
  expect(await getElection(vote.id)).toMatchObject({ status: "open", result: null });

  await syncElection(vote.id, fromNow(2));
  expect((await getElection(vote.id))!.result).toMatchObject({ total: 2, counts: { yes: 1, no: 1, abstain: 0 } });
});

describe("what each person picked is erased when the vote is counted", () => {
  test("the totals and the list of voters stay, voided ballots are erased too, other votes keep theirs", async () => {
    const [vote, other] = [await makeVote({ vetoHours: 1 }), await makeVote()];
    const [yes, no] = vote.options.map((o) => o.id);
    await cast(vote.id, "ada", yes);
    await cast(vote.id, "bob", yes);
    await cast(vote.id, "cid", no);
    await cast(other.id, "ada", other.options[1].id);
    await db.update(schema.ballots).set({ voided: true }).where(eq(schema.ballots.id, (await getUserBallot(vote.id, "bob"))!.id));
    await syncElection(vote.id);
    expect(await choicesOf(vote.id)).toEqual([["ada", [yes]], ["bob", [yes]], ["cid", [no]]]); // still open: people can change their vote

    await db.update(schema.ballots).set({ voided: false }).where(eq(schema.ballots.electionId, vote.id));
    await syncElection(vote.id, vote.closesAt);
    const counted = (await getElection(vote.id))!;
    expect(counted).toMatchObject({ status: "veto_window", vetoEndsAt: new Date(vote.closesAt.getTime() + HOUR) });
    expect(counted.result).toMatchObject({ total: 3, counts: { yes: 2, no: 1, abstain: 0 }, outcome: "passed" });
    expect(await choicesOf(vote.id)).toEqual([["ada", []], ["bob", []], ["cid", []]]);
    expect(await choicesOf(other.id)).toEqual([["ada", [other.options[1].id]]]);
  });

  test("a ballot that arrives between the count and the erasing is refused, not lost", async () => {
    const vote = await makeVote();
    const [yes, no] = vote.options.map((o) => o.id);
    await cast(vote.id, "ada", yes);
    const late: boolean[] = [];
    beforeSaving = async () => {
      late.push(await cast(vote.id, "ada", no), await cast(vote.id, "bob", no));
    };
    await syncElection(vote.id, vote.closesAt); // the database's clock is still before the closing time here
    expect(late).toEqual([false, false]);
    expect((await getElection(vote.id))!.result).toMatchObject({ total: 1, counts: { yes: 1, no: 0, abstain: 0 } });
    expect(await choicesOf(vote.id)).toEqual([["ada", []]]);
  });

  test("a slower second job can't replace the result with a count of erased ballots", async () => {
    const vote = await makeVote();
    await cast(vote.id, "ada", vote.options[0].id);
    await setVote(vote.id, { status: "closed" });
    await db.update(schema.ballots).set({ choice: [] }).where(eq(schema.ballots.electionId, vote.id)); // what the slower job reads
    const result = { kind: "law", total: 1, counts: { yes: 1, no: 0, abstain: 0 }, outcome: "passed" } as const;
    beforeSaving = async () => {
      await setVote(vote.id, { status: "final", result });
    };
    await syncElection(vote.id, vote.closesAt);
    expect(await getElection(vote.id)).toMatchObject({ status: "final", result });
    for (const [, election] of announce.mock.calls) expect(election).toMatchObject({ result }); // Discord gets the true result too
  });

  test("two jobs at once count it once, and later visits leave the result alone", async () => {
    const vote = await makeVote();
    await cast(vote.id, "ada", vote.options[0].id);
    await Promise.all([syncElection(vote.id, vote.closesAt), syncElection(vote.id, vote.closesAt)]);
    await syncElection(vote.id, fromNow(5));
    expect((await getElection(vote.id))!.result).toMatchObject({ total: 1, counts: { yes: 1, no: 0, abstain: 0 } });
    expect(posted()).toEqual(["result"]);
  });

  test("if erasing fails the vote is not counted either, and the next try does both", async () => {
    const vote = await makeVote();
    const yes = vote.options[0].id;
    await cast(vote.id, "ada", yes);
    await refuseBallotChanges();
    await expect(syncElection(vote.id, vote.closesAt)).rejects.toThrow();
    const interrupted = (await getElection(vote.id))!;
    expect(interrupted).toMatchObject({ status: "closed", result: null });
    expect(await choicesOf(vote.id)).toEqual([["ada", [yes]]]);
    expect(needsSync(interrupted)).toBe(true); // so the next page visit tries again

    await allowBallotChanges();
    await syncElection(vote.id, vote.closesAt);
    expect(needsSync((await getElection(vote.id))!)).toBe(false);
    expect(await getElection(vote.id)).toMatchObject({ status: "final", result: { total: 1 } });
    expect(await choicesOf(vote.id)).toEqual([["ada", []]]);
  });

  test("a vote that was counted before this existed keeps its ballots", async () => {
    const vote = await makeVote();
    const yes = vote.options[0].id;
    await cast(vote.id, "ada", yes);
    await setVote(vote.id, { status: "final", closesAt: fromNow(-1) });
    await syncElection(vote.id);
    expect(await choicesOf(vote.id)).toEqual([["ada", [yes]]]);
  });
});

describe("cancelling a vote", () => {
  test("erases what each person picked and keeps the list of voters", async () => {
    const [vote, other] = [await makeVote(), await makeVote()];
    const [yes, no] = vote.options.map((o) => o.id);
    await cast(vote.id, "ada", yes);
    await cast(vote.id, "bob", no);
    await cast(other.id, "ada", other.options[0].id);
    expect(await cancelElection(vote.id)).toBe(true);
    expect(await getElection(vote.id)).toMatchObject({ status: "cancelled", result: null });
    expect(await choicesOf(vote.id)).toEqual([["ada", []], ["bob", []]]);
    expect(await choicesOf(other.id)).toEqual([["ada", [other.options[0].id]]]);
    expect(await cast(vote.id, "cid", yes)).toBe(false);
  });

  test("changes nothing if the vote is already counted, being counted or cancelled earlier", async () => {
    for (const status of ["closed", "veto_window", "final", "cancelled"] as const) {
      const vote = await makeVote();
      const yes = vote.options[0].id;
      await cast(vote.id, "ada", yes);
      await setVote(vote.id, { status });
      expect(await cancelElection(vote.id)).toBe(false);
      expect((await getElection(vote.id))!.status).toBe(status);
      expect(await choicesOf(vote.id)).toEqual([["ada", [yes]]]);
    }
  });

  test("if erasing fails the vote stays open", async () => {
    const vote = await makeVote();
    const yes = vote.options[0].id;
    await cast(vote.id, "ada", yes);
    await refuseBallotChanges();
    await expect(cancelElection(vote.id)).rejects.toThrow();
    await allowBallotChanges();
    expect((await getElection(vote.id))!.status).toBe("open");
    expect(await choicesOf(vote.id)).toEqual([["ada", [yes]]]);
  });
});

describe("Discord posts", () => {
  const DAYS = 24;
  const reload = async (id: number) => (await getElection(id))!;
  const told = { announcedOpenAt: fromNow(-3 * DAYS), opensAt: fromNow(-3 * DAYS) };

  test("a law's whole life: opened, reminder, result, final, gazette, each once", async () => {
    const vote = await makeVote({ status: "scheduled", closesAt: fromNow(3 * DAYS), vetoHours: 5 });
    await cast(vote.id, "ada", vote.options[0].id);
    const at = (d: Date) => syncElection(vote.id, d);
    const [dayBefore, end, vetoEnd] = [-24, 0, 5].map((h) => new Date(vote.closesAt.getTime() + h * HOUR));
    for (const when of [new Date(), new Date(dayBefore.getTime() - 1000)]) await at(when);
    expect(posted()).toEqual(["opened"]);
    await setVote(vote.id, { status: "open" });
    for (const when of [dayBefore, dayBefore, end, end, vetoEnd, vetoEnd]) await at(when);
    expect(posted()).toEqual(["opened", "reminder", "result", "final", "gazette"]);
    expect(await reload(vote.id)).toMatchObject({ status: "final", eligibleCount: 10 });
  });

  test("no reminder for a vote announced less than two days before it closes", async () => {
    const vote = await makeVote({ closesAt: fromNow(20), opensAt: fromNow(-3 * DAYS) }); // opened late, so announced only now
    await syncElection(vote.id);
    await syncElection(vote.id, fromNow(10));
    expect(posted()).toEqual(["opened"]);
  });

  test("cancelling is posted only if people were told about the vote", async () => {
    const [known, unknown] = [await makeVote(told), await makeVote({ status: "scheduled", opensAt: fromNow(0.5) })];
    await cancelElection(known.id);
    await cancelElection(unknown.id);
    await syncElection(known.id);
    expect(posted()).toEqual(["cancelled"]);
  });

  test("a failed post is reported, tried again and never sent twice; later posts wait their turn", async () => {
    const vote = await makeVote({ ...told, vetoHours: 1 });
    await cast(vote.id, "ada", vote.options[0].id);
    announce.mockImplementationOnce(async () => Promise.reject(new Error("Discord is down")));
    expect(await syncElection(vote.id, vote.closesAt)).toBe(false);
    expect(await reload(vote.id)).toMatchObject({ status: "veto_window", announcedResultAt: null }); // counted all the same
    announce.mockImplementationOnce(async () => Promise.reject(new Error("Discord is down")));
    expect(await vetoElection(vote.id)).toBe(true);
    expect(posted()).toEqual(["result", "result"]);

    announce.mockClear();
    expect(await Promise.all([sendDuePosts(vote.id), sendDuePosts(vote.id)])).toEqual([true, true]);
    await sendDuePosts(vote.id);
    expect(posted().toSorted()).toEqual(["result", "vetoed"]);
  });

  test("the gazette gets passed public laws only, and not twice when the vote is already posted there", async () => {
    const law = { ...told, type: "law" as const, vetoHours: 1 };
    const cases = [
      [law, "yes", true],
      [{ ...law, vetoHours: 0 }, "yes", false], // a confidence vote or referendum
      [law, "no", false],
      [{ ...law, resultsVisibility: "admin_only" as const }, "yes", false],
      [{ ...law, announceChannelId: "1563296282712481963" }, "yes", false],
      [{ ...told, type: "single" as const }, "yes", false],
    ] as const;
    for (const [extra, choice, expected] of cases) {
      const vote = await makeVote(extra);
      await cast(vote.id, "ada", vote.options.find((o) => o.label === choice)!.id);
      announce.mockClear();
      await syncElection(vote.id, vote.closesAt);
      expect(posted()).toEqual(["result"]); // no law before the veto window has ended
      await syncElection(vote.id, fromNow(2));
      expect(posted().includes("gazette")).toBe(expected);
      expect((await listPassedLaws()).some((law) => law.id === vote.id)).toBe(expected || "announceChannelId" in extra);
    }
  });

  test("nothing is posted about old votes, whatever was never announced", async () => {
    const old = { opensAt: fromNow(-20 * DAYS), closesAt: fromNow(-9 * DAYS) };
    const result = { kind: "law", total: 1, counts: { yes: 1, no: 0, abstain: 0 }, outcome: "passed" } as const;
    for (const extra of [
      { ...old, status: "final", result },
      { ...old, status: "final", result, vetoEndsAt: fromNow(-8 * DAYS) },
      { ...old, status: "vetoed", result, vetoEndsAt: fromNow(-8 * DAYS) },
      { ...old, status: "cancelled", announcedOpenAt: old.opensAt },
      { ...old, status: "veto_window", result, vetoEndsAt: fromNow(-8 * DAYS) },
      { ...old, status: "open" },
    ] as const) {
      const vote = await makeVote(extra);
      expect(await syncElection(vote.id)).toBe(true);
    }
    expect(posted()).toEqual([]);
  });

  test("closing doesn't depend on Discord knowing the number of members", async () => {
    eligible = null;
    const vote = await makeVote(told);
    await syncElection(vote.id, vote.closesAt);
    eligible = 10;
    expect(await reload(vote.id)).toMatchObject({ status: "final", eligibleCount: null });
  });
});

test("a vote saved with one of the old live settings is hidden until it closes", async () => {
  for (const old of ["live_public", "live_admin_only"]) {
    expect((await makeVote({ resultsVisibility: old as "after_close" })).resultsVisibility).toBe("after_close");
  }
  expect((await makeVote({ resultsVisibility: "admin_only" })).resultsVisibility).toBe("admin_only");
});

test("outsiders can't tell whether a law with restricted results passed, was vetoed or failed", async () => {
  /** What an outsider reads on the site and in Discord during and after the time for a veto. */
  const seen = async (resultsVisibility: "admin_only" | "eligible_only" | "after_close", choice: string, veto = false) => {
    const told = { announcedOpenAt: fromNow(-72), opensAt: fromNow(-72) };
    const vote = await makeVote({ ...told, vetoHours: 1, resultsVisibility });
    await cast(vote.id, "ada", vote.options.find((o) => o.label === choice)!.id);
    announce.mockClear();
    await syncElection(vote.id, vote.closesAt);
    const during = shownStatus((await getElection(vote.id))!, false);
    if (veto) expect(await vetoElection(vote.id)).toBe(true);
    await syncElection(vote.id, fromNow(2.5));
    const after = (await getElection(vote.id))!;
    expect(shownStatus(after, true, fromNow(2.5))).toBe(veto ? "vetoed" : "final"); // who may see the result sees this too
    return [during, shownStatus(after, false, fromNow(2.5)), ...posted()];
  };
  for (const vis of ["admin_only", "eligible_only"] as const) {
    for (const [choice, veto] of [["yes"], ["yes", true], ["no"]] as [string, boolean?][]) {
      expect(await seen(vis, choice, veto)).toEqual(["closed", "closed", "result"]);
    }
  }
  expect((await seen("after_close", "yes", true)).slice(2)).toEqual(["result", "vetoed"]);
});

test("the neutral status only replaces the ones that come after the count", async () => {
  for (const status of ["scheduled", "open", "cancelled"] as const) {
    const vote = await makeVote({ status, resultsVisibility: "admin_only", ...(status === "scheduled" && { opensAt: fromNow(0.5) }) });
    expect(shownStatus(vote, false)).toBe(status);
  }
});

describe("veto window", () => {
  const passedLaw = (endsInHours: number) =>
    makeVote({
      status: "veto_window",
      result: { kind: "law", total: 1, counts: { yes: 1, no: 0, abstain: 0 }, outcome: "passed" },
      vetoHours: 1,
      closesAt: fromNow(endsInHours - 1),
      vetoEndsAt: fromNow(endsInHours),
      announcedResultAt: fromNow(endsInHours - 1),
    });

  test("a veto counts until the window ends", async () => {
    const vote = await passedLaw(0.5);
    expect(displayStatus(vote)).toBe("veto_window");
    expect(await vetoElection(vote.id)).toBe(true);
    expect((await getElection(vote.id))!.status).toBe("vetoed");
  });

  test("a late veto does nothing, even if the job that ends the window hasn't run", async () => {
    const vote = await passedLaw(-0.5);
    expect(await vetoElection(vote.id)).toBe(false);
    expect((await getElection(vote.id))!.status).toBe("veto_window");
    expect(announce).not.toHaveBeenCalled();
  });

  test("an expired window shows as final, which makes the pages finish the vote", async () => {
    const vote = await passedLaw(-0.5);
    expect(displayStatus(vote)).toBe("final");
    await syncElection(vote.id);
    expect((await getElection(vote.id))!.status).toBe("final");
    expect(posted()).toEqual(["final", "gazette"]);
  });

  test("at the exact deadline the vote is final and can't be vetoed", async () => {
    const vote = await passedLaw(0.5);
    expect(await vetoElection(vote.id, vote.vetoEndsAt!)).toBe(false);
    await syncElection(vote.id, vote.vetoEndsAt!);
    expect((await getElection(vote.id))!.status).toBe("final");
  });
});
