"use client";

import { Plus, Star } from "lucide-react";
import { MenuItemImage } from "@/components/kiosk/MenuItemImage";
import { formatCurrency } from "@/lib/utils";
import type { MenuItem } from "@/types";

interface MenuItemRowProps {
  item: MenuItem;
  onAdd: (item: MenuItem) => void;
}

export function MenuItemRow({ item, onAdd }: MenuItemRowProps) {
  const isBestseller = (item.sales_count ?? 0) >= 300;

  return (
    <div className="kiosk-menu-row group flex items-center gap-[clamp(0.625rem,3vw,1rem)] border-b border-kiosk py-3 pr-1 lg:gap-4 lg:py-4 lg:pr-0">
      <div className="relative h-[clamp(3.5rem,14vw,4.5rem)] w-[clamp(3.5rem,14vw,4.5rem)] shrink-0 overflow-hidden rounded-xl shadow-kiosk-sm ring-1 ring-[var(--kiosk-border)]">
        <MenuItemImage src={item.image} alt={item.name} category={item.category} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <h3 className="text-[clamp(0.8125rem,3.5vw,0.875rem)] font-bold leading-snug text-kiosk lg:truncate">
            {item.name}
          </h3>
          {isBestseller && (
            <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-domino-red/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-domino-red">
              <Star className="h-2.5 w-2.5 fill-domino-red" />
              Best
            </span>
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-kiosk-muted sm:line-clamp-1 sm:text-xs">
          {item.description}
        </p>
        <p className="mt-1 text-sm font-extrabold text-domino-red">
          {formatCurrency(item.price)}
        </p>
      </div>

      <button
        type="button"
        onClick={() => onAdd(item)}
        className="kiosk-touch flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-domino-red/35 bg-domino-red/10 text-domino-red shadow-kiosk-sm transition-all active:scale-95 hover:bg-domino-red hover:text-white hover:shadow-[0_0_16px_rgba(227,24,55,0.4)]"
        aria-label={`Add ${item.name}`}
      >
        <Plus className="h-4 w-4 sm:h-5 sm:w-5" />
      </button>
    </div>
  );
}
