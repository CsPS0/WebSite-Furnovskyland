"use client";

import Image, { type StaticImageData } from "next/image";
import { useState } from "react";
import { X } from "lucide-react";
import { fmt } from "@/lib/i18n-config";
import { Modal } from "./modal";

type Picture = { src: StaticImageData; alt: string };

/** Thumbnails that open full size. */
export function Gallery({ images, openLabel, closeLabel }: { images: Picture[]; openLabel: string; closeLabel: string }) {
  const [open, setOpen] = useState<Picture | null>(null);

  return (
    <>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((img) => (
          <button
            key={img.src.src}
            type="button"
            onClick={() => setOpen(img)}
            aria-label={fmt(openLabel, { name: img.alt })}
            className="reveal overflow-hidden rounded-lg shadow-md transition hover:scale-[1.02] hover:shadow-lg"
          >
            <Image src={img.src} alt="" placeholder="blur" className="h-64 w-full object-cover" sizes="(min-width: 1024px) 33vw, 100vw" />
          </button>
        ))}
      </div>
      {open && (
        <Modal
          label={open.alt}
          onClose={() => setOpen(null)}
          className="m-auto max-h-[90dvh] max-w-[90vw] bg-transparent [--color-focus:var(--color-accent)] backdrop:bg-black/90"
        >
          <form method="dialog">
            <button aria-label={closeLabel} className="fixed top-4 right-6 text-white hover:text-accent">
              <X className="size-10" />
            </button>
          </form>
          <Image src={open.src} alt={open.alt} className="max-h-[90dvh] w-auto rounded-lg" />
        </Modal>
      )}
    </>
  );
}
