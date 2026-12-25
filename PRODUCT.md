# Product

<!-- impeccable:product-schema 1 -->
<!-- Approved 2026-12-24, with the open decisions below still open. "Confirmed" = said by the owner on 2026-12-24. Everything else comes from the code, README and dev-branch copy. -->

## Platform

web

## Users

Two audiences of equal weight (confirmed). Neither is traded off for the other.

- **Newcomers** deciding whether to join. They need to understand what Furnovskyland is, then reach the Discord invite, border verification and the Minecraft server.
- **Existing citizens** who come to vote, follow results, and look up laws, officeholders and holidays.

A smaller third group works in the admin area: the Emperor, admins and parliamentary leaders, who create votes, check flagged ballots and assign the 15 parliament seats.

## Product Purpose

The public portal and voting platform of Furnovskyland, an online community and constitutional monarchy founded in 2018. It presents the state in four languages and replaces Discord reaction polls, which could not offer a secret ballot, proper voting systems or eligibility checks.

It succeeds when a newcomer knows how to join, and a citizen can cast a ballot and trust the result.

## Positioning

A real voting system behind an online state. Discord roles decide who may vote, ballots stay secret, and the count supports law votes with quorum and veto, single and multiple choice, ranked choice, and D'Hondt seat allocation.

## Operating Context

- Citizens sign in with Discord. The site checks their membership and roles through a server bot.
- Votes run on a schedule: scheduled, open, veto window for laws, final. Discord channels hear, in English and Hungarian, when a vote opens, a day before it closes, and when it is cancelled, counted, vetoed or final.
- Who holds a government office comes from the Discord roles; portfolios are kept by hand.
- Laws passed by vote on the site are listed on the Politics page by themselves and posted in the gazette channel.
- Discord is the community's home. The site links out to its channels for verification, parties, campaigns, companies and roleplay.
- Laws and constitutions are Google Docs. The site lists and links them; it does not host the text.

## Capabilities and Constraints

- Pages: Home, Politics, Votes, History, Minecraft, Culture, Other (legal archive, maps, FAQ), plus Admin.
- Languages: English, Hungarian, German and Slovak, with the language in the URL. Every text change needs all four.
- Light and dark theme. The first visit follows the system setting.
- Individual ballots are never shown, not even to admins, who see only who voted and when. Nobody, admins included, sees how a vote is going while it is open; only the totals appear after it closes, and what each person picked is erased from the database once the vote is counted or cancelled.
- Old Hungarian page addresses (`/politika/`, `/szavazas/` and so on) must keep working.
- Terms to keep: Emperor, National Assembly, Federal Government, Sanctio Regia, Federal Gazette, Furn-Brule (Fß).

## Brand Commitments

- **Voice (confirmed):** formal and political. Text aimed at newcomers is friendly, but keeps the strict tone.
- **Assets in use:** the Imperial Banner (coat of arms) and the national flag.
- For the current audit, the existing look, copy and features stay as they are unless the owner approves a change.

## Evidence on Hand

- 3 constitutions and 15 laws, treaties and directives, linked from `data/documents.ts`.
- The coat of arms and 4 district maps in `public/IMG/`.
- Campaign posters in `public/campaigns/` and Minecraft screenshots in `public/IMG/mc/`.
- Past votes and results in the vote archive.
- Some documents came from the Emperor himself, and some are still missing (confirmed). Do not invent their content.

## Product Principles

1. Newcomers and citizens count equally: a change for one must not cost the other.
2. The vote comes first. Nothing may weaken secrecy, eligibility or trust in the count.
3. State facts come from the Emperor's documents, never from guesswork.
4. Formal does not mean hard to use. Instructions, forms and errors stay clear.
5. All four languages carry the same content.

## Open Decisions

- **Fixed brand parts:** which of these are permanent: coat of arms and flag, the crimson, gold and parchment palette, the Merriweather and Inter fonts, the "real state" framing?
- **Official name:** the home page says "Empire of Furnovskyland's Commonwealth". The header and footer say "National Federation Empire of Furnovskyland". Which one is official?
- **Missing documents:** which ones are missing, and where are they?
- **Accessibility target:** none is recorded. Proposed: WCAG 2.2 AA.
