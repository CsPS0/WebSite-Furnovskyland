"use client";

import { useActionState, useRef, useState } from "react";
import { CircleAlert, Crown, Edit3, Shield, UserCheck } from "lucide-react";
import { updateParliamentSeat, type FormState } from "@/app/actions/parliament";
import type { ParliamentSeat } from "@/db/schema";
import { textOn } from "@/lib/color";
import type { Dictionary } from "@/lib/i18n";
import { fmt, plural } from "@/lib/i18n-config";
import { HemicycleChart, type HemicycleSeat } from "./hemicycle";

type Texts = {
  lang: string;
  t: Dictionary["parliament"];
  colors: Dictionary["colors"];
  failed: string;
};

const colorPresets = (c: Dictionary["colors"]) => [
  { label: `Alliance for Furnovskyland (${c.red})`, value: "#d60000" },
  { label: `Christian-Conservative Party (${c.white})`, value: "#ffffff" },
  { label: `United Furnovskyland (${c.orange})`, value: "#ff8c00" },
  { label: `${c.independentPartner} (${c.grey})`, value: "#d9d9d9" },
  { label: `Liberal Party (${c.blue})`, value: "#206694" },
  { label: `Integral Nationalist Party (${c.green})`, value: "#1f8b4c" },
];

/** Short names for the chart legend; other parties show in full. */
const PARTY_SHORT: Record<string, string> = { "Alliance for Furnovskyland": "AfF", "Christian-Conservative Party": "CCP" };

/** One legend entry per party, counted from the seats because the seats can be edited. */
function countParties(seats: ParliamentSeat[], independent: string) {
  const parties = new Map<string, { name: string; color: string; count: number }>();
  for (const s of seats) {
    const known = parties.get(s.party);
    if (known) known.count++;
    else {
      const name = PARTY_SHORT[s.party] ?? (s.party.startsWith("Independent") ? independent : s.party);
      parties.set(s.party, { name, color: s.color, count: 1 });
    }
  }
  return [...parties.values()];
}

export function ParliamentChamber({
  seats,
  canManage,
  seatForms,
  ...texts
}: Texts & {
  seats: ParliamentSeat[];
  canManage: boolean;
  seatForms: Dictionary["vote"]["seats"];
}) {
  const { t, lang, colors } = texts;
  const seatCount = (n: number) => plural(lang, seatForms, n);
  const [selectedSeatNum, setSelectedSeatNum] = useState<number>(seats[0]?.seatNumber ?? 1);
  const [editing, setEditing] = useState(false);

  const card = useRef<HTMLDivElement>(null);
  /** Shows this MP in the card, and brings the card into view: on a phone it can be far above the list. */
  const select = (n: number) => {
    setSelectedSeatNum(n);
    setEditing(false);
    card.current?.scrollIntoView({ block: "nearest" });
  };

  const selected = seats.find((s) => s.seatNumber === selectedSeatNum) ?? seats[0];

  const coalitionHemicycle: HemicycleSeat[] = seats.map((s) => ({
    seatNumber: s.seatNumber,
    color: s.coalition === "government" ? "#d60000" : "#2563eb",
    label: s.memberName,
    sublabel: `${s.party} · ${t[s.coalition]}`,
  }));

  const partyHemicycle: HemicycleSeat[] = seats.map((s) => ({
    seatNumber: s.seatNumber,
    color: s.color,
    label: s.memberName,
    sublabel: `${s.party} · ${s.role}`,
  }));

  const govSeats = seats.filter((s) => s.coalition === "government");
  const oppSeats = seats.filter((s) => s.coalition === "opposition");
  /** "Seats #1 – #9", or nothing when edits have left gaps in the numbers. */
  const range = (list: ParliamentSeat[]) => {
    const from = list[0]?.seatNumber;
    const to = list.at(-1)?.seatNumber;
    return from !== undefined && to !== undefined && to - from + 1 === list.length ? fmt(t.seatRange, { from, to }) : null;
  };

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <HemicycleChart
            seats={coalitionHemicycle}
            selectedSeat={selectedSeatNum}
            onSelectSeat={select}
            title={fmt(t.bySide, { seats: seatCount(seats.length) })}
            subtitle={fmt(t.sideSummary, { gov: govSeats.length, opp: oppSeats.length })}
            seatLabel={t.seat}
          />
          <div className="mt-4 flex flex-wrap justify-center gap-4 border-t border-border pt-3 text-xs">
            <span className="inline-flex items-center gap-2 font-semibold text-heading">
              <span className="size-3.5 rounded-full bg-[#d60000]" /> {t.government} ({govSeats.length})
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-heading">
              <span className="size-3.5 rounded-full bg-[#2563eb]" /> {t.opposition} ({oppSeats.length})
            </span>
          </div>
        </div>

        <div className="card">
          <HemicycleChart
            seats={partyHemicycle}
            selectedSeat={selectedSeatNum}
            onSelectSeat={select}
            title={fmt(t.byParty, { seats: seatCount(seats.length) })}
            subtitle={t.hint}
            seatLabel={t.seat}
          />
          <div className="mt-4 flex flex-wrap justify-center gap-3 border-t border-border pt-3 text-xs">
            {countParties(seats, colors.independentPartner).map((p) => (
              <span key={p.name} className="inline-flex items-center gap-1.5 font-medium text-heading">
                <span className="size-3 rounded-full border border-slate-400" style={{ backgroundColor: p.color }} /> {p.name} ({p.count})
              </span>
            ))}
          </div>
        </div>
      </div>

      {selected && (
        <div ref={card} className="card scroll-mt-24 scroll-mb-6 border-secondary/40 bg-bg-alt/60">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div aria-live="polite" className="flex items-start gap-3.5">
              <div
                className="flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-secondary font-serif text-lg font-bold shadow-sm"
                style={{ backgroundColor: selected.color, color: textOn(selected.color) }}
              >
                #{selected.seatNumber}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge">{t[selected.coalition]}</span>
                  <span className="text-xs font-semibold text-secondary">{selected.party}</span>
                </div>
                <h3 className="mt-1 text-2xl font-bold text-heading">{selected.memberName}</h3>
                <p className="text-sm font-medium text-text">{selected.role}</p>
                {selected.userId && (
                  <p className="mt-1 font-mono text-xs text-muted">Discord ID: {selected.userId}</p>
                )}
              </div>
            </div>

            {canManage && (
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="btn-ghost px-3.5 py-2 text-xs"
              >
                <Edit3 className="size-4" />
                {editing ? t.closeEditor : fmt(t.edit, { n: selected.seatNumber })}
              </button>
            )}
          </div>

          {canManage && editing && (
            <SeatForm key={selected.seatNumber} {...texts} seat={selected} onDone={() => setEditing(false)} />
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
            <h3 className="flex items-center gap-2 text-lg font-bold text-heading">
              <Crown className="size-5 text-secondary" /> {t.government} ({seatCount(govSeats.length)})
            </h3>
            <span className="text-xs font-semibold text-muted">{range(govSeats)}</span>
          </div>
          <ul className="space-y-2">
            {govSeats.map((s) => (
              <SeatRow key={s.seatNumber} seat={s} selected={selectedSeatNum === s.seatNumber} onSelect={select} partyClass="text-secondary" />
            ))}
          </ul>
        </div>

        <div className="card">
          <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
            <h3 className="flex items-center gap-2 text-lg font-bold text-heading">
              <Shield className="size-5 text-primary dark:text-link" /> {t.opposition} ({seatCount(oppSeats.length)})
            </h3>
            <span className="text-xs font-semibold text-muted">{range(oppSeats)}</span>
          </div>
          <ul className="space-y-2">
            {oppSeats.map((s) => (
              <SeatRow key={s.seatNumber} seat={s} selected={selectedSeatNum === s.seatNumber} onSelect={select} partyClass="text-muted" />
            ))}
          </ul>
        </div>
      </div>

      <p className="flex items-center gap-2 text-xs text-muted">
        <UserCheck className="size-4 text-secondary" />
        {t.note}
      </p>
    </div>
  );
}

/** One MP. The party stands beside the name, or under it on a phone. */
function SeatRow({
  seat,
  selected,
  onSelect,
  partyClass,
}: {
  seat: ParliamentSeat;
  selected: boolean;
  onSelect: (seatNumber: number) => void;
  partyClass: string;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(seat.seatNumber)}
        className={`flex w-full flex-col gap-1 rounded-md border px-3.5 py-2.5 text-left transition sm:flex-row sm:items-center sm:justify-between sm:gap-3 ${
          selected ? "border-secondary bg-secondary/10" : "border-border bg-bg-alt/40 hover:border-secondary/40"
        }`}
      >
        <span className="flex items-center gap-3">
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-full border border-slate-400 text-xs font-bold"
            style={{ backgroundColor: seat.color, color: textOn(seat.color) }}
          >
            {seat.seatNumber}
          </span>
          <span>
            <span className="block font-semibold text-heading">{seat.memberName}</span>
            <span className="block text-xs text-muted">{seat.role}</span>
          </span>
        </span>
        <span className={`pl-10 text-xs font-medium sm:shrink-0 sm:pl-0 ${partyClass}`}>{seat.party}</span>
      </button>
    </li>
  );
}

function SeatForm({ lang, t, colors, failed, seat, onDone }: Texts & { seat: ParliamentSeat; onDone: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const next = await updateParliamentSeat(prev, form).catch(() => ({ error: failed }));
    if (next && "ok" in next) onDone();
    return next;
  }, null);

  return (
    // Without onReset, React would put the old values back after a refused save.
    <form
      action={action}
      onReset={(e) => e.preventDefault()}
      className="mt-6 grid gap-4 border-t border-border pt-6 sm:grid-cols-2 lg:grid-cols-3"
    >
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="seatNumber" value={seat.seatNumber} />
      <label className="block">
        <span className="label">{t.fields.name}</span>
        <input name="memberName" required defaultValue={seat.memberName} className="input" />
      </label>
      <label className="block">
        <span className="label">{t.fields.userId}</span>
        <input name="userId" defaultValue={seat.userId ?? ""} placeholder="387777487503097868" className="input font-mono text-sm" />
      </label>
      <label className="block">
        <span className="label">{t.fields.party}</span>
        <input name="party" required defaultValue={seat.party} className="input" />
      </label>
      <label className="block">
        <span className="label">{t.fields.side}</span>
        <select name="coalition" defaultValue={seat.coalition} className="input">
          <option value="government">{t.government}</option>
          <option value="opposition">{t.opposition}</option>
        </select>
      </label>
      <label className="block">
        <span className="label">{t.fields.role}</span>
        <input name="role" required defaultValue={seat.role} className="input" />
      </label>
      <label className="block">
        <span className="label">{t.fields.color}</span>
        <select name="color" defaultValue={seat.color} className="input">
          {colorPresets(colors).map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <div className="space-y-4 sm:col-span-2 lg:col-span-3">
        {state?.error && (
          <p role="alert" className="flex items-start gap-2 text-sm text-red-700 dark:text-red-400">
            <CircleAlert className="size-5 shrink-0" /> {state.error}
          </p>
        )}
        <button type="submit" className="btn-primary text-sm" disabled={pending}>
          {fmt(t.save, { n: seat.seatNumber })}
        </button>
      </div>
    </form>
  );
}
