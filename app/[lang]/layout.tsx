import type { Metadata, Viewport } from "next";
import { Inter, Merriweather } from "next/font/google";
import { Suspense, ViewTransition } from "react";
import { Analytics } from "@vercel/analytics/next";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { LoginNotice } from "@/components/login-notice";
import { getDictionary, getLocale, locales } from "@/lib/i18n";
import { siteUrl } from "@/lib/site-url";
import "../globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "latin-ext"] });
const merriweather = Merriweather({ variable: "--font-merriweather", subsets: ["latin", "latin-ext"], weight: ["400", "700"] });

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return {
    metadataBase: new URL(siteUrl()),
    title: { template: "%s | Furnovskyland", default: "Furnovskyland" },
    description: t.intro.description.replace(/<[^>]+>/g, ""),
    manifest: "/manifest.json",
    openGraph: { type: "website", siteName: "Furnovskyland", images: ["/IMG/banner.webp"] },
  };
}

export const viewport: Viewport = { themeColor: "#3d0812" };

// Runs before first paint so dark mode never flashes light.
const themeScript = `try{var t=localStorage.getItem("theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const t = await getDictionary();
  return (
    <html lang={await getLocale()} className={`${inter.variable} ${merriweather.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="skip-link">
          {t.nav.skip}
        </a>
        <Header />
        <Suspense>
          <LoginNotice text={t.auth.loginError} />
        </Suspense>
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          <ViewTransition>{children}</ViewTransition>
        </main>
        <Footer />
        <Analytics />
      </body>
    </html>
  );
}
