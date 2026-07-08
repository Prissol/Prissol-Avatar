"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { CheckCircle2, Home, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PoweredByFooter } from "@/components/kiosk/PoweredByFooter";
import { useCart } from "@/context/CartContext";
import { formatCurrency } from "@/lib/utils";

export default function ConfirmationPage() {
  const router = useRouter();
  const { items, totals, clearCart } = useCart();

  useEffect(() => {
    if (items.length === 0) {
      router.replace("/");
    }
  }, [items.length, router]);

  const handleNewOrder = () => {
    clearCart();
    router.push("/");
  };

  if (items.length === 0) {
    return null;
  }

  const orderNumber = Math.floor(1000 + Math.random() * 9000);

  return (
    <div className="flex min-h-screen flex-col bg-kiosk-shell">
      <div className="flex flex-1 flex-col items-center justify-center p-4 sm:p-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-2xl"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
            className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-green-600 shadow-[0_12px_36px_rgba(16,185,129,0.4)]"
          >
            <CheckCircle2 className="h-14 w-14 text-white" />
          </motion.div>
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-gray-900">
            Order Confirmed!
          </h1>
          <p className="mt-2 font-medium text-gray-500">Thank you for your order</p>
          <div className="mt-4 rounded-2xl border border-domino-blue/15 bg-domino-blue/5 px-8 py-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-domino-blue">
              Order Number
            </p>
            <p className="text-3xl font-extrabold tracking-tight text-domino-blue">
              #{orderNumber}
            </p>
          </div>
        </div>

        <div className="mb-6 rounded-2xl border border-gray-100 bg-gray-50 p-4">
          <div className="mb-3 flex items-center gap-2 text-domino-red">
            <Receipt className="h-5 w-5" />
            <h2 className="font-bold">Order Summary</h2>
          </div>
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id} className="flex justify-between text-sm">
                <span className="text-gray-700">
                  {item.quantity}x {item.name}
                </span>
                <span className="font-semibold">
                  {formatCurrency(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-1 border-t border-gray-200 pt-3 text-sm">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span>{formatCurrency(totals.subtotal)}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Tax</span>
              <span>{formatCurrency(totals.tax)}</span>
            </div>
            <div className="flex justify-between text-lg font-bold text-gray-900">
              <span>Total Paid</span>
              <span className="text-domino-red">{formatCurrency(totals.grandTotal)}</span>
            </div>
          </div>
        </div>

        <p className="mb-6 text-center text-sm text-gray-500">
          Please proceed to the pickup counter. Your order will be ready shortly.
        </p>

        <Button size="lg" className="w-full" onClick={handleNewOrder}>
          <Home className="h-5 w-5" />
          Start New Order
        </Button>
      </motion.div>
      </div>
      <PoweredByFooter />
    </div>
  );
}
