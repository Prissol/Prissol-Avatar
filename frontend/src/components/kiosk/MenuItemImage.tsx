"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { CategoryId } from "@/types";

const FALLBACK_EMOJI: Record<CategoryId, string> = {
  pizzas: "🍕",
  sides: "🍟",
  drinks: "🥤",
  desserts: "🍰",
};

interface MenuItemImageProps {
  src: string;
  alt: string;
  category: CategoryId;
  className?: string;
}

export function MenuItemImage({
  src,
  alt,
  category,
  className,
}: MenuItemImageProps) {
  const [error, setError] = useState(false);

  if (error || !src) {
    return (
      <div
        className={cn(
          "flex h-full w-full items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200",
          className
        )}
      >
        <span className="text-6xl">{FALLBACK_EMOJI[category]}</span>
      </div>
    );
  }

  const imageSrc = src.includes("?") ? `${src}&v=6` : `${src}?v=6`;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imageSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={cn(
        "h-full w-full object-cover transition-transform duration-500 group-hover:scale-110",
        className
      )}
      onError={() => setError(true)}
    />
  );
}
