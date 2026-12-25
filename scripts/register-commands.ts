// Tells Discord about the commands /votes and /law and which address answers them.
// Shows what it would change; add --apply to do it. Deploy the site first: Discord checks the address right away.
//   bun scripts/register-commands.ts https://example.com [--apply]
import { COMMANDS } from "../lib/discord-commands";

const site = process.argv[2]?.replace(/\/+$/, "");
const apply = process.argv.includes("--apply");
if (!site?.startsWith("https://")) throw new Error("Give the site's address, starting with https://");

async function discord<T>(path: string, method = "GET", body?: object): Promise<T> {
  const res = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

type Command = { name: string; description: string };
const list = (commands: Command[]) => commands.map((c) => `/${c.name} (${c.description})`).join(", ") || "none";

const app = await discord<{ id: string; name: string; interactions_endpoint_url: string | null }>("/applications/@me");
const commandsPath = `/applications/${app.id}/guilds/${process.env.DISCORD_GUILD_ID}/commands`;
const endpoint = `${site}/api/discord/`; // with the last slash: Discord doesn't follow redirects

console.log(`Bot: ${app.name}`);
console.log(`Address:  ${app.interactions_endpoint_url ?? "none"} -> ${endpoint}`);
console.log(`Commands: ${list(await discord<Command[]>(commandsPath))} -> ${list(COMMANDS)}`);
if (apply) {
  // The address first: if Discord refuses it, nobody sees commands that don't answer.
  await discord("/applications/@me", "PATCH", { interactions_endpoint_url: endpoint });
  await discord(commandsPath, "PUT", COMMANDS);
  console.log("Done.");
} else {
  console.log("Nothing changed. Add --apply to do this.");
}
