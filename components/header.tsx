import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, Box, Drama, FileText, House, Landmark, Vote } from "lucide-react";
import { getDictionary, getLocale, localeNames, type Dictionary } from "@/lib/i18n";
import { fmt } from "@/lib/i18n-config";
import { LanguageSwitcher, MainNav, MobileNav, ThemeToggle, type NavItem } from "./nav-client";
import { UserMenu } from "./user-menu";
import banner from "@/public/IMG/banner.webp";

export async function getNavItems(): Promise<NavItem[]> {
  const [locale, { nav: t }] = [await getLocale(), await getDictionary()];
  const icon = "size-4 shrink-0";
  /** The parts of a page: the id on the page, and the key of its label where that is not the same word. */
  const parts = (...list: (keyof Dictionary["nav"]["sections"] | [string, keyof Dictionary["nav"]["sections"]])[]) =>
    list.map((part) => {
      const [id, key] = typeof part === "string" ? [part, part] : part;
      return { id, label: t.sections[key] };
    });
  const page = (path: string, label: string, image: NavItem["icon"], sections: NavItem["sections"] = []): NavItem => ({
    href: `/${locale}/${path}`,
    label,
    icon: image,
    sections,
    sectionsLabel: fmt(t.sectionsOf, { page: label }),
  });
  return [
    page("", t.home, <House className={icon} />),
    page("politika/", t.politics, <Landmark className={icon} />, parts("government", "assembly", "parties", "lawmaking", ["laws", "lawRegister"], "courts", "foreign", "structure")),
    page("szavazas/", t.votes, <Vote className={icon} />, parts("campaigns", ["role-privileges", "roles"])),
    page("tortenelem/", t.history, <BookOpen className={icon} />, parts("symbols", "foundation", "expansion", "reform", "geography", "districts")),
    page("minecraft/", t.minecraft, <Box className={icon} />, parts("server", "settlements", "buildings", "gallery")),
    page("kultura/", t.culture, <Drama className={icon} />, parts("holidays", "institutions", "calendar")),
    page("egyeb/", t.other, <FileText className={icon} />, parts("laws", "faq", "guides", "channels", "maps")),
  ];
}

/**
 * From 768px the coat of arms scrolls away and only the row of pages stays (the negative top is the height of the upper row).
 * Keyboard focus in the upper row brings it back, so the focused button is never out of sight.
 */
export async function Header() {
  const [locale, t, items] = [await getLocale(), await getDictionary(), await getNavItems()];
  const locales = Object.entries(localeNames);

  return (
    <header className="sticky top-0 z-50 bg-primary-dark text-white [--color-focus:var(--color-accent)] md:-top-22 md:has-[[data-masthead]_:focus-visible]:top-0">
      <div data-masthead className="page flex h-15 max-w-7xl items-center justify-between gap-2 sm:gap-4 md:h-22">
        <Link href={`/${locale}/`} className="flex min-w-0 items-center gap-2 text-white sm:gap-3 hover:text-white md:gap-4">
          <Image src={banner} alt="" sizes="96px" className="h-11 w-auto md:h-18" priority />
          <span className="min-w-0">
            <span className="block font-serif text-base leading-tight font-bold min-[360px]:text-lg md:text-2xl">Furnovskyland</span>
            <span className="hidden text-sm text-white/80 lg:block">{t.footer.copyright}</span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-1">
          <div className="hidden items-center gap-1 md:flex">
            <LanguageSwitcher locales={locales} current={localeNames[locale]} label={t.nav.language} />
            <ThemeToggle label={t.nav.theme} />
            <Suspense fallback={<span className="inline-block w-28" />}>
              <UserMenu />
            </Suspense>
          </div>
          <MobileNav items={items} locales={locales} labels={t.nav}>
            <Suspense>
              <UserMenu />
            </Suspense>
          </MobileNav>
        </div>
      </div>

      <nav aria-label={t.nav.main} className="hidden border-t border-white/15 md:block">
        <ul className="page flex max-w-7xl justify-between lg:justify-start lg:gap-1">
          <MainNav items={items} />
        </ul>
      </nav>
      <div className="ermine" aria-hidden />
    </header>
  );
}
