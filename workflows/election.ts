import { getStepMetadata, RetryableError, sleep } from "workflow";
import { getElection, reminderAt, sendDuePosts, syncElection } from "@/lib/elections";

/**
 * One durable run per published vote: wakes at opening, a day before closing, at closing and at the end of the veto window.
 * Every step only calls syncElection, which checks the database itself, so a cancelled vote or a
 * page load that got there first just makes a step a no-op.
 */
export async function electionLifecycle(electionId: number) {
  "use workflow";

  const times = await loadTimes(electionId);
  if (!times) return;

  // Failed posts are tried again on the side, so that Discord being down never delays closing a vote.
  const retries: Promise<void>[] = [];
  const syncAndPost = async () => {
    const state = await sync(electionId);
    if (!state.posted) retries.push(postToDiscord(electionId).catch(() => {}));
    return state;
  };

  await sleep(times.opensAt);
  await syncAndPost();

  if (times.remindAt > times.opensAt) {
    await sleep(times.remindAt);
    await syncAndPost();
  }

  await sleep(times.closesAt);
  const { vetoEndsAt } = await syncAndPost();

  if (vetoEndsAt) {
    await sleep(vetoEndsAt);
    await syncAndPost();
  }
  await Promise.all(retries);
}

/** For posts that failed outside the run above, after an admin cancelled a vote or the Emperor vetoed a law. */
export async function retryPosts(electionId: number) {
  "use workflow";
  await postToDiscord(electionId);
}

/** Tries for about three and a half hours, waiting longer each time. */
async function postToDiscord(electionId: number) {
  "use step";
  if (await sendDuePosts(electionId)) return;
  const { attempt } = getStepMetadata();
  throw new RetryableError(`Discord posts for election ${electionId} failed`, { retryAfter: attempt ** 2 * 60_000 });
}
postToDiscord.maxRetries = 8;

async function loadTimes(electionId: number) {
  "use step";
  const e = await getElection(electionId);
  return e && { opensAt: e.opensAt, remindAt: reminderAt(e), closesAt: e.closesAt };
}

async function sync(electionId: number) {
  "use step";
  const posted = await syncElection(electionId);
  const e = await getElection(electionId);
  return { posted, vetoEndsAt: e?.status === "veto_window" ? e.vetoEndsAt : null };
}
