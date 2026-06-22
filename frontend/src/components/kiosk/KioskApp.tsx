"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, LayoutGrid, ShoppingCart } from "lucide-react";
import { AIAssistant } from "@/components/kiosk/AIAssistant";
import { CartPanel } from "@/components/kiosk/CartPanel";
import { CheckoutModal } from "@/components/kiosk/CheckoutModal";
import { Header } from "@/components/kiosk/Header";
import { MenuCategories } from "@/components/kiosk/MenuCategories";
import { MenuItemRow } from "@/components/kiosk/MenuItemRow";
import { Spinner } from "@/components/ui/spinner";
import { useCart } from "@/context/CartContext";
import { API_BASE, checkout, fetchMenu } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useCompactLayout } from "@/hooks/useCompactLayout";
import type { AIAction, CategoryId, MenuCategory, Suggestion } from "@/types";

type MobileTab = "menu" | "jarvis" | "cart";

export function KioskApp() {
  const router = useRouter();
  const { items, addItem, removeItem, itemCount } = useCart();

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [activeCategory, setActiveCategory] = useState<CategoryId>("pizzas");
  const [mobileTab, setMobileTab] = useState<MobileTab>("menu");
  const [isMenuLoading, setIsMenuLoading] = useState(true);
  const [isCheckoutLoading, setIsCheckoutLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [menuError, setMenuError] = useState<string | null>(null);
  const isCompact = useCompactLayout();

  useEffect(() => {
    fetchMenu()
      .then((data) => {
        setCategories(data.categories);
        if (data.categories.length > 0) {
          setActiveCategory(data.categories[0].id);
        }
      })
      .catch(() => setMenuError("Unable to load menu. Please check the server."))
      .finally(() => setIsMenuLoading(false));
  }, []);

  const activeItems =
    categories.find((c) => c.id === activeCategory)?.items ?? [];

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const menuRef = useRef<HTMLElement>(null);

  const handleCheckout = useCallback(async () => {
    const cart = itemsRef.current;
    if (cart.length === 0) return;

    setIsCheckoutLoading(true);
    try {
      const response = await checkout(cart);
      setSuggestions(response.suggestions);
      setModalOpen(true);
    } catch {
      setSuggestions([]);
      setModalOpen(true);
    } finally {
      setIsCheckoutLoading(false);
    }
  }, []);

  const handleAIAction = useCallback(
    (action: AIAction) => {
      switch (action.type) {
        case "show_category":
          setActiveCategory(action.category);
          if (isCompact) setMobileTab("menu");
          menuRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          break;
        case "add_to_cart":
          for (let i = 0; i < action.quantity; i++) {
            addItem(action.item, { size: action.size });
          }
          break;
        case "add_multiple_to_cart":
          for (const entry of action.items) {
            for (let i = 0; i < entry.quantity; i++) {
              addItem(entry.item, { size: entry.size });
            }
          }
          break;
        case "remove_from_cart":
          removeItem(action.item_id);
          break;
        case "stop_speaking":
          break;
        case "checkout":
          handleCheckout();
          break;
      }
      if (isCompact) {
        if (action.type === "checkout") setMobileTab("cart");
        else if (
          action.type === "add_to_cart" ||
          action.type === "add_multiple_to_cart" ||
          action.type === "remove_from_cart"
        ) {
          setMobileTab("cart");
        }
      }
    },
    [addItem, removeItem, handleCheckout, isCompact]
  );

  const handleContinue = useCallback(() => {
    setModalOpen(false);
    router.push("/confirmation");
  }, [router]);

  if (isMenuLoading) {
    return (
      <div className="jarvis-grid flex min-h-screen flex-col items-center justify-center gap-4 bg-[#050508]">
        <Spinner size="lg" className="border-domino-blue border-t-domino-red" />
        <p className="font-[family-name:var(--font-orbitron)] text-sm font-bold tracking-widest text-domino-blue-light">
          LOADING MENU...
        </p>
      </div>
    );
  }

  if (menuError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#050508] p-8 text-center">
        <span className="text-5xl">⚠️</span>
        <p className="text-xl font-bold text-white">{menuError}</p>
        <p className="text-slate-500">
          Make sure the backend is running at {API_BASE}
        </p>
      </div>
    );
  }

  return (
    <div className="kiosk-shell jarvis-grid flex h-[100dvh] flex-col overflow-hidden bg-[#050508]">
      <Header onCartClick={isCompact ? () => setMobileTab("cart") : undefined} />

      <main className="mx-auto grid h-full w-full max-w-[1800px] flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_360px_minmax(0,300px)]">
        {/* LEFT — Menu */}
        <section
          ref={menuRef}
          className={cn(
            "relative z-10 flex min-h-0 flex-col overflow-hidden border-domino-blue/10 py-3 lg:border-r",
            "px-[var(--kiosk-page-x)]",
            mobileTab !== "menu" && "hidden lg:flex"
          )}
        >
          <div className="mb-3 shrink-0 lg:mb-4">
            <h2 className="font-[family-name:var(--font-orbitron)] text-xs font-bold uppercase tracking-[0.2em] text-domino-blue-light">
              Menu
            </h2>
          </div>

          {/* Mobile: horizontal category tabs */}
          <div className="mb-3 shrink-0 lg:hidden">
            <MenuCategories
              categories={categories.map((c) => ({ id: c.id, name: c.name }))}
              activeCategory={activeCategory}
              onSelect={setActiveCategory}
            />
          </div>

          <div className="flex min-h-0 flex-1 gap-0">
            {/* Desktop: vertical sidebar */}
            <div className="hidden lg:block">
              <MenuCategories
                categories={categories.map((c) => ({ id: c.id, name: c.name }))}
                activeCategory={activeCategory}
                onSelect={setActiveCategory}
                vertical
              />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:pl-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeCategory}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  {activeItems.map((item) => (
                    <MenuItemRow key={item.id} item={item} onAdd={addItem} />
                  ))}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* CENTER — JARVIS */}
        <section
          className={cn(
            "relative z-0 flex min-h-0 flex-col overflow-hidden border-domino-blue/10 lg:border-r",
            mobileTab !== "jarvis" && "hidden lg:flex"
          )}
        >
          <AIAssistant onAction={handleAIAction} />
        </section>

        {/* RIGHT — Cart */}
        <section
          className={cn(
            "flex min-h-0 flex-col overflow-hidden",
            mobileTab !== "cart" && "hidden lg:flex"
          )}
        >
          <CartPanel onCheckout={handleCheckout} isLoading={isCheckoutLoading} />
        </section>
      </main>

      {/* Mobile bottom navigation */}
      <nav className="safe-bottom flex shrink-0 border-t border-domino-blue/20 bg-black/95 backdrop-blur-xl lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab("menu")}
          className={cn(
            "kiosk-nav-btn relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[clamp(0.5625rem,2.5vw,0.6875rem)] font-bold uppercase tracking-wider transition-colors",
            mobileTab === "menu" ? "text-domino-blue-light" : "text-slate-500"
          )}
        >
          {mobileTab === "menu" && (
            <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-gradient-to-r from-domino-blue to-domino-red" />
          )}
          <LayoutGrid className="h-5 w-5" />
          Menu
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("jarvis")}
          className={cn(
            "kiosk-nav-btn relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[clamp(0.5625rem,2.5vw,0.6875rem)] font-bold uppercase tracking-wider transition-colors",
            mobileTab === "jarvis" ? "text-domino-blue-light" : "text-slate-500"
          )}
        >
          {mobileTab === "jarvis" && (
            <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-gradient-to-r from-domino-blue to-domino-red" />
          )}
          <Bot className="h-5 w-5" />
          JARVIS
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("cart")}
          className={cn(
            "kiosk-nav-btn relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[clamp(0.5625rem,2.5vw,0.6875rem)] font-bold uppercase tracking-wider transition-colors",
            mobileTab === "cart" ? "text-domino-blue-light" : "text-slate-500"
          )}
        >
          {mobileTab === "cart" && (
            <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-gradient-to-r from-domino-blue to-domino-red" />
          )}
          <ShoppingCart className="h-5 w-5" />
          Cart
          {itemCount > 0 && (
            <span className="absolute right-[calc(50%-22px)] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-domino-red px-1 text-[9px] font-bold text-white">
              {itemCount}
            </span>
          )}
        </button>
      </nav>

      <CheckoutModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        suggestions={suggestions}
        onAddSuggestion={addItem}
        onContinue={handleContinue}
      />
    </div>
  );
}
