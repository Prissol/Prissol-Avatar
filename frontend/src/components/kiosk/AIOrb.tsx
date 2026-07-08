"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AVATAR_UI,
  markAvatarSrcFailed,
  preloadAvatarImages,
  primaryAvatarSrc,
  rememberAvatarSrc,
  type AvatarGender,
} from "@/lib/avatar";
import { cn } from "@/lib/utils";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

interface AIOrbProps {
  state: OrbState;
  size?: "default" | "large";
  gender?: AvatarGender;
}

const STATE_GLOW: Record<OrbState, string> = {
  idle: "0 0 28px rgba(14,165,233,0.28), 0 0 56px rgba(0,100,145,0.14)",
  listening: "0 0 36px rgba(14,165,233,0.45), 0 0 64px rgba(227,24,55,0.18)",
  thinking: "0 0 34px rgba(227,24,55,0.32), 0 0 60px rgba(14,165,233,0.2)",
  speaking: "0 0 42px rgba(227,24,55,0.42), 0 0 72px rgba(14,165,233,0.22)",
};

function AvatarImage({ gender, state }: { gender: AvatarGender; state: OrbState }) {
  const [src, setSrc] = useState(() => primaryAvatarSrc(gender));
  const isActive = state === "speaking" || state === "listening";
  const alt = useMemo(() => `${AVATAR_UI[gender].label} order assistant`, [gender]);

  useEffect(() => {
    setSrc(primaryAvatarSrc(gender));
  }, [gender]);

  useEffect(() => {
    preloadAvatarImages();
  }, []);

  return (
    <motion.div
      className="relative h-full w-full overflow-hidden rounded-full bg-gradient-to-b from-domino-blue/10 to-domino-red/10"
      animate={
        state === "speaking"
          ? { y: [0, -5, 0, -3, 0], scale: [1, 1.04, 1, 1.03, 1] }
          : state === "listening"
            ? { y: [0, -2, 0], scale: [1, 1.02, 1] }
            : state === "thinking"
              ? { x: [0, -2, 2, 0], scale: [1, 1.01, 1] }
              : { y: [0, -3, 0], scale: 1 }
      }
      transition={{
        duration: state === "speaking" ? 0.55 : state === "thinking" ? 1.4 : 2.4,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    >
      <Image
        key={`${gender}:${src}`}
        src={src}
        alt={alt}
        fill
        priority
        sizes="(max-width: 768px) 40vw, 200px"
        className={cn(
          "object-cover object-top transition-[filter] duration-300",
          isActive && "avatar-speaking-glow"
        )}
        onLoadingComplete={() => rememberAvatarSrc(gender, src)}
        onError={() => {
          const next = markAvatarSrcFailed(gender, src);
          if (next !== src) setSrc(next);
        }}
      />

      {state === "speaking" && (
        <>
          <motion.span
            className="pointer-events-none absolute inset-x-[18%] bottom-[8%] h-[10%] rounded-full bg-domino-blue/25 blur-md"
            animate={{ scaleX: [0.7, 1.15, 0.85, 1.05, 0.7], opacity: [0.35, 0.75, 0.5, 0.8, 0.35] }}
            transition={{ duration: 0.45, repeat: Infinity, ease: "easeInOut" }}
            aria-hidden
          />
          <motion.span
            className="pointer-events-none absolute -inset-[6%] rounded-full border border-domino-red/35"
            animate={{ scale: [1, 1.06, 1], opacity: [0.25, 0.55, 0.25] }}
            transition={{ duration: 0.8, repeat: Infinity, ease: "easeInOut" }}
            aria-hidden
          />
        </>
      )}

      {state === "listening" && (
        <motion.span
          className="pointer-events-none absolute -inset-[4%] rounded-full border-2 border-domino-blue/40"
          animate={{ scale: [1, 1.05, 1], opacity: [0.35, 0.7, 0.35] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          aria-hidden
        />
      )}
    </motion.div>
  );
}

export function AIOrb({ state, size = "large", gender = "boy" }: AIOrbProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState(size === "large" ? 200 : 160);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setDim(Math.round(w));
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className={cn(
        "pointer-events-none relative isolate shrink-0 select-none overflow-hidden",
        size === "large" ? "kiosk-orb-size" : "h-[12.5rem] w-[12.5rem]"
      )}
    >
      <motion.div
        className="absolute inset-[4%] overflow-hidden rounded-full"
        style={{ boxShadow: STATE_GLOW[state] }}
        animate={{
          scale:
            state === "speaking"
              ? [1, 1.02, 1]
              : state === "listening"
                ? [1, 1.015, 1]
                : 1,
        }}
        transition={{ duration: state === "speaking" ? 0.5 : 2, repeat: Infinity, ease: "easeInOut" }}
      >
        <AvatarImage gender={gender} state={state} />
      </motion.div>

      <svg
        width={dim}
        height={dim}
        viewBox={`0 0 ${dim} ${dim}`}
        className="pointer-events-none absolute inset-0"
        aria-hidden
      >
        <circle
          cx={dim / 2}
          cy={dim / 2}
          r={dim / 2 - 6}
          fill="none"
          stroke="rgba(0,100,145,0.22)"
          strokeWidth="1"
          strokeDasharray="4 8"
        />
      </svg>
    </div>
  );
}
