import "server-only";
import { canVoteIn, listMembers } from "./discord";

/** How many members could vote, or null if Discord doesn't answer in time: closing a vote never waits long for this. */
export async function countEligibleVoters(eligibleRoleIds: string[]): Promise<number | null> {
  try {
    const members = await listMembers(AbortSignal.timeout(5000));
    return members.filter((m) => canVoteIn(m, eligibleRoleIds)).length;
  } catch (error) {
    console.warn("[turnout] member list unavailable", error);
    return null;
  }
}
