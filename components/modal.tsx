"use client";

import type { ReactNode } from "react";

/**
 * A window over the page, built on the native <dialog>: the browser keeps the keyboard inside it, closes it on Esc and
 * puts the focus back afterwards. Render it to open it; a <form method="dialog"> button or a click outside closes it.
 */
export function Modal({ label, onClose, className, children }: { label: string; onClose: () => void; className: string; children: ReactNode }) {
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className={className}
    >
      {children}
    </dialog>
  );
}
