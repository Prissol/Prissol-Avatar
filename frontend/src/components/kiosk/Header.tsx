"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { ShoppingCart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/kiosk/ThemeToggle";
import { useCart } from "@/context/CartContext";
import { formatCurrency } from "@/lib/utils";

interface HeaderProps {
  onCartClick?: () => void;
}

export function Header({ onCartClick }: HeaderProps) {
  const { itemCount, totals } = useCart();

  return (
    <header className="safe-top sticky top-0 z-40 shrink-0 border-b border-kiosk bg-kiosk-header backdrop-blur-xl transition-colors duration-300">
      <div className="mx-auto flex h-[var(--kiosk-header-height)] max-w-[1800px] items-center justify-between gap-2 px-[var(--kiosk-page-x)] lg:gap-4 lg:px-8">
        {/* Logo */}
        <div className="flex min-w-0 max-w-[42%] items-center gap-2 sm:max-w-none sm:gap-3">
          <div className="relative flex h-9 w-[4.5rem] shrink-0 items-center justify-center lg:h-11 lg:w-[5.5rem]">
            <Image
              src="/images/prissol-logo.png"
              alt="Prissol"
              width={56}
              height={56}
              priority
              className="kiosk-logo h-full w-auto object-contain object-left"
            />
          </div>
          <div className="hidden min-w-0 sm:block">
            <p className="font-[family-name:var(--font-orbitron)] text-[10px] font-bold uppercase tracking-[0.28em] text-domino-red">
              Domino&apos;s Pizza
            </p>
            <p className="text-sm font-extrabold tracking-tight text-kiosk">
              Smart Kiosk
            </p>
          </div>
        </div>

        {/* Center */}
        <div className="min-w-0 flex-1 px-1 text-center">
          <h1 className="font-[family-name:var(--font-orbitron)] text-[clamp(0.625rem,2.8vw,1rem)] font-bold leading-tight tracking-[0.06em] text-kiosk lg:tracking-[0.12em]">
            <span className="lg:hidden">START ORDER</span>
            <span className="hidden lg:inline">WELCOME — START YOUR ORDER</span>
          </h1>
          <p className="mt-0.5 text-[clamp(0.625rem,2.5vw,0.75rem)] font-semibold text-domino-red lg:hidden">
            {formatCurrency(totals.grandTotal)}
          </p>
          <p className="mt-0.5 hidden text-[11px] font-medium uppercase tracking-wider text-kiosk-subtle lg:block">
            Browse menu or ask Order assistant
          </p>
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center justify-end gap-1.5 lg:min-w-[190px] lg:gap-3">
          <ThemeToggle />
          <div className="hidden rounded-xl border border-kiosk bg-kiosk-chip px-4 py-2 text-right shadow-kiosk-sm xl:block">
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-kiosk-subtle">
              Cart Total
            </p>
            <p className="text-lg font-extrabold leading-tight text-domino-red text-glow-red">
              {formatCurrency(totals.grandTotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={onCartClick}
            className="kiosk-touch relative rounded-lg lg:rounded-xl"
            aria-label="Open cart"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-domino-red to-domino-red-dark text-white shadow-[0_0_20px_rgba(227,24,55,0.35)] lg:h-11 lg:w-11 lg:rounded-xl">
              <ShoppingCart className="h-4 w-4 lg:h-5 lg:w-5" />
            </div>
            {itemCount > 0 && (
              <motion.div
                key={itemCount}
                initial={{ scale: 1.5 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 18 }}
                className="pointer-events-none absolute -right-1.5 -top-1.5 lg:-right-2 lg:-top-2"
              >
                <Badge className="flex h-4 w-4 items-center justify-center rounded-full border-2 border-[var(--kiosk-bg)] p-0 text-[9px] shadow-[0_0_10px_rgba(227,24,55,0.6)] lg:h-5 lg:w-5 lg:text-[10px]">
                  {itemCount}
                </Badge>
              </motion.div>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
