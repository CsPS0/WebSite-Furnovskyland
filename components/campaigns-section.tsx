"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import { CircleAlert, Megaphone, Plus, Trash2, X } from "lucide-react";
import { createCampaign, deleteCampaign, type FormState } from "@/app/actions/parliament";
import type { Campaign } from "@/db/schema";
import type { Dictionary } from "@/lib/i18n";
import { fmt } from "@/lib/i18n-config";
import { ConfirmButton } from "./confirm-button";
import { Modal } from "./modal";

type Texts = {
  lang: string;
  t: Dictionary["campaigns"];
  colors: Dictionary["colors"];
  failed: string;
};

/** Pictures on this site are resized for the screen; Discord links stay as they are, because they need their full address. */
function Poster({ url, alt }: { url: string; alt: string }) {
  const className = "object-cover object-top transition duration-300 group-hover:scale-[1.02]";
  return /^\/(campaigns|IMG)\/[^?#]+\.(png|jpe?g|webp|avif)$/i.test(url) ? (
    <Image src={url} alt={alt} fill sizes="(min-width: 1024px) 476px, (min-width: 768px) 50vw, 100vw" className={className} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} loading="lazy" className={`size-full ${className}`} />
  );
}

const colorOptions = (c: Dictionary["colors"]) => [
  { label: `Alliance for Furnovskyland / SDP (${c.crimson})`, value: "#d60000" },
  { label: `United Conservative / CCP (${c.royalBlue})`, value: "#2563eb" },
  { label: `United Furnovskyland / Monarchist (${c.orange})`, value: "#ea580c" },
  { label: `Integral Nationalist Party (${c.emerald})`, value: "#15803d" },
  { label: `${c.independentOther} (${c.slate})`, value: "#64748b" },
];

export function CampaignsSection({
  campaigns,
  canPublish,
  canDeleteAll,
  currentUserId,
  close,
  ...texts
}: Texts & {
  campaigns: Campaign[];
  canPublish: boolean;
  canDeleteAll: boolean;
  currentUserId?: string | null;
  /** "Close" in the page's language. */
  close: string;
}) {
  const { t } = texts;
  const elections = Array.from(new Set(campaigns.map((c) => c.electionTitle)));
  const [selectedElection, setSelectedElection] = useState<string>("all");
  const [showForm, setShowForm] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);

  const visible =
    selectedElection === "all"
      ? campaigns
      : campaigns.filter((c) => c.electionTitle === selectedElection);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="group" aria-label={t.filter} className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={selectedElection === "all"}
            onClick={() => setSelectedElection("all")}
            className={`rounded-md border px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedElection === "all"
                ? "border-secondary bg-secondary/15 text-heading"
                : "border-border bg-surface text-muted hover:border-secondary/40 hover:text-heading"
            }`}
          >
            {fmt(t.all, { n: campaigns.length })}
          </button>
          {elections.map((el) => (
            <button
              key={el}
              type="button"
              aria-pressed={selectedElection === el}
              onClick={() => setSelectedElection(el)}
              className={`rounded-md border px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedElection === el
                  ? "border-secondary bg-secondary/15 text-heading"
                  : "border-border bg-surface text-muted hover:border-secondary/40 hover:text-heading"
              }`}
            >
              {el}
            </button>
          ))}
        </div>

        {canPublish && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="btn-primary px-4 py-2 text-xs"
          >
            <Plus className="size-4" />
            {showForm ? t.cancel : t.new}
          </button>
        )}
      </div>

      {canPublish && showForm && (
        <CampaignForm {...texts} defaultElection={elections[0] ?? t.hints.electionDefault} onDone={() => setShowForm(false)} />
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {visible.map((c) => {
          const canDelete = canDeleteAll || (currentUserId && c.authorId === currentUserId);
          return (
            <article key={c.id} className="card flex flex-col justify-between overflow-hidden p-0 sm:p-0">
              <div className="h-1.5 w-full" style={{ backgroundColor: c.color }} />
              {c.imageUrl && (
                <button
                  type="button"
                  onClick={() => setLightboxImage({ url: c.imageUrl!, title: c.title })}
                  className="group relative block h-64 w-full overflow-hidden border-b border-border bg-bg-alt text-left"
                >
                  <Poster url={c.imageUrl} alt={c.title} />
                  <span className="absolute right-3 bottom-3 rounded bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                    {t.view}
                  </span>
                </button>
              )}
              <div className="flex flex-1 flex-col justify-between p-6">
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-heading uppercase">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                      {c.party}
                    </span>
                    <span className="text-xs text-muted">{c.electionTitle}</span>
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-heading">{c.title}</h3>
                  <p className="text-sm leading-relaxed text-text whitespace-pre-line">{c.body}</p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted">
                  <span>
                    {t.by} <strong className="text-heading">{c.authorName}</strong>
                  </span>
                  {canDelete && (
                    <form action={deleteCampaign}>
                      <input type="hidden" name="id" value={c.id} />
                      <ConfirmButton
                        message={t.removeConfirm}
                        className="inline-flex items-center gap-1 text-red-700 hover:underline dark:text-red-400"
                      >
                        <Trash2 className="size-3.5" /> {t.remove}
                      </ConfirmButton>
                    </form>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {lightboxImage && (
        <Modal
          label={lightboxImage.title}
          onClose={() => setLightboxImage(null)}
          className="m-auto max-h-[90dvh] max-w-[min(56rem,calc(100vw-2rem))] overflow-auto rounded-lg border border-border bg-surface text-text shadow-2xl backdrop:bg-black/80"
        >
          <div className="p-3">
            <form method="dialog" className="mb-2 flex items-center justify-between gap-4 px-2 py-1">
              <p className="font-serif text-base font-bold text-heading">{lightboxImage.title}</p>
              <button aria-label={close} className="rounded p-1.5 text-muted hover:bg-bg-alt hover:text-heading">
                <X className="size-5" />
              </button>
            </form>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lightboxImage.url} alt={lightboxImage.title} className="mx-auto max-h-[80vh] w-auto rounded" />
          </div>
        </Modal>
      )}
    </div>
  );
}

function CampaignForm({ lang, t, colors, failed, defaultElection, onDone }: Texts & { defaultElection: string; onDone: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const next = await createCampaign(prev, form).catch(() => ({ error: failed }));
    if (next && "ok" in next) onDone();
    return next;
  }, null);

  return (
    // Without onReset, React would clear the typed text after a refused post.
    <form action={action} onReset={(e) => e.preventDefault()} className="card space-y-4 border-secondary/40 bg-bg-alt/60">
      <input type="hidden" name="lang" value={lang} />
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <Megaphone className="size-5 text-secondary" />
        <h3 className="text-lg font-bold text-heading">{t.formTitle}</h3>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">{t.fields.election}</span>
          <input name="electionTitle" required defaultValue={defaultElection} placeholder={t.hints.election} className="input" />
        </label>
        <label className="block">
          <span className="label">{t.fields.party}</span>
          <input name="party" required placeholder={t.hints.party} className="input" />
        </label>
        <label className="block sm:col-span-2">
          <span className="label">{t.fields.title}</span>
          <input name="title" required maxLength={180} placeholder={t.hints.title} className="input" />
        </label>
        <label className="block sm:col-span-2">
          <span className="label">{t.fields.body}</span>
          <textarea name="body" rows={4} required placeholder={t.hints.body} className="input" />
        </label>
        <label className="block">
          <span className="label">{t.fields.image}</span>
          <input name="imageUrl" placeholder={t.hints.image} className="input" />
        </label>
        <label className="block">
          <span className="label">{t.fields.color}</span>
          <select name="color" defaultValue="#d60000" className="input">
            {colorOptions(colors).map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {state?.error && (
        <p role="alert" className="flex items-start gap-2 text-sm text-red-700 dark:text-red-400">
          <CircleAlert className="size-5 shrink-0" /> {state.error}
        </p>
      )}
      <button type="submit" className="btn-primary text-sm" disabled={pending}>
        {t.publish}
      </button>
    </form>
  );
}
