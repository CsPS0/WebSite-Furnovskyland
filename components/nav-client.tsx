"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Globe, Menu, Moon, Sun, X } from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  /** Parts of the page that the menu can jump to; the id is the element's id on that page. */
  sections: { id: string; label: string }[];
  sectionsLabel: string;
};

function isActive(pathname: string, href: string) {
  // On Vercel the server sees /en/politika where the browser sees /en/politika/, so the final slash is ignored.
  const current = `${pathname.replace(/\/$/, "")}/`;
  // Home is /en/, every other page lives below it.
  return href.split("/").length <= 3 ? current === href : current.startsWith(href);
}

// usePathname() is request data, so it sits behind Suspense; the fallback is the same menu without the active marker.
function WithPathname({ children }: { children: (pathname: string) => ReactNode }) {
  return (
    <Suspense fallback={children("")}>
      <Pathname>{children}</Pathname>
    </Suspense>
  );
}

function Pathname({ children }: { children: (pathname: string) => ReactNode }) {
  return children(usePathname());
}

/** The row of pages. The current page is an ermine tab that runs into the header's edge; the arrow lists the page's parts. */
export function MainNav({ items }: { items: NavItem[] }) {
  return (
    <WithPathname>
      {(pathname) => items.map((item) => <MainNavItem key={item.href} item={item} active={isActive(pathname, item.href)} />)}
    </WithPathname>
  );
}

function MainNavItem({ item, active }: { item: NavItem; active: boolean }) {
  const id = `nav${item.href.replaceAll("/", "-")}`;
  const menu = useRef<HTMLDivElement>(null);
  return (
    <li
      style={{ anchorName: `--${id}` }}
      className={`relative -mb-0.5 flex border-b-2 ${active ? "border-ermine bg-ermine text-primary-dark [--color-focus:var(--color-secondary)]" : "border-transparent text-white hover:bg-white/10"}`}
    >
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`flex h-12 items-center px-2.5 font-semibold text-current -outline-offset-2 hover:text-current lg:px-3 ${item.sections.length > 0 ? "lg:pr-1" : ""}`}
      >
        {item.label}
      </Link>
      {item.sections.length > 0 && (
        <>
          <button
            popoverTarget={id}
            aria-label={item.sectionsLabel}
            className="hidden w-8 cursor-pointer items-center justify-center -outline-offset-2 lg:flex"
          >
            <ChevronDown className="size-4" />
          </button>
          <div
            id={id}
            ref={menu}
            popover="auto"
            onClick={(e) => (e.target as Element).closest("a") && menu.current?.hidePopover()}
            style={{ positionAnchor: `--${id}` }}
            // Without anchor positioning the browser centers the popover, which is still usable.
            className="min-w-56 overflow-hidden rounded-lg border border-border bg-surface p-0 py-1.5 shadow-lg [--color-focus:var(--color-secondary)] dark:[--color-focus:var(--color-accent)] supports-[position-area:bottom]:m-0 supports-[position-area:bottom]:mt-1 [position-area:bottom_span-right] [position-try-fallbacks:flip-inline]"
          >
            <ul>
              {item.sections.map((part) => (
                <li key={part.id}>
                  <Link href={`${item.href}#${part.id}`} className="block px-4 py-2 text-text -outline-offset-2 hover:bg-bg-alt hover:text-secondary">
                    {part.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </li>
  );
}

type MobileLabels = Record<"menu" | "main" | "closeMenu" | "language" | "theme", string>;

/** Full-screen menu for small screens. A modal <dialog>, so the keyboard and the scrolling stay inside it. */
export function MobileNav({
  items,
  locales,
  labels,
  children,
}: {
  items: NavItem[];
  locales: [string, string][];
  labels: MobileLabels;
  /** Login, or the user's own buttons. */
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        className="flex h-11 cursor-pointer items-center gap-2 rounded-lg px-2 font-semibold text-white hover:bg-white/10 sm:px-2.5 lg:hidden"
      >
        <Menu className="size-6" />
        {labels.menu}
      </button>
      <dialog
        ref={dialog}
        aria-label={labels.main}
        onClick={(e) => (e.target as Element).closest("a") && dialog.current?.close()}
        className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-primary-dark text-white [--color-focus:var(--color-accent)]"
      >
        <div className="page max-w-xl pb-10">
          <div className="flex h-15 items-center justify-between md:h-22">
            <span className="font-serif text-lg font-bold">{labels.menu}</span>
            <button onClick={() => dialog.current?.close()} aria-label={labels.closeMenu} className="-mr-2.5 cursor-pointer rounded-lg p-2.5 hover:bg-white/10">
              <X className="size-6" />
            </button>
          </div>
          <nav aria-label={labels.main}>
            <ul className="divide-y divide-white/15 border-y border-white/15">
              <WithPathname>
                {(pathname) => items.map((item) => <MobileNavItem key={item.href} item={item} active={isActive(pathname, item.href)} />)}
              </WithPathname>
            </ul>
          </nav>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 md:hidden">
            {children}
            <ThemeToggle label={labels.theme} />
          </div>
          <nav aria-label={labels.language} className="mt-4 flex flex-wrap gap-x-5 border-t border-white/15 pt-3 md:hidden">
            <WithPathname>
              {(pathname) => (
                <LanguageLinks
                  locales={locales}
                  pathname={pathname}
                  className="py-2.5 text-white underline-offset-4 hover:text-accent aria-[current=true]:font-bold aria-[current=true]:text-accent aria-[current=true]:underline"
                />
              )}
            </WithPathname>
          </nav>
        </div>
      </dialog>
    </>
  );
}

function MobileNavItem({ item, active }: { item: NavItem; active: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li>
      <div className="flex items-stretch">
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          className="flex flex-1 items-center gap-3 py-3 text-lg font-semibold text-white -outline-offset-2 hover:text-accent aria-[current=page]:text-accent"
        >
          {item.icon}
          {item.label}
        </Link>
        {item.sections.length > 0 && (
          <button
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={id}
            aria-label={item.sectionsLabel}
            className="flex w-13 cursor-pointer items-center justify-center -outline-offset-2 hover:bg-white/10"
          >
            <ChevronDown className={`size-5 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>
      <ul id={id} hidden={!open} className="pb-3 pl-7">
        {item.sections.map((part) => (
          <li key={part.id}>
            <Link href={`${item.href}#${part.id}`} className="block py-2 text-white/85 hover:text-accent">
              {part.label}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** Closes a popover menu after a client-side navigation. */
function HideOnNavigate({ id }: { id: string }) {
  const pathname = usePathname();
  useEffect(() => document.getElementById(id)?.hidePopover(), [id, pathname]);
  return null;
}

function LanguageLinks({ locales, pathname, className }: { locales: [string, string][]; pathname: string; className: string }) {
  const [, current, ...parts] = pathname.split("/");
  const rest = parts.join("/");
  return locales.map(([code, name]) => (
    <Link key={code} href={`/${code}/${rest}`} hrefLang={code} lang={code} aria-current={code === current ? "true" : undefined} className={className}>
      {name}
    </Link>
  ));
}

export function LanguageSwitcher({ locales, current, label }: { locales: [string, string][]; current: string; label: string }) {
  return (
    <>
      <button
        popoverTarget="language-menu"
        title={label}
        className="flex h-11 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-white [anchor-name:--lang] hover:bg-white/10"
      >
        <Globe className="size-4" />
        <span className="sr-only">{label}: </span>
        {current}
      </button>
      <Suspense>
        <HideOnNavigate id="language-menu" />
      </Suspense>
      <div
        id="language-menu"
        popover="auto"
        // Without anchor positioning the browser centers the popover, which is still usable.
        className="min-w-40 overflow-hidden supports-[position-area:bottom]:m-0 supports-[position-area:bottom]:mt-2 rounded-lg border border-border bg-surface p-0 shadow-lg [--color-focus:var(--color-secondary)] dark:[--color-focus:var(--color-accent)] [position-anchor:--lang] [position-area:bottom_span-left]"
      >
        <WithPathname>
          {(pathname) => (
            <LanguageLinks
              locales={locales}
              pathname={pathname}
              className="block border-b border-border px-4 py-3 text-text last:border-0 hover:bg-bg hover:text-secondary aria-[current=true]:font-bold"
            />
          )}
        </WithPathname>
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
    <button onClick={toggle} aria-label={label} title={label} className="flex size-11 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/10">
      <Moon className="size-5 dark:hidden" />
      <Sun className="hidden size-5 dark:block" />
    </button>
  );
}
