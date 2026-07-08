"use client";

import { motion } from "framer-motion";
import { Plus, Sparkles, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MenuItemImage } from "@/components/kiosk/MenuItemImage";
import { formatCurrency } from "@/lib/utils";
import type { Suggestion } from "@/types";

interface CheckoutModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suggestions: Suggestion[];
  onAddSuggestion: (item: Suggestion) => void;
  onContinue: () => void;
}

export function CheckoutModal({
  open,
  onOpenChange,
  suggestions,
  onAddSuggestion,
  onContinue,
}: CheckoutModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mx-4 max-h-[min(90dvh,90svh)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto border border-kiosk bg-kiosk-surface-solid text-kiosk shadow-kiosk sm:mx-auto">
        <DialogHeader className="items-center text-center">
          <div className="mb-2 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-domino-blue to-domino-red shadow-[0_0_30px_rgba(0,100,145,0.4)]">
            <Sparkles className="h-8 w-8 text-white" />
          </div>
          <DialogTitle className="font-[family-name:var(--font-orbitron)] tracking-wider text-kiosk">
            COMPLETE YOUR MEAL
          </DialogTitle>
          <DialogDescription className="font-medium text-kiosk-muted">
            Recommended additions based on your order
          </DialogDescription>
        </DialogHeader>

        {suggestions.length === 0 ? (
          <div className="py-8 text-center text-kiosk-muted">
            <p className="text-lg font-bold">Your order looks complete!</p>
            <p className="mt-1 text-sm">No additional suggestions at this time.</p>
          </div>
        ) : (
          <div className="grid gap-3.5 py-2">
            {suggestions.map((item, index) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <div className="flex overflow-hidden rounded-2xl border border-domino-blue/20 bg-black/40 transition-shadow hover:border-domino-red/30">
                  <div className="relative h-28 w-28 shrink-0 overflow-hidden sm:h-32 sm:w-32">
                    <MenuItemImage
                      src={item.image}
                      alt={item.name}
                      category={item.category}
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                    <div className="flex-1">
                      <h4 className="font-extrabold tracking-tight text-white">
                        {item.name}
                      </h4>
                      <p className="mt-0.5 flex items-center gap-1 text-[13px] font-semibold text-domino-blue-light">
                        <Star className="h-3 w-3 fill-domino-blue-light" />
                        {item.reason}
                      </p>
                      <p className="mt-1 text-lg font-extrabold text-domino-red">
                        {formatCurrency(item.price)}
                      </p>
                    </div>
                    <Button
                      onClick={() => onAddSuggestion(item)}
                      className="shrink-0 rounded-xl"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-3 pt-2 sm:flex-row">
          <Button
            variant="outline"
            size="lg"
            className="flex-1"
            onClick={onContinue}
          >
            Skip &amp; Continue
          </Button>
          <Button size="lg" className="flex-1" onClick={onContinue}>
            Confirm Order
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
