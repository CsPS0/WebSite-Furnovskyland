/** The site's own address, for absolute links. */
export function siteUrl() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.SITE_URL || (host ? `https://${host}` : "http://localhost:3000")).replace(/\/+$/, "");
}
