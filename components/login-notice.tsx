"use client";

import { useSearchParams } from "next/navigation";
import { CircleAlert } from "lucide-react";

/** The login route sends people back with ?login=failed when Discord login didn't work. */
export function LoginNotice({ text }: { text: string }) {
  if (useSearchParams().get("login") !== "failed") return null;
  return (
    <div role="alert" className="border-b border-red-600/40 bg-red-600/10">
      <p className="page flex items-center gap-2 py-3 font-semibold text-red-700 dark:text-red-400">
        <CircleAlert className="size-5 shrink-0" /> {text}
      </p>
    </div>
  );
}
