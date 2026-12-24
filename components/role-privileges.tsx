import { Eye, Hash, ShieldCheck } from "lucide-react";
import { getDictionary } from "@/lib/i18n";

// Role and channel names are the ones on the Discord server; everything else is in messages/*.json (permissions).
const ROLES = [
  { key: "emperor", discordRole: "『👑』His Majesty, the Emperor of the Commonwealth『👑』", roleId: "836272651814830140", color: "#992d22" },
  {
    key: "admins",
    discordRole: "Votum Admin · Webmaster · Moderator",
    roleId: "1135221429164584960 · 1566045077980053524 · 1033089906001584129",
    color: "#e74c3c",
  },
  {
    key: "leaders",
    discordRole: "Prime Minister · Deputy Prime Minister · Speaker of the House · Bureau Officer",
    roleId: "836273968058859581 · 978721383678894091 · 1491734052355444849 · 1564419081405337630",
    color: "#e67e22",
  },
  {
    key: "members",
    discordRole: "Member of Parliament · Minister of the Government · Senator",
    roleId: "1490455424812454149 · 836274885226397726 · 1006845578270998538",
    color: "#d97706",
  },
  { key: "parties", discordRole: "『🚩』Party Leader『🚩』 · Campaigning...", roleId: "891932223169765387 · 999227153415671909", color: "#d7342a" },
  { key: "citizens", discordRole: "『🇭🇺』Citizen of Furnovskyland『🇭🇺』", roleId: "836275657892954122", color: "#2ecc71" },
  { key: "restricted", discordRole: "『🚫』Unverified『🚫』 · 『🛑』Quarantine『🛑』", roleId: "875780258962505739 · 879725345677410304", color: "#64748b" },
] as const;

const CITIZENS = "『🇭🇺』Citizen of Furnovskyland『🇭🇺』";
const PARLIAMENT = "『🕴』Member of Parliament『🕴』 & 『🕴』Speaker of the House『🕴』";

const VOTES = [
  { key: "parliamentary", channel: "#『🗳』elections (852198106627047474)", voters: CITIZENS, universal: true },
  { key: "referendum", channel: "#『✅』citizen-polls『❌』 (871702306352144405)", voters: CITIZENS, universal: true },
  { key: "bill", channel: "#the-parliament (1490456420444016871)", thenChannel: "#federal-gazette", voters: PARLIAMENT },
  { key: "cardinal", channel: "#the-parliament (1490456420444016871)", thenChannel: "#『📢』throne-hall『🎂』", voters: PARLIAMENT },
  { key: "mayor", channel: "#『🗳』elections (852198106627047474)", voters: CITIZENS },
] as const satisfies { key: string; channel: string; thenChannel?: string; voters: string; universal?: true }[];

export async function RolePrivilegesTable() {
  const t = (await getDictionary()).permissions;
  const c = t.columns;
  return (
    <div className="space-y-6">
      <div className="card overflow-hidden p-0 sm:p-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border bg-bg-alt/60 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="size-5 text-secondary" />
            <h3 className="text-lg font-bold text-heading">{t.rolesTitle}</h3>
          </div>
          <span className="text-xs font-semibold text-muted">{t.synced}</span>
        </div>
        <div className="table-wrapper" role="region" aria-label={t.rolesRegion} tabIndex={0}>
          <table className="data-table stack-table">
            <thead>
              <tr>
                <th>{c.group}</th>
                <th>{c.roles}</th>
                <th>{c.website}</th>
              </tr>
            </thead>
            <tbody>
              {ROLES.map((r) => (
                <tr key={r.key}>
                  <td className="align-top sm:whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
                      <span className="font-bold text-heading">{t.tiers[r.key].name}</span>
                    </div>
                  </td>
                  <td data-label={c.roles} className="align-top">
                    <p className="font-medium text-heading">
                      {r.discordRole}
                      {r.key === "restricted" && ` · ${t.nonMembers}`}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted">ID: {r.roleId}</p>
                  </td>
                  <td data-label={c.website} className="align-top">
                    <ul className="list-disc space-y-1 pl-4 text-sm text-text">
                      {t.tiers[r.key].can.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card overflow-hidden p-0 sm:p-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border bg-bg-alt/60 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Hash className="size-5 text-secondary" />
            <h3 className="text-lg font-bold text-heading">{t.votesTitle}</h3>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
            <Eye className="size-3.5 text-secondary" /> {t.constitution}
          </span>
        </div>
        <div className="table-wrapper" role="region" aria-label={t.votesRegion} tabIndex={0}>
          <table className="data-table stack-table">
            <thead>
              <tr>
                <th>{c.voteType}</th>
                <th>{c.channel}</th>
                <th>{c.voters}</th>
                <th>{c.rule}</th>
                <th>{c.visibility}</th>
              </tr>
            </thead>
            <tbody>
              {VOTES.map((row) => (
                <tr key={row.key}>
                  <td className="align-top font-bold text-heading">{t.votes[row.key].type}</td>
                  <td data-label={c.channel} className="align-top font-mono text-xs text-secondary">
                    {row.channel}
                    {"thenChannel" in row && `, ${t.then} ${row.thenChannel}`}
                  </td>
                  <td data-label={c.voters} className="align-top text-sm">
                    {row.voters}
                    {"universal" in row && ` ${t.universal}`}
                  </td>
                  <td data-label={c.rule} className="align-top text-sm text-muted">{t.votes[row.key].rule}</td>
                  <td data-label={c.visibility} className="align-top text-sm font-medium text-heading">{t.votes[row.key].visibility}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
