import Link from "next/link";
import { LogOut, Shield } from "lucide-react";
import { getDictionary, getLocale } from "@/lib/i18n";
import { getSessionUser } from "@/lib/session";
import { avatarUrl, getMember, isAdmin } from "@/lib/discord";
import { logout } from "@/app/actions/auth";
import { DiscordIcon } from "./icons";
import { LoginLink } from "./login-link";

export async function UserMenu() {
  const [user, t, locale] = [await getSessionUser(), await getDictionary(), await getLocale()];

  if (!user) {
    return (
      <LoginLink className="btn ml-1 border border-white/40 px-4 py-2 text-sm text-white hover:border-white hover:bg-white hover:text-primary-dark max-md:ml-0">
        <DiscordIcon className="size-4" />
        {t.nav.login}
      </LoginLink>
    );
  }

  const admin = isAdmin(await getMember(user.id).catch(() => null));
  return (
    <div className="flex items-center gap-1">
      {admin && (
        <Link href={`/${locale}/admin/`} title={t.nav.admin} className="flex size-11 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/10 hover:text-white">
          <Shield className="size-5" />
          <span className="sr-only">{t.nav.admin}</span>
        </Link>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny Discord avatar, not worth image optimization */}
      <img src={avatarUrl(user.id, user.avatar)} alt={user.name} title={user.name} className="size-8 rounded-full" />
      <form action={logout}>
        <button title={t.nav.logout} className="flex size-11 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/10 hover:text-white">
          <LogOut className="size-5" />
          <span className="sr-only">{t.nav.logout}</span>
        </button>
      </form>
    </div>
  );
}
