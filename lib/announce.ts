import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { options, type Election } from "@/db/schema";
import { buildPost, isSnowflake, type PostKind } from "./discord-post";
import { GAZETTE_CHANNEL_ID } from "./governance-config";

/** Posts to the vote's channel as the bot, or through the webhook if the bot may not write there. Throws if it should be tried again. */
export async function announce(kind: PostKind, election: Election) {
  const db = await getDb();
  const opts = await db.select().from(options).where(eq(options.electionId, election.id)).orderBy(asc(options.position));
  const labels = new Map(opts.map((o) => [o.id, o.label]));
  const body = buildPost(kind, election, (id) => labels.get(id) ?? "?");

  // Rows saved before the channel allowlist could hold any string; only a snowflake may go into the URL path.
  const channel = kind === "gazette" ? GAZETTE_CHANNEL_ID : election.announceChannelId;
  if (isSnowflake(channel) && process.env.DISCORD_BOT_TOKEN) {
    const res = await fetch(`https://discord.com/api/v10/channels/${channel}/messages`, {
      method: "POST",
      headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
      // If Discord got the message but its answer was lost, the same nonce keeps a quick retry from posting it twice.
      body: JSON.stringify({ ...body, nonce: `vote-${election.id}-${kind}`, enforce_nonce: true }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return;
    const notAllowed = [401, 403, 404].includes(res.status);
    // The gazette is an official record: it is posted there or not at all.
    if (!notAllowed || kind === "gazette") throw new Error(`Discord returned ${res.status} for channel ${channel}`);
    console.warn(`[announce] Bot post to channel ${channel} returned ${res.status}, falling back to webhook`);
  }

  const webhook = (election.type === "law" && process.env.DISCORD_LAW_WEBHOOK_URL) || process.env.DISCORD_WEBHOOK_URL;
  if (!webhook || kind === "gazette") {
    console.log("[announce] not set up, would post:", JSON.stringify(body));
    return;
  }
  const res = await fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Discord webhook returned ${res.status}`);
}
