"use client";

import { cn } from "@/lib/utils";
import type { CategoryId } from "@/types";

interface MenuCategoriesProps {
  categories: { id: CategoryId; name: string }[];
  activeCategory: CategoryId;
  onSelect: (id: CategoryId) => void;
  vertical?: boolean;
}

export function MenuCategories({
  categories,
  activeCategory,
  onSelect,
  vertical = false,
}: MenuCategoriesProps) {
  if (vertical) {
    return (
      <nav className="flex w-[140px] shrink-0 flex-col gap-0.5 border-r border-kiosk pr-4">
        {categories.map((category) => {
          const isActive = activeCategory === category.id;
          return (
            <button
              key={category.id}
              onClick={() => onSelect(category.id)}
              className={cn(
                "relative flex flex-col items-start rounded-xl px-3 py-3 text-left transition-all",
                isActive
                  ? "bg-kiosk-chip text-kiosk shadow-kiosk-sm"
                  : "text-kiosk-muted hover:bg-kiosk-chip/60 hover:text-domino-blue"
              )}
            >
              {isActive && (
                <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-gradient-to-b from-domino-blue to-domino-red shadow-[0_0_8px_rgba(227,24,55,0.5)]" />
              )}
              <span className="text-sm font-bold">{category.name}</span>
            </button>
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="flex gap-1.5 overflow-x-auto overscroll-x-contain pb-1 scrollbar-hide [scroll-snap-type:x_mandatory] sm:gap-2 lg:pb-3">
      {categories.map((category) => {
        const isActive = activeCategory === category.id;
        return (
          <button
            key={category.id}
            onClick={() => onSelect(category.id)}
            className={cn(
              "shrink-0 scroll-ml-1 scroll-snap-align-start rounded-full px-3 py-2 text-xs font-bold transition-all lg:rounded-none lg:px-4 lg:py-2 lg:text-sm",
              isActive
                ? "border border-domino-red/35 bg-domino-red/12 text-kiosk shadow-kiosk-sm sm:border-0 sm:border-b-2 sm:bg-transparent sm:border-domino-red sm:shadow-none"
                : "border border-kiosk bg-kiosk-chip text-kiosk-muted hover:border-domino-blue/30 hover:text-domino-blue sm:border-0 sm:bg-transparent"
            )}
          >
            {category.name}
          </button>
        );
      })}
    </nav>
  );
}
