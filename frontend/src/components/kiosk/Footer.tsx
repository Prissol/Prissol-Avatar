"use client";

import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useCart } from "@/context/CartContext";
import { formatCurrency } from "@/lib/utils";

interface FooterProps {
  onCheckout: () => void;
  isLoading: boolean;
}

export function Footer({ onCheckout, isLoading }: FooterProps) {
  const { items, totals, itemCount } = useCart();
  const isDisabled = items.length === 0 || isLoading;

  return (
    <footer className="sticky bottom-0 z-40 border-t border-domino-blue/20 bg-black/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1800px] items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <div className="hidden sm:block">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
            {itemCount} item{itemCount !== 1 ? "s" : ""} in cart
          </p>
          <p className="text-2xl font-extrabold tracking-tight text-domino-red text-glow-red">
            {formatCurrency(totals.grandTotal)}
          </p>
        </div>

        <Button
          size="xl"
          className="relative w-full overflow-hidden border border-domino-red/30 sm:w-auto sm:min-w-[340px]"
          onClick={onCheckout}
          disabled={isDisabled}
        >
          {!isDisabled && (
            <span className="animate-shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
          )}
          {isLoading ? (
            <>
              <Spinner size="sm" className="border-white border-t-transparent" />
              Processing...
            </>
          ) : (
            <>
              <span className="font-[family-name:var(--font-orbitron)] text-sm tracking-wider">
                PROCEED TO CHECKOUT
              </span>
              <ArrowRight className="h-5 w-5" />
            </>
          )}
        </Button>
      </div>
    </footer>
  );
}
