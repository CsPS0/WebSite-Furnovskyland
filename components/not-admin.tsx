import { getDictionary } from "@/lib/i18n";
import { getSessionUser } from "@/lib/session";
import { DiscordIcon } from "./icons";
import { LoginLink } from "./login-link";

export async function NotAdmin() {
  const [t, user] = [await getDictionary(), await getSessionUser()];
  return (
    <div className="card space-y-5 text-center">
      <h1 className="text-3xl font-bold">{t.admin.title}</h1>
      <p className="text-muted">{t.admin.notAdmin}</p>
      {!user && (
        <LoginLink className="btn-primary">
          <DiscordIcon className="size-5" /> {t.nav.login}
        </LoginLink>
      )}
    </div>
  );
}
