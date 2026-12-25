---
name: Furnovskyland
description: State portal and voting platform in crimson, burgundy, gold and parchment
colors:
  primary: "#6e1222"
  primary-dark: "#3d0812"
  secondary: "#9e1b32"
  secondary-light: "#b8233d"
  accent: "#c59b27"
  bg: "#f7f4ee"
  surface: "#ffffff"
  surface-alt: "#efeae0"
  text: "#1f1a1c"
  muted: "#615458"
  border: "#dcd2c2"
  heading: "#3d0812"
  link: "#6e1222"
  ermine: "#f6f1e6"
  night-primary: "#8a182c"
  night-primary-dark: "#1d090e"
  night-secondary: "#c92a42"
  night-secondary-light: "#df3b54"
  night-accent: "#dfc15d"
  night-bg: "#110c0f"
  night-surface: "#1b1317"
  night-surface-alt: "#261b21"
  night-text: "#f5f0e6"
  night-muted: "#b5a6ac"
  night-border: "#3a2931"
  night-heading: "#f8f3e9"
  night-link: "#e5c158"
  night-secondary-text: "#f27a8c"
typography:
  display:
    fontFamily: "Merriweather, Georgia, serif"
    fontSize: "3.75rem"
    fontWeight: 700
    lineHeight: 1.375
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Merriweather, Georgia, serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.375
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Merriweather, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 400
    lineHeight: 1.375
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    letterSpacing: "0.05em"
rounded:
  md: "6px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  gutter: "16px"
  gutter-sm: "24px"
  card: "24px"
  card-sm: "32px"
  section: "56px"
  section-sm: "80px"
components:
  button-primary:
    backgroundColor: "{colors.secondary}"
    textColor: "#ffffff"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
  button-primary-hover:
    backgroundColor: "{colors.secondary-light}"
  button-ghost:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
  button-ghost-hover:
    textColor: "{colors.secondary}"
  button-hero:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.primary-dark}"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "24px"
  input:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
  badge:
    rounded: "{rounded.md}"
    padding: "2px 10px"
  table-header:
    backgroundColor: "{colors.primary-dark}"
    textColor: "#ffffff"
    padding: "14px 16px"
---

# Design System: Furnovskyland

<!-- Approved 2026-12-24. Describes the design as it is, not as it should be. Values come from app/globals.css and the components. Updated the same day with the approved audit fixes that change the look: A1, A2, A6, A8, B6, B23 and B24. -->

## Overview

**Creative North Star: "The Chancellery Portal"** (proposal; pick another or drop it)

The site looks like the public portal of a small monarchy. Colors come from the Imperial Banner: crimson and burgundy for authority, gold for rank and emphasis, parchment as the ground. A serif carries every heading, and a neutral sans-serif carries everything people read or operate.

Pages are calm and orderly. Content sits in bordered cards on a plain ground, under centered titles with a short gold rule. The header is a solid burgundy band whose lower edge comes from the mantle in the coat of arms. The home hero is one plain burgundy surface with the coat of arms large on it; there are no glows or gradients behind content. The dark theme keeps the same structure on a near-black, wine-tinted ground.

**Key Characteristics:**
- Crimson for action, gold for emphasis, parchment or near-black for the ground
- Merriweather headings over Inter text
- Bordered cards with soft corners and very light shadows
- Centered page titles with a gold rule; left-aligned content below
- Dense small text (12 to 14px) inside cards and tables

## Colors

A warm heraldic palette, with every role defined for light and dark.

### Primary
- **Imperial Crimson** (`primary`, #6e1222; dark #8a182c): links in the light theme, timeline markers, the "Final" badge.
- **Sovereign Burgundy** (`primary-dark`, #3d0812; dark #1d090e): header, footer, table headers, full-screen menu. Also the heading color in the light theme.

### Secondary
- **Action Crimson** (`secondary`, #9e1b32; dark #c92a42): primary buttons, icons, highlighted figures.
- **Action Crimson as text** (`text-secondary`; dark #f27a8c): links, icons and labels in crimson. The dark theme uses a lighter tone than for button fills, so that small text stays readable.
- **Action Crimson, raised** (`secondary-light`, #b8233d; dark #df3b54): hover on primary buttons.

### Tertiary
- **Crown Gold** (`accent`, #c59b27; dark #dfc15d): the rule under titles, the fringe line under the header, top border of the fact cards, focus outlines on dark grounds, hover borders, the hero's main button.
- **Ermine** (`ermine`, #f6f1e6 in both themes): the header's lower edge and the tab of the current page, always with burgundy text or black tails on it.
- **Light Gold** (`accent-light`, the accent mixed with 30% white): text and hover on the hero.

### Neutral
- **Ermine Parchment** (`bg`, #f7f4ee; dark #110c0f): page ground and input fill.
- **Surface** (`surface`, #ffffff; dark #1b1317): cards and alternating home sections.
- **Surface, alternate** (`surface-alt`, also written `bg-alt`, #efeae0; dark #261b21): panels inside cards.
- **Ink** (`text`, #1f1a1c; dark #f5f0e6) and **Muted Ink** (`muted`, #615458; dark #b5a6ac): body and supporting text.
- **Border** (`border`, #dcd2c2; dark #3a2931): card, input and divider lines.
- **Link** in the dark theme is gold (#e5c158), not crimson.

Green, red and amber from Tailwind's default palette mark success, errors, warnings and online or offline states.

### Named Rules
**The Gold on Dark Rule.** Gold text appears only on dark grounds: the footer, the full-screen menu, and links in the dark theme. On parchment and white, gold is a line, a border or a fill, never text (its contrast on parchment is 2.4:1).

**The Party Colors Are Data Rule.** Colors for parties, coalitions and vote options are set in code or stored with each seat and campaign. They belong to charts and party markers and are not part of the palette.

## Typography

**Display Font:** Merriweather 400 and 700 (Georgia fallback)
**Body Font:** Inter (system sans-serif fallback)
**Mono:** the system monospace, for server addresses, channel names, IDs and dates

The serif gives the page its official tone. Inter keeps forms, tables and long text neutral.

### Hierarchy
- **Display** (700, 36px, then 48px and 60px on wider screens): the home hero title only.
- **Headline** (700, 30px, then 36px): page and section titles, centered with a gold rule.
- **Title** (400, 24px): card headings. Smaller card headings use 18 to 20px, some at 400 and some at 700.
- **Body** (400, 16px, line height 1.625): main text. Most card text is 14px.
- **Label** (700, 12px, uppercase, letter spacing 0.05em): fact names, server status names and footer headings. Table headers use the same style in Merriweather.

## Layout

- **Container:** centered, with 16px side gutters, 24px from 640px up. Maximum widths: 1280px header; 1152px Home, History, Minecraft and Culture; 1024px Politics, Votes, Other and the admin list; 896px for one admin vote; 768px for a single vote and the vote form.
- **Sections:** 56px vertical padding, 80px from 640px up. Large blocks on a page are 40 to 64px apart.
- **Grids:** one column on phones, 2 or 3 from 640 or 768px, and 3 to 5 from 1024px. Gaps are mostly 16 or 24px.
- **Breakpoints:** Tailwind defaults (640, 768, 1024, 1280px). The row of pages shows from 768px and its section lists from 1024px; below 1024px there is also a full-screen menu with every page and section. The site name is always visible.
- **Header while scrolling:** below 768px the whole header stays. From 768px the row with the coat of arms scrolls away and only the row of pages stays; keyboard focus brings the upper row back. `scroll-padding-top` (88px) clears both.

## Elevation & Depth

Mostly flat. Depth comes from borders and from three ground tones: ground, surface, alternate surface.

### Shadow Vocabulary
- **Resting** (`shadow-xs`, `shadow-sm`): cards, primary buttons, timeline items.
- **Raised** (`shadow-md`): cards on hover, which also lift by 2px and gain a gold border; gallery thumbnails.
- **Floating** (`shadow-lg` and above): the language menu, the section lists, the Minecraft banner and the poster lightbox.

### Motion
- Cards fade in and rise 24px as they scroll into view, only in browsers with scroll-driven animations and only without a reduced-motion preference.
- Page changes use a view transition. It is switched off for reduced motion.
- Hover changes use Tailwind's default 150ms transition. Loading placeholders pulse.

## Shapes

Soft but not round: 12px on cards, 8px on buttons, inputs and inner panels, 6px on badges and filters. Full rounding is for seat dots, party dots, avatars and a few pills. Borders are 1px. Gold marks importance with a 2px line under the header, a 2px top border on fact cards, and a 2px timeline line.

## Components

### Buttons
Solid and compact, with an icon before the label in most places.
- **Primary:** crimson fill, white semibold text, faint gold border, 8px corners. Hover lightens the crimson.
- **Ghost:** surface fill with a thin border. Hover turns the border gold and the text crimson.
- **Hero:** a gold button with burgundy text for the Discord invite, beside two translucent white-bordered buttons.
- **Small in-card buttons:** 12px text, written out separately on Home and Other instead of using the shared button class. They darken on hover where the primary button lightens.
- **Disabled:** 50% opacity with a "not allowed" cursor.
- **Focus:** a 2px outline, offset by 2px, on every focusable element, inputs included. It is crimson in the light theme, and gold in the dark theme and on burgundy grounds (the `focus` color).

### Badges and filters
- **Gold badges** (`badge-gold`): a pale gold fill, a gold border and heading-colored text, for dates, categories and versions.
- **Section labels** (`eyebrow`): small crimson uppercase text above three section titles and the seat chart heading. Don't add more of them.
- **Status badges** on votes: Open is green, Scheduled is pale gold, Veto window is gold, Final and Vetoed are crimson, Draft and Cancelled are grey.
- **Party names** on campaign posts use the heading color. The party's own color is only on the dot and the top bar.
- **Campaign filters:** small bordered buttons. The selected one has a crimson border and a pale crimson fill.

### Cards / Containers
White or near-black surface, 1px border, 12px corners, 24px padding (32px from 640px up). Cards that link somewhere lift on hover. Inner panels use the alternate surface with 8 or 12px corners.

### Inputs / Fields
Filled with the page ground color, 1px border, 8px corners, with a semibold label above. Focus shows the same outline as elsewhere. Ballot options are full-width bordered rows that turn crimson when selected.

### Tables
Burgundy header row with small uppercase serif labels and a gold underline, then lightly striped rows. In a space narrower than about 670px, each row of a table with three or more columns becomes a block with the column names repeated as small labels (`stack-table`).

### Navigation
- **Upper row:** coat of arms (72px high, 44px on phones), site name, and from 1024px the small line under it. Tools on the right.
- **Row of pages, from 768px:** text links without icons. The current page is an ermine tab that runs into the header's edge.
- **Section lists, from 1024px:** the arrow beside a page opens the parts of that page. Each entry is an anchor (`#government`); an id is used on one page only, because Next.js can keep the previous page hidden in the document.
- **Below 1024px:** a button with the word "Menu" opens a full-screen burgundy menu, built as a dialog that keeps the keyboard and scrolling inside. Each page can be opened out to its sections. On phones it also holds login, theme and language.
- **Edge:** a 2px gold line, then a 12px strip of ermine with its black tails (`.ermine`). Used only on the header.
- **Skip link:** "Skip to content" appears at the top left when it gets keyboard focus.
- **Header tools:** language menu, theme switch, and Discord login or the user's avatar with logout.

### Signature Components
- **Parliament hemicycle:** two arcs of numbered seat dots in party colors with the seat total in the center. The number on a seat is dark or white, whichever reads better on its color. Clicking a seat shows who holds it.
- **Vote results:** a pie chart, a legend with counts, and one bar per option, plus a hemicycle when seats are shared out.
- **History timeline:** a gold vertical line with crimson markers beside bordered cards.

## Do's and Don'ts

### Do:
- **Do** use the color roles in `app/globals.css`, so both themes keep working.
- **Do** set headings in Merriweather and everything else in Inter.
- **Do** put content in bordered cards on the plain ground.
- **Do** keep crimson fills for actions and status.
- **Do** respect the reduced-motion setting in any new animation.

### Don't:
- **Don't** set gold text on parchment or white.
- **Don't** use the ermine strip anywhere but the header's edge.
- **Don't** add glows, blurs or translucent bars.
- **Don't** use party colors for interface elements.

## Known Gaps

- Small in-card buttons on Home and Other are written out by hand instead of sharing one button class.
