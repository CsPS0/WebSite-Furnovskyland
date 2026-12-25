import "server-only";
import { cacheLife } from "next/cache";
import { devFake, listMembers } from "./discord";
import { listedOffices, officesFrom, type Offices } from "./government";

/** Who holds office right now, from the Discord roles; at most a quarter of an hour old. */
export async function getOffices(): Promise<Offices> {
  "use cache";
  if (!devFake && process.env.DISCORD_BOT_TOKEN) {
    try {
      const offices = officesFrom(await listMembers(AbortSignal.timeout(5000)));
      cacheLife({ stale: 300, revalidate: 900, expire: 86_400 });
      return offices;
    } catch (error) {
      console.warn("[offices] Discord unavailable, showing the listed office holders", error);
    }
  }
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  return listedOffices;
}
