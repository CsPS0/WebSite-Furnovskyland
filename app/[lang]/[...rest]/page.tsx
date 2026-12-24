import { notFound } from "next/navigation";

// This page only ever shows "not found", so there is nothing to check for instant navigation.
export const instant = false;

export { generateMetadata } from "../not-found";

/** Any address below /en/ that isn't a page. Without this route Next.js shows its own bare 404, outside our layout. */
export default function UnknownPage() {
  notFound();
}
