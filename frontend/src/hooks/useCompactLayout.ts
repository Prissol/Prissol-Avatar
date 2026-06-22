"use client";

import { useEffect, useState } from "react";

/** Matches Tailwind `lg` — phones & tablets portrait use compact tab layout */
const COMPACT_QUERY = "(max-width: 1023px)";

export function useCompactLayout(): boolean {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(COMPACT_QUERY);
    const update = () => setCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return compact;
}
