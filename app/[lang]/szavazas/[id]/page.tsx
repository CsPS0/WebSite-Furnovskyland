import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, Eye, Hash, Lock, ShieldCheck } from "lucide-react";
import { BallotForm } from "@/components/ballot-form";
import { LocalDate } from "@/components/local-date";
import { LoginLink } from "@/components/login-link";
import { DiscordIcon } from "@/components/icons";
import { Results } from "@/components/results";
import { canLogin, getMember, isAdmin, isEmperor, roleNames } from "@/lib/discord";
import { computeLiveTally, displayStatus, getElection, getUserBallot, syncElection } from "@/lib/elections";
import { channelName } from "@/lib/governance-config";
import { fmt, getDictionary, getLocale, plural, type Dictionary } from "@/lib/i18n";
import { pageMetadata } from "@/lib/metadata";
import { getSessionUser } from "@/lib/session";
import type { TallyResult } from "@/lib/tally";
import { optionLabel, StatusBadge, typeLabel } from "../status";

/** The vote for this address, or null. Drafts count as unknown so that nobody can find them by number. */
async function publicElection(id: string) {
  if (!/^\d{1,9}$/.test(id)) return null;
  const election = await getElection(Number(id));
  return election?.status === "draft" ? null : election;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/szavazas/[id]">) {
  const { id } = await params;
  await connection();
  const election = await publicElection(id);
  if (!election) return { title: (await getDictionary()).notFound.title };
  return pageMetadata(`szavazas/${id}/`, election.title, election.description.replace(/\s+/g, " ").slice(0, 200));
}

export default function VotePage({ params }: PageProps<"/[lang]/szavazas/[id]">) {
  return (
    <section className="section">
      <div className="page max-w-3xl">
        <Suspense fallback={<div className="card h-96 animate-pulse" />}>
          <Vote params={params} />
        </Suspense>
      </div>
    </section>
  );
}

async function Vote({ params }: { params: PageProps<"/[lang]/szavazas/[id]">["params"] }) {
  await connection();
  let election = await publicElection((await params).id);
  if (!election) notFound();
  const id = election.id;
  const now = new Date();
  if (displayStatus(election, now) !== election.status) {
    await syncElection(id, now);
    election = (await getElection(id))!;
  }

  const [dict, locale, user] = [await getDictionary(), await getLocale(), await getSessionUser()];
  const member = user ? await getMember(user.id).catch(() => null) : null;
  const viewerIsAdmin = isAdmin(member) || isEmperor(member);
  const viewerHasEligibleRole =
    election.eligibleRoleIds.length === 0
      ? !!member && canLogin(member)
      : !!member && member.roles.some((r) => election.eligibleRoleIds.includes(r));

  const t = dict.vote;
  const status = displayStatus(election, now);
  const label = (optionId: number) => {
    const o = election.options.find((x) => x.id === optionId);
    return o ? optionLabel(election, o.label, t) : "?";
  };

  const channel = channelName(election.announceChannelId);
  // Votes imported from before this site have no record of who could vote; the import marks them as announced when they closed.
  const imported = election.announcedOpenAt?.getTime() === election.closesAt.getTime();
  const allowedRoles = election.eligibleRoleIds.length > 0 ? await roleNames(election.eligibleRoleIds) : null;

  // Determine whether results (live or finalized) should be shown to this viewer
  const vis = election.resultsVisibility ?? "after_close";
  let activeResult = election.result;
  let isLivePreview = false;

  if (status === "open" && !activeResult) {
    if (vis === "live_public" || (vis === "live_admin_only" && viewerIsAdmin)) {
      // Without the quorum, so that the leaders are known before enough people have voted.
      activeResult = await computeLiveTally({ ...election, quorum: null });
      isLivePreview = true;
    }
  }

  const canSeeFinalResults =
    vis === "after_close" ||
    vis === "live_public" ||
    vis === "live_admin_only" ||
    (vis === "eligible_only" && (viewerIsAdmin || viewerHasEligibleRole)) ||
    (vis === "admin_only" && viewerIsAdmin);

  return (
    <article className="space-y-8">
      <header>
        <Link href={`/${locale}/szavazas/`} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold">
          <ArrowLeft className="size-4" /> {t.all}
        </Link>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <StatusBadge status={status} labels={dict.admin.status} />
          <span className="text-sm text-muted">{fmt(typeLabel(election, t), { n: election.maxPicks })}</span>
          {channel && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-bg-alt px-2.5 py-0.5 text-xs font-semibold text-heading">
              <Hash className="size-3.5 text-secondary" />
              {channel}
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-bg-alt px-2.5 py-0.5 text-xs font-medium text-muted">
            <Eye className="size-3.5 text-secondary" />
            {dict.governance.visibility[vis].short}
          </span>
        </div>
        <h1 className="mb-4 text-3xl font-bold sm:text-4xl">{election.title}</h1>
        {election.description && <p className="whitespace-pre-line">{election.description}</p>}
        <dl className="mt-6 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2 [&_dt]:font-semibold [&>div]:flex [&>div]:gap-2">
          <div>
            <dt>{t.opens}:</dt>
            <dd><LocalDate date={election.opensAt} locale={locale} /></dd>
          </div>
          <div>
            <dt>{election.closesAt <= now ? t.closed : t.closes}:</dt>
            <dd><LocalDate date={election.closesAt} locale={locale} /></dd>
          </div>
          {(election.eligibleRoleIds.length > 0 || !imported) && (
            <div className="sm:col-span-2">
              <dd className="flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-secondary shrink-0" />
                {allowedRoles
                  ? fmt(t.openTo, { roles: allowedRoles.join(", ") })
                  : election.eligibleRoleIds.length > 0
                    ? t.eligibility.roles
                    : t.eligibility.everyone}
              </dd>
            </div>
          )}
          {election.type === "law" && (
            <div className="sm:col-span-2">
              <dd>
                {t.majority[election.majority]}
                {election.quorum ? ` · ${fmt(t.quorum, { ballots: plural(locale, t.ballots, election.quorum) })}` : ""}
              </dd>
            </div>
          )}
        </dl>
      </header>

      {status === "open" && (
        <div className="card">
          <Suspense fallback={<div className="h-40 animate-pulse" />}>
            <Ballot election={election} labelOf={label} />
          </Suspense>
          <p className="mt-6 flex items-center gap-2 text-sm text-muted">
            <Lock className="size-4" /> {t.secret}
          </p>
        </div>
      )}

      {status === "scheduled" && <p className="card text-muted">{t.resultsHidden}</p>}
      {status === "cancelled" && <p className="card text-muted">{t.outcome.cancelled}</p>}

      {activeResult && canSeeFinalResults && (
        <div className="card">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl">{t.results}</h2>
            {isLivePreview && (
              <span className="rounded-full bg-secondary/15 px-3 py-1 text-xs font-bold text-secondary">
                {vis === "live_admin_only" ? t.live.badgeAdmin : t.live.badgePublic}
              </span>
            )}
          </div>
          <p className="mb-6 text-lg font-semibold text-secondary">
            {isLivePreview
              ? liveStatus(activeResult, election.quorum, label, t)
              : status === "vetoed"
              ? t.outcome.vetoed
              : status === "veto_window" && election.vetoEndsAt
                ? t.outcome.veto_window.split("{date}").flatMap((part, i) =>
                    i === 0 ? [part] : [<LocalDate key={i} date={election.vetoEndsAt!} locale={locale} />, part],
                  )
                : activeResult.kind === "law"
                  ? t.outcome[activeResult.outcome]
                  : activeResult.outcome === "decided"
                    ? `${t.elected}: ${activeResult.winners.map(label).join(", ")}`
                    : activeResult.outcome === "tie"
                      ? `${t.outcome.tie}: ${activeResult.tied.map(label).join(", ")}`
                      : t.outcome.quorum_failed}
          </p>
          <Results
            result={activeResult}
            label={label}
            t={dict}
            locale={locale}
            seats={election.seats}
            maxPicks={election.type === "multi" ? election.maxPicks : 1}
            live={isLivePreview}
          />
        </div>
      )}

      {activeResult && !canSeeFinalResults && (
        <div className="card flex items-center gap-3 text-muted">
          <Lock className="size-5 text-secondary shrink-0" />
          <p className="text-sm">
            {vis === "admin_only" ? t.onlyAdminsSee : t.onlyEligibleSee}
          </p>
        </div>
      )}
    </article>
  );
}

/** While a vote is open nothing is decided, so this only says who is ahead. */
function liveStatus(result: TallyResult, quorum: number | null, label: (id: number) => string, t: Dictionary["vote"]) {
  if (result.total === 0) return t.live.none;
  let ahead: string[];
  let level: string[];
  if (result.kind === "law") {
    const { yes, no } = result.counts;
    ahead = yes === no ? [] : [yes > no ? t.yes : t.no];
    level = yes === no ? [t.yes, t.no] : [];
  } else {
    // With several picks, options nobody chose can count as "tied" for the last places.
    const none = new Set(result.kind === "plurality" ? result.counts.filter((c) => c.votes === 0).map((c) => c.optionId) : []);
    ahead = result.winners.filter((id) => !none.has(id)).map(label);
    level = result.tied.filter((id) => !none.has(id)).map(label);
  }
  return [
    ahead.length > 0 && fmt(t.live.leading, { names: ahead.join(", ") }),
    level.length > 0 && fmt(t.live.level, { names: level.join(", ") }),
    quorum !== null && result.total < quorum && t.live.quorum,
  ]
    .filter(Boolean)
    .join(" · ");
}

async function Ballot({
  election,
  labelOf,
}: {
  election: NonNullable<Awaited<ReturnType<typeof getElection>>>;
  labelOf: (id: number) => string;
}) {
  const [user, dict, locale] = [await getSessionUser(), await getDictionary(), await getLocale()];
  const t = dict.vote;
  if (!user) {
    return (
      <LoginLink className="btn-primary">
        <DiscordIcon className="size-5" /> {t.loginToVote}
      </LoginLink>
    );
  }

  const member = await getMember(user.id).catch(() => null);
  if (!member) return <p className="text-muted">{t.notMember}</p>;
  if (!canLogin(member) || (election.eligibleRoleIds.length && !member.roles.some((r) => election.eligibleRoleIds.includes(r)))) {
    return <p className="text-muted">{t.notEligible}</p>;
  }

  const ballot = await getUserBallot(election.id, user.id);
  return (
    <BallotForm
      electionId={election.id}
      lang={locale}
      type={election.type}
      question={election.title}
      maxPicks={election.maxPicks}
      options={election.options.map((o) => ({ id: o.id, label: labelOf(o.id) }))}
      previous={ballot?.choice ?? null}
      labels={{ submit: t.submit, change: t.change, voted: t.voted, pickHint: fmt(t.pickHint, { n: election.maxPicks }), rankHint: t.rankHint }}
    />
  );
}
