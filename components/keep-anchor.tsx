"use client";

import { useEffect, useRef } from "react";

/**
 * Goes after content that loads late. That content pushes the page down, so a link to a part below it
 * (/szavazas/#campaigns) would end up in the wrong place; this scrolls to the part again, once.
 */
export function KeepAnchor() {
  // The ref outlives a hidden page (React Activity), so going back to the page doesn't scroll again.
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const id = location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
  return null;
}
