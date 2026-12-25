import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ballots, elections, options, resultsVisibilities, type Ballot, type Election, type ElectionStatus, type Option } from "@/db/schema";
import { tally, type LawResult } from "./tally";
import { announce } from "./announce";
import type { PostKind } from "./discord-post";
import { GAZETTE_CHANNEL_ID, resultsArePublic } from "./governance-config";
import { countEligibleVoters } from "./turnout";

export type ElectionWithOptions = Election & { options: Option[] };

export async function getElection(id: number): Promise<ElectionWithOptions | null> {
  const db = await getDb();
  const row = await db.query.elections.findFirst({ where: eq(elections.id, id) });
  if (!row) return null;
  const opts = await db.select().from(options).where(eq(options.electionId, id)).orderBy(asc(options.position));
  // Votes saved when live counts existed can still say so. Nobody sees a count before closing now, and the result is public after it.
  const resultsVisibility = resultsVisibilities.includes(row.resultsVisibility) ? row.resultsVisibility : "after_close";
  return { ...row, resultsVisibility, options: opts };
}

/** Published votes for the public list, newest first. */
export async function listPublicElections() {
  const db = await getDb();
  return db.select().from(elections).where(ne(elections.status, "draft")).orderBy(desc(elections.opensAt));
}

export async function listAllElections() {
  const db = await getDb();
  return db.select().from(elections).orderBy(desc(elections.createdAt));
}

export async function getUserBallot(electionId: number, userId: string) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(ballots)
    .where(and(eq(ballots.electionId, electionId), eq(ballots.userId, userId)));
  return row ?? null;
}

/**
 * Stores a ballot, or replaces the voter's earlier one, and returns false if the vote is no longer open.
 * The check is part of the write, because the vote can close while Discord is being asked about the voter.
 */
export async function saveBallot(
  ballot: Pick<Ballot, "electionId" | "userId" | "choice" | "deviceId" | "ipHash" | "memberJoinedAt">,
) {
  const db = await getDb();
  // Raw SQL: the query builder can't insert from a SELECT without naming the id, and Neon's HTTP driver has no transactions.
  // "for share" makes closing and cancelling wait for a ballot being written. A changed vote keeps any admin decision (voided)
  // and the original vote time.
  const { rows } = await db.execute(sql`
    insert into ${ballots} (election_id, user_id, choice, device_id, ip_hash, member_joined_at)
    select
      ${elections.id},
      ${ballot.userId}::text,
      ${sql.param(ballot.choice, ballots.choice)}::integer[],
      ${ballot.deviceId}::text,
      ${ballot.ipHash}::text,
      ${sql.param(ballot.memberJoinedAt, ballots.memberJoinedAt)}::timestamptz
    from ${elections}
    where ${elections.id} = ${ballot.electionId}
      and ${inArray(elections.status, ["scheduled", "open"])}
      and ${elections.opensAt} <= now()
      and ${elections.closesAt} > now()
    for share
    on conflict (election_id, user_id) do update set
      choice = excluded.choice,
      earlier_device_ids = array_append(array_remove(${ballots.earlierDeviceIds}, ${ballots.deviceId}), ${ballots.deviceId}),
      earlier_ip_hashes = array_append(array_remove(${ballots.earlierIpHashes}, ${ballots.ipHash}), ${ballots.ipHash}),
      device_id = excluded.device_id,
      ip_hash = excluded.ip_hash,
      member_joined_at = excluded.member_joined_at,
      updated_at = now()
    returning id`);
  return rows.length > 0;
}

/**
 * Moves a vote along if its times have passed, and posts what Discord hasn't heard yet. Safe to call any number of times,
 * from anywhere. Returns false if a post failed and should be tried again.
 */
export async function syncElection(id: number, now = new Date()) {
  await transition(id, ["scheduled"], { status: "open" }, lte(elections.opensAt, now));
  await closeIfDue(id, now);
  await transition(id, ["veto_window"], { status: "final" }, lte(elections.vetoEndsAt, now));
  return sendDuePosts(id, now);
}

/**
 * Each transition is one conditional UPDATE, so when the scheduled job and a page load race,
 * only one of them wins and posts to Discord.
 */
async function transition(id: number, from: ElectionStatus[], set: Partial<Election>, extra = and()) {
  const db = await getDb();
  const [row] = await db
    .update(elections)
    .set(set)
    .where(and(eq(elections.id, id), inArray(elections.status, from), extra))
    .returning();
  return row ?? null;
}

/**
 * Like transition, for the end of the voting: it also erases what each person picked. It is one statement, so a failure
 * can't leave a vote ended but not erased, or erased but not ended.
 */
async function endAndErase(id: number, from: ElectionStatus[], set: Partial<Election>) {
  const db = await getDb();
  const ended = db.$with("ended").as(
    db
      .update(elections)
      .set(set)
      .where(and(eq(elections.id, id), inArray(elections.status, from)))
      .returning(),
  );
  const erased = db.$with("erased").as(
    db
      .update(ballots)
      .set({ choice: [] })
      .where(inArray(ballots.electionId, db.select({ id: ended.id }).from(ended)))
      .returning({ id: ballots.id }),
  );
  const [row] = await db.with(ended, erased).select().from(ended);
  return row ?? null;
}

async function closeIfDue(id: number, now: Date) {
  // Closed first, counted second: saveBallot refuses a closed vote, so no ballot can slip in between the count and the erasing.
  await transition(id, ["scheduled", "open"], { status: "closed" }, lte(elections.closesAt, now));
  const db = await getDb();
  const election = await getElection(id);
  if (election?.status !== "closed") return;

  const [valid, eligibleCount] = await Promise.all([
    db
      .select({ choice: ballots.choice })
      .from(ballots)
      .where(and(eq(ballots.electionId, id), eq(ballots.voided, false))),
    countEligibleVoters(election.eligibleRoleIds),
  ]);
  const result = tally({ ...election, ballots: valid.map((b) => b.choice) });

  const vetoable = election.type === "law" && result.kind === "law" && result.outcome === "passed" && election.vetoHours > 0;
  const vetoEndsAt = vetoable ? new Date(election.closesAt.getTime() + election.vetoHours * 3600_000) : null;
  // Only from "closed": if another job was faster, the ballots read above may already be erased, and that count must not be saved.
  await endAndErase(id, ["closed"], { status: vetoable ? "veto_window" : "final", result, vetoEndsAt, eligibleCount });
}

/** Only until the veto window ends, even if the job that ends it is late. */
export async function vetoElection(id: number, now = new Date()) {
  const row = await transition(id, ["veto_window"], { status: "vetoed" }, gt(elections.vetoEndsAt, now));
  if (row) await sendDuePosts(id, now);
  return !!row;
}

export async function cancelElection(id: number) {
  const row = await endAndErase(id, ["scheduled", "open"], { status: "cancelled" });
  if (!row) return false;
  // A ballot that was being written at that very moment is only visible now; after this, saveBallot refuses new ones.
  const db = await getDb();
  await db.update(ballots).set({ choice: [] }).where(eq(ballots.electionId, id));
  await sendDuePosts(id);
  return true;
}

const DAY = 24 * 3600_000;

/** When voters are reminded: a day before the vote closes. */
export const reminderAt = (e: Election) => new Date(e.closesAt.getTime() - DAY);

type AnnouncedField = Extract<keyof Election, `announced${string}At`>;

/** What Discord should have heard by now but hasn't, in the order to post it. */
export function duePosts(e: Election, now = new Date()): { kind: PostKind; field: AnnouncedField }[] {
  const due: { kind: PostKind; field: AnnouncedField }[] = [];
  const add = (kind: PostKind, field: AnnouncedField, when: boolean) => when && !e[field] && due.push({ kind, field });
  // Old news isn't posted: nobody should read about last month's vote because the bot was offline back then.
  const recent = (d: Date) => now.getTime() - d.getTime() < 7 * DAY;
  const running = e.closesAt > now;
  const told = e.announcedOpenAt;

  add("opened", "announcedOpenAt", e.status === "open" && running);
  // Not for a short vote: its first post is the reminder.
  const longEnough = !!told && e.closesAt.getTime() - told.getTime() >= 2 * DAY;
  add("reminder", "announcedReminderAt", e.status === "open" && running && longEnough && reminderAt(e) <= now);
  add("cancelled", "announcedCancelledAt", e.status === "cancelled" && running && !!told);

  const counted = !!e.result && ["veto_window", "final", "vetoed"].includes(e.status);
  add("result", "announcedResultAt", counted && recent(e.closesAt));
  // Without a veto window the result post was already the last word. Only a law that passed has one, so for a restricted
  // vote this post would give the result away.
  const decided = counted && e.status !== "veto_window" && !!e.vetoEndsAt && recent(e.vetoEndsAt) && resultsArePublic(e.resultsVisibility);
  add(e.status === "vetoed" ? "vetoed" : "final", "announcedFinalAt", decided);
  add("gazette", "announcedGazetteAt", isPassedLaw(e) && e.announceChannelId !== GAZETTE_CHANNEL_ID && recent(e.vetoEndsAt));
  return due;
}

/**
 * A law that is in force and whose result everyone may see. Only laws have a veto window: confidence votes and referendums
 * are also held as yes/no votes, including the ones from the archive, and must not be published as laws.
 */
export const isPassedLaw = (e: Election): e is Election & { result: LawResult; vetoEndsAt: Date } =>
  e.type === "law" &&
  e.status === "final" &&
  !!e.vetoEndsAt &&
  e.result?.kind === "law" &&
  e.result.outcome === "passed" &&
  resultsArePublic(e.resultsVisibility);

/** Posts everything that is due and returns false if something still has to be tried again. */
export async function sendDuePosts(id: number, now = new Date()) {
  const election = await getElection(id);
  if (!election) return true;
  for (const { kind, field } of duePosts(election, now)) {
    if (!(await announceOnce(id, field, () => announce(kind, election)))) return false;
  }
  return true;
}

/** Claims the announcement slot first, so a retry never posts the same message twice. Returns false if the post failed. */
async function announceOnce(id: number, field: AnnouncedField, send: () => Promise<void>) {
  const db = await getDb();
  const [claimed] = await db
    .update(elections)
    .set({ [field]: new Date() })
    .where(and(eq(elections.id, id), isNull(elections[field])))
    .returning({ id: elections.id });
  if (!claimed) return true;
  try {
    await send();
    return true;
  } catch (error) {
    // A failed post shouldn't block the vote; free the slot so that the next try can take it.
    await db.update(elections).set({ [field]: null }).where(eq(elections.id, id));
    console.error(`Discord announcement for election ${id} failed`, error);
    return false;
  }
}

/** What a viewer should see right now, even if the background job is a little late. */
export function displayStatus(e: Election, now = new Date()): ElectionStatus {
  if ((e.status === "scheduled" || e.status === "open") && e.closesAt <= now) return "closed";
  if (e.status === "scheduled" && e.opensAt <= now) return "open";
  if (e.status === "veto_window" && e.vetoEndsAt && e.vetoEndsAt <= now) return "final";
  return e.status;
}

/** The status as shown to someone: "veto window" and "vetoed" tell that a law passed, so who may not see the result reads "closed". */
export function shownStatus(e: Election, canSeeResult: boolean, now = new Date()): ElectionStatus {
  const status = displayStatus(e, now);
  return !canSeeResult && ["veto_window", "final", "vetoed"].includes(status) ? "closed" : status;
}

/** Whether syncElection has something to do. A vote that is still "closed" was interrupted before its result was saved. */
export function needsSync(e: Election, now = new Date()) {
  return e.status === "closed" || displayStatus(e, now) !== e.status;
}
