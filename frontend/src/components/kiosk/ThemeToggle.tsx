"use client";

import { Moon, Sun } from "lucide-react";
import { motion } from "framer-motion";
import { useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={cn(
        "kiosk-touch group relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border border-kiosk bg-kiosk-chip transition-all hover:border-domino-blue/40 hover:shadow-kiosk-sm lg:h-10 lg:w-10 lg:rounded-2xl",
        className
      )}
    >
      <motion.span
        key={theme}
        initial={{ rotate: -90, opacity: 0, scale: 0.5 }}
        animate={{ rotate: 0, opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 20 }}
        className="relative z-10"
      >
        {isDark ? (
          <Sun className="h-4 w-4 text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]" />
        ) : (
          <Moon className="h-4 w-4 text-domino-blue drop-shadow-[0_0_8px_rgba(0,100,145,0.35)]" />
        )}
      </motion.span>
      <span
        className={cn(
          "pointer-events-none absolute inset-0 opacity-0 transition-opacity group-hover:opacity-100",
          isDark
            ? "bg-gradient-to-br from-amber-500/15 to-domino-red/10"
            : "bg-gradient-to-br from-domino-blue/15 to-sky-200/30"
        )}
      />
    </button>
  );
}
