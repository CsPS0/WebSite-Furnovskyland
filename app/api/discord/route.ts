import { getPublicKey } from "@/lib/discord";
import { isFromDiscord, lawReply, reply, replyLang, votesReply } from "@/lib/discord-commands";
import { displayStatus, listPublicElections } from "@/lib/elections";
import { dictionaryFor } from "@/lib/dictionaries";
import { listPassedLaws } from "@/lib/laws";

type Interaction = { type: number; locale?: string; data?: { name: string; options?: { name: string; value: unknown }[] } };

/** Discord calls this when someone uses /votes or /law. The commands only read what the website shows to everyone. */
export async function POST(request: Request) {
  const body = await request.text();
  const publicKey = await getPublicKey();
  if (!publicKey || !isFromDiscord(publicKey, request.headers, body)) return new Response("Bad signature", { status: 401 });

  const interaction = JSON.parse(body) as Interaction;
  if (interaction.type === 1) return Response.json({ type: 1 }); // Discord checking that this address works

  const lang = replyLang(interaction.locale);
  const { name, options = [] } = interaction.data ?? { name: "" };
  try {
    if (name === "votes") {
      const now = new Date();
      const all = await listPublicElections();
      const open = all.filter((e) => displayStatus(e, now) === "open").sort((a, b) => a.closesAt.getTime() - b.closesAt.getTime());
      const upcoming = all.filter((e) => displayStatus(e, now) === "scheduled").sort((a, b) => a.opensAt.getTime() - b.opensAt.getTime());
      return Response.json(votesReply(open, upcoming, lang));
    }
    if (name === "law") {
      const query = options.find((o) => o.name === "query")?.value;
      return Response.json(lawReply(await listPassedLaws(), typeof query === "string" ? query : "", lang));
    }
  } catch (error) {
    console.error(`[discord] /${name} failed`, error);
  }
  return Response.json(reply({ content: dictionaryFor(lang).bot.failed }));
}
