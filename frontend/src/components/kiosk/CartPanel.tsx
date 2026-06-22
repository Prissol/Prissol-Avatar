"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Gift, Minus, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MenuItemImage } from "@/components/kiosk/MenuItemImage";
import { Spinner } from "@/components/ui/spinner";
import { useCart } from "@/context/CartContext";
import { formatCurrency } from "@/lib/utils";

interface CartPanelProps {
  onCheckout: () => void;
  isLoading: boolean;
}

export function CartPanel({ onCheckout, isLoading }: CartPanelProps) {
  const { items, totals, removeItem, updateQuantity, clearCart } = useCart();
  const isDisabled = items.length === 0 || isLoading;

  return (
    <aside className="flex h-full flex-col">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-domino-blue/15 px-[var(--kiosk-page-x)] py-3 lg:px-5 lg:py-4">
        <div className="flex items-center gap-2.5">
          <ShoppingCart className="h-4 w-4 text-domino-blue-light" />
          <h2 className="font-[family-name:var(--font-orbitron)] text-xs font-bold tracking-[0.15em] text-white">
            YOUR CART
          </h2>
          {items.length > 0 && (
            <span className="rounded-full bg-domino-red px-1.5 py-0.5 text-[10px] font-bold text-white">
              {items.length}
            </span>
          )}
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={clearCart}
            className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600 hover:text-domino-red"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>

      {/* Items — flat list, no card boxes */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-[var(--kiosk-page-x)] lg:px-5">
        {items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-16 text-center">
            <ShoppingCart className="mb-3 h-10 w-10 text-domino-blue/20" />
            <p className="text-sm font-semibold text-slate-500">No items yet</p>
            <p className="mt-1 text-xs text-slate-600">
              Browse menu or ask JARVIS
            </p>
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            {items.map((item) => (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex gap-3 border-b border-domino-blue/10 py-4"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md">
                  {item.image ? (
                    <MenuItemImage
                      src={item.image}
                      alt={item.name}
                      category={item.category}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-black/40 text-xl">
                      {item.category === "pizzas" ? "🍕" : item.category === "drinks" ? "🥤" : item.category === "desserts" ? "🍰" : "🍟"}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{item.name}</p>
                      <p className="text-[11px] text-slate-500">{formatCurrency(item.price)}</p>
                      {item.size && (
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-domino-blue-light">
                          {item.size} size
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="shrink-0 text-slate-600 hover:text-domino-red"
                      aria-label={`Remove ${item.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                        disabled={item.quantity <= 1}
                        className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:text-white disabled:opacity-30"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-4 text-center text-xs font-bold text-white">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                        className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:text-white"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="text-sm font-extrabold text-domino-red">
                      {formatCurrency(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>

      {/* Summary + Checkout */}
      <div className="shrink-0 border-t border-domino-blue/15 px-[var(--kiosk-page-x)] py-4 lg:px-5">
        <div className="space-y-2 text-xs">
          <div className="flex justify-between text-slate-500">
            <span>Subtotal</span>
            <span>{formatCurrency(totals.subtotal)}</span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>Tax (8%)</span>
            <span>{formatCurrency(totals.tax)}</span>
          </div>
          <div className="flex items-baseline justify-between border-t border-domino-blue/10 pt-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Total
            </span>
            <span className="text-xl font-extrabold text-domino-red sm:text-lg">
              {formatCurrency(totals.grandTotal)}
            </span>
          </div>
        </div>

        {items.length > 0 && (
          <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-500">
            <Gift className="h-3.5 w-3.5 text-domino-blue-light" />
            Add a drink to complete your meal!
          </div>
        )}

        <Button
          size="lg"
          className="relative mt-4 w-full overflow-hidden pb-1"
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
              <span className="font-[family-name:var(--font-orbitron)] text-xs tracking-wider">
                PROCEED TO CHECKOUT
              </span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </div>
    </aside>
  );
}
