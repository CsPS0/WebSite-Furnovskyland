"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { start } from "workflow/api";
import { getDb } from "@/db";
import { ballots, elections, electionTypes, options, resultsVisibilities, type ElectionType, type ResultsVisibility } from "@/db/schema";
import { requireAdmin, requireEmperor } from "@/lib/admin";
import { isVoteChannelId } from "@/lib/governance-config";
import { cancelElection, duePosts, getElection, vetoElection } from "@/lib/elections";
import { dictionaryFor, hasLocale } from "@/lib/i18n";
import { electionLifecycle, retryPosts } from "@/workflows/election";

export type SaveState = { error?: string } | null;

const LAW_OPTIONS = ["yes", "no", "abstain"];
// Every viewer draws one hemicycle seat per seat, and a huge veto window overflows the date math.
const MAX_SEATS = 50;
const MAX_VETO_HOURS = 30 * 24;

/** A whole number in [0, max]; anything else becomes 0. */
const boundedInt = (value: FormDataEntryValue | null, max: number) => {
  const n = Number(value ?? 0);
  return Number.isInteger(n) ? Math.min(max, Math.max(0, n)) : 0;
};

export async function saveElection(_prev: SaveState, form: FormData): Promise<SaveState> {
  const admin = await requireAdmin();
  const lang = String(form.get("lang"));
  const t = dictionaryFor(lang).admin.errors;
  const id = form.get("id") ? Number(form.get("id")) : null;
  const publish = form.get("intent") === "publish";

  const type = String(form.get("type")) as ElectionType;
  if (!electionTypes.includes(type)) return { error: t.title };
  const title = String(form.get("title") ?? "").trim();
  const labels =
    type === "law"
      ? LAW_OPTIONS
      : String(form.get("options") ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
  const opensAt = new Date(String(form.get("opensAt")));
  const closesAt = new Date(String(form.get("closesAt")));
  const maxPicks = type === "multi" ? Number(form.get("maxPicks")) : 1;
  const seats = type !== "law" ? boundedInt(form.get("seats"), MAX_SEATS) : 0;
  const quorum = form.get("quorum") ? Number(form.get("quorum")) : null;
  const vetoHours = type === "law" ? boundedInt(form.get("vetoHours"), MAX_VETO_HOURS) : 0;

  if (!title) return { error: t.title };
  if (labels.length < 2) return { error: t.options };
  if (new Set(labels).size !== labels.length) return { error: t.duplicateOptions };
  if (isNaN(opensAt.getTime()) || isNaN(closesAt.getTime()) || closesAt <= opensAt) return { error: t.dates };
  if (publish && closesAt <= new Date()) return { error: t.dates };
  if (!Number.isInteger(maxPicks) || maxPicks < 1 || maxPicks > labels.length) return { error: t.maxPicks };
  if (quorum !== null && (!Number.isInteger(quorum) || quorum < 1)) return { error: t.quorum };

  const rawVisibility = String(form.get("resultsVisibility") ?? "after_close") as ResultsVisibility;
  const resultsVisibility: ResultsVisibility = resultsVisibilities.includes(rawVisibility) ? rawVisibility : "after_close";
  const rawChannelId = String(form.get("announceChannelId") ?? "").trim();
  const announceChannelId = isVoteChannelId(rawChannelId) ? rawChannelId : null;

  const values = {
    title,
    description: String(form.get("description") ?? "").trim(),
    type,
    maxPicks,
    seats,
    eligibleRoleIds: form.getAll("roles").map(String),
    announceChannelId,
    resultsVisibility,
    majority: form.get("majority") === "two_thirds" ? ("two_thirds" as const) : ("simple" as const),
    quorum,
    vetoHours,
    opensAt,
    closesAt,
    status: publish ? ("scheduled" as const) : ("draft" as const),
  };

  const db = await getDb();
  let electionId = id;
  if (id) {
    // Only drafts can change; the WHERE makes that atomic.
    const [row] = await db
      .update(elections)
      .set(values)
      .where(and(eq(elections.id, id), eq(elections.status, "draft")))
      .returning({ id: elections.id });
    if (!row) return { error: t.locked };
    await db.delete(options).where(eq(options.electionId, id));
  } else {
    const [row] = await db.insert(elections).values({ ...values, createdBy: admin.id }).returning({ id: elections.id });
    electionId = row.id;
  }
  await db.insert(options).values(labels.map((label, position) => ({ electionId: electionId!, label, position })));

  if (publish) await start(electionLifecycle, [electionId!]);
  redirect(`/${hasLocale(lang) ? lang : "en"}/admin/${electionId}/`);
}

export async function deleteDraft(form: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(elections).where(and(eq(elections.id, Number(form.get("id"))), eq(elections.status, "draft")));
  redirect(`/${hasLocale(String(form.get("lang"))) ? String(form.get("lang")) : "en"}/admin/`);
}

export async function deleteVote(form: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(elections).where(eq(elections.id, Number(form.get("id"))));
  const lang = String(form.get("lang"));
  redirect(`/${hasLocale(lang) ? lang : "en"}/admin/`);
}

/** Cancelling and vetoing post right away; if Discord didn't take it, a background job keeps trying. */
async function retryFailedPosts(id: number) {
  const election = await getElection(id);
  if (election && duePosts(election).length > 0) await start(retryPosts, [id]);
}

export async function cancelVote(form: FormData) {
  await requireAdmin();
  const id = Number(form.get("id"));
  if (await cancelElection(id)) await retryFailedPosts(id);
  refresh();
}

/** Voiding is only possible until the vote closes; after that the published result stands. */
export async function setBallotVoided(form: FormData) {
  const admin = await requireAdmin();
  const electionId = Number(form.get("electionId"));
  const election = await getElection(electionId);
  if (!election || !["scheduled", "open"].includes(election.status) || election.closesAt <= new Date()) return;

  const voided = form.get("voided") === "1";
  const db = await getDb();
  await db
    .update(ballots)
    // Restoring keeps who voided the ballot and why, so that it leaves a trace.
    .set(voided ? { voided, voidedBy: admin.id, voidReason: String(form.get("reason") ?? "").trim() || null } : { voided })
    .where(and(eq(ballots.id, Number(form.get("ballotId"))), eq(ballots.electionId, electionId)));
  refresh();
}

export async function veto(form: FormData) {
  await requireEmperor();
  const id = Number(form.get("id"));
  if (await vetoElection(id)) await retryFailedPosts(id);
  refresh();
}
