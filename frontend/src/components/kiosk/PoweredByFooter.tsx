"use client";

import { Sparkles } from "lucide-react";

export function PoweredByFooter() {
  return (
    <footer
      className="shrink-0 border-t border-kiosk bg-kiosk-footer backdrop-blur-md transition-colors duration-300"
      aria-label="Powered by Prissol AI"
    >
      <div className="mx-auto flex max-w-[1800px] items-center justify-center gap-2 px-4 py-2 sm:py-2.5">
        <Sparkles className="h-3 w-3 text-domino-blue-light/60" aria-hidden />
        <p className="flex items-baseline gap-1.5 text-[10px] sm:text-[11px]">
          <span className="font-medium uppercase tracking-[0.22em] text-kiosk-subtle">
            Powered by
          </span>
          <span className="font-[family-name:var(--font-orbitron)] text-[11px] font-semibold uppercase tracking-[0.14em] sm:text-xs">
            <span className="bg-gradient-to-r from-domino-blue via-domino-blue-light to-domino-red bg-clip-text text-transparent">
              Prissol AI
            </span>
          </span>
        </p>
        <Sparkles className="h-3 w-3 text-domino-red/50" aria-hidden />
      </div>
    </footer>
  );
}
