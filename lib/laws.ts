import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { elections } from "@/db/schema";
import { isPassedLaw } from "./elections";
import type { LawResult } from "./tally";

export type PassedLaw = { id: number; title: string; inForceSince: Date; counts: LawResult["counts"] };

/** Every law passed by vote on this site, newest first. Laws with restricted results are left out: being listed would tell the result. */
export async function listPassedLaws(): Promise<PassedLaw[]> {
  const db = await getDb();
  const rows = await db.select().from(elections).where(and(eq(elections.type, "law"), eq(elections.status, "final")));
  return rows
    .filter(isPassedLaw)
    .map((e) => ({ id: e.id, title: e.title, inForceSince: e.vetoEndsAt, counts: e.result.counts }))
    .sort((a, b) => b.inForceSince.getTime() - a.inForceSince.getTime());
}
