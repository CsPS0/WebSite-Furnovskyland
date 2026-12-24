"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Globe, Menu, Moon, Sun, X } from "lucide-react";

export type NavItem = { href: string; label: string; icon: ReactNode };

function isActive(pathname: string, href: string) {
  // On Vercel the server sees /en/politika where the browser sees /en/politika/, so the final slash is ignored.
  const current = `${pathname.replace(/\/$/, "")}/`;
  // Home is /en/, every other page lives below it.
  return href.split("/").length <= 3 ? current === href : current.startsWith(href);
}

type LinksProps = { items: NavItem[]; className: string };

// usePathname() is request data, so it sits behind Suspense; the fallback is the same links without the active marker.
export function NavLinks(props: LinksProps) {
  return (
    <Suspense fallback={<Links {...props} pathname="" />}>
      <ActiveLinks {...props} />
    </Suspense>
  );
}

function ActiveLinks(props: LinksProps) {
  return <Links {...props} pathname={usePathname()} />;
}

function Links({ items, className, pathname }: LinksProps & { pathname: string }) {
  return items.map((item) => (
    <Link
      key={item.href}
      href={item.href}
      aria-current={isActive(pathname, item.href) ? "page" : undefined}
      className={className}
    >
      {item.icon}
      <span>{item.label}</span>
    </Link>
  ));
}

/** Full-screen menu for small screens. A modal <dialog>, so the keyboard and the scrolling stay inside it. */
export function MobileNav({ items, label, title, closeLabel }: { items: NavItem[]; label: string; title: string; closeLabel: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button onClick={() => dialog.current?.showModal()} aria-label={label} aria-haspopup="dialog" className="p-2 text-heading xl:hidden">
        <Menu className="size-6" />
      </button>
      <dialog
        ref={dialog}
        aria-label={title}
        onClick={(e) => (e.target as Element).closest("a") && dialog.current?.close()}
        className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-primary-dark text-white [--color-focus:var(--color-accent)]"
      >
        <button onClick={() => dialog.current?.close()} aria-label={closeLabel} className="absolute top-5 right-5 p-2 text-white">
          <X className="size-7" />
        </button>
        {/* Centered while it fits; on a low screen it starts at the top and scrolls. */}
        <div className="flex min-h-full flex-col items-center justify-center gap-4 py-16">
          <NavLinks
            items={items}
            className="flex items-center gap-3 py-2 text-2xl font-semibold text-white hover:text-accent aria-[current=page]:text-accent"
          />
        </div>
      </dialog>
    </>
  );
}

/** Closes a popover menu after a client-side navigation. */
function HideOnNavigate({ id }: { id: string }) {
  const pathname = usePathname();
  useEffect(() => document.getElementById(id)?.hidePopover(), [id, pathname]);
  return null;
}

function LanguageLinks({ locales, pathname }: { locales: [string, string][]; pathname: string }) {
  const [, current, ...parts] = pathname.split("/");
  const rest = parts.join("/");
  return locales.map(([code, name]) => (
    <Link
      key={code}
      href={`/${code}/${rest}`}
      hrefLang={code}
      lang={code}
      aria-current={code === current ? "true" : undefined}
      className="block border-b border-border px-4 py-3 text-text last:border-0 hover:bg-bg hover:text-secondary"
    >
      {name}
    </Link>
  ));
}

function CurrentLanguageLinks({ locales }: { locales: [string, string][] }) {
  return <LanguageLinks locales={locales} pathname={usePathname()} />;
}

export function LanguageSwitcher({ locales, label }: { locales: [string, string][]; label: string }) {
  return (
    <>
      <button
        popoverTarget="language-menu"
        title={label}
        className="flex items-center gap-2 p-2 font-semibold text-heading hover:text-secondary [anchor-name:--lang]"
      >
        <Globe className="size-4" />
        <span className="sr-only">{label}</span>
      </button>
      <Suspense>
        <HideOnNavigate id="language-menu" />
      </Suspense>
      <div
        id="language-menu"
        popover="auto"
        // Without anchor positioning the browser centers the popover, which is still usable.
        className="min-w-40 overflow-hidden supports-[position-area:bottom]:m-0 supports-[position-area:bottom]:mt-2 rounded-lg border border-border bg-surface p-0 shadow-lg [position-anchor:--lang] [position-area:bottom_span-left]"
      >
        <Suspense fallback={<LanguageLinks locales={locales} pathname="" />}>
          <CurrentLanguageLinks locales={locales} />
        </Suspense>
      </div>
    </>
  );
}

export function ThemeToggle({ label }: { label: string }) {
  // Next.js builds "page not found" in the browser, where the theme script in the layout doesn't run.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (root.dataset.theme) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("theme");
    } catch {}
    root.dataset.theme = saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }, []);

  const toggle = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {}
  };
  // Both icons are rendered and CSS picks one, so the server never has to know the theme.
  return (
    <button onClick={toggle} aria-label={label} title={label} className="p-2 text-heading hover:text-secondary">
      <Moon className="size-5 dark:hidden" />
      <Sun className="hidden size-5 dark:block" />
    </button>
  );
}
