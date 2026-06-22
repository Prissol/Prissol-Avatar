"use client";

import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

interface AIOrbProps {
  state: OrbState;
  size?: "default" | "large";
}

const VIDEO_SRC = "/videos/jarvis-globe.mp4";

const BLUE = "rgba(14, 165, 233, 0.55)";
const BLUE_DIM = "rgba(0, 100, 145, 0.35)";
const RED = "rgba(227, 24, 55, 0.65)";
const RED_DIM = "rgba(227, 24, 55, 0.3)";

const STATE_GLOW: Record<OrbState, string> = {
  idle: "0 0 40px rgba(14,165,233,0.35), 0 0 80px rgba(0,100,145,0.2)",
  listening: "0 0 55px rgba(14,165,233,0.6), 0 0 100px rgba(227,24,55,0.25)",
  thinking: "0 0 50px rgba(227,24,55,0.45), 0 0 90px rgba(14,165,233,0.3)",
  speaking: "0 0 60px rgba(227,24,55,0.55), 0 0 110px rgba(227,24,55,0.2)",
};

const STATE_FILTER: Record<OrbState, string> = {
  idle: "saturate(1.45) brightness(1.08) contrast(1.05)",
  listening: "saturate(1.75) brightness(1.22) contrast(1.1)",
  thinking: "saturate(1.25) brightness(0.92) contrast(1.15) hue-rotate(12deg)",
  speaking: "saturate(1.6) brightness(1.12) contrast(1.08) hue-rotate(-8deg)",
};

function HudOverlay({ dim, state }: { dim: number; state: OrbState }) {
  const cx = dim / 2;
  const cy = dim / 2;
  const r = dim / 2 - 10;

  return (
    <svg
      width={dim}
      height={dim}
      viewBox={`0 0 ${dim} ${dim}`}
      className="pointer-events-none absolute inset-0 overflow-visible"
      aria-hidden
    >
      {/* Corner brackets */}
      {[
        [8, 8, 1, 1],
        [dim - 8, 8, -1, 1],
        [8, dim - 8, 1, -1],
        [dim - 8, dim - 8, -1, -1],
      ].map(([x, y, dx, dy], i) => (
        <g key={i} stroke={BLUE} strokeWidth="0.6" opacity="0.55">
          <line x1={x} y1={y} x2={x + dx * 14} y2={y} />
          <line x1={x} y1={y} x2={x} y2={y + dy * 14} />
        </g>
      ))}

      {/* Outer rotating tick ring */}
      <g
        className="animate-hud-spin origin-center"
        style={{ transformOrigin: `${cx}px ${cy}px` }}
      >
        <circle
          cx={cx}
          cy={cy}
          r={r + 2}
          fill="none"
          stroke={BLUE_DIM}
          strokeWidth="0.5"
          strokeDasharray="2 6"
        />
        {Array.from({ length: 24 }).map((_, i) => {
          const a = (i * 360) / 24;
          const rad = (a * Math.PI) / 180;
          const x1 = cx + Math.cos(rad) * r;
          const y1 = cy + Math.sin(rad) * r;
          const x2 = cx + Math.cos(rad) * (r + (i % 3 === 0 ? 8 : 5));
          const y2 = cy + Math.sin(rad) * (r + (i % 3 === 0 ? 8 : 5));
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={i % 3 === 0 ? RED : BLUE_DIM}
              strokeWidth={i % 3 === 0 ? 0.7 : 0.35}
              opacity={0.65}
            />
          );
        })}
      </g>

      {/* Crosshairs */}
      <line x1={cx} y1={cy - r - 6} x2={cx} y2={cy + r + 6} stroke={BLUE_DIM} strokeWidth="0.3" opacity="0.35" />
      <line x1={cx - r - 6} y1={cy} x2={cx + r + 6} y2={cy} stroke={BLUE_DIM} strokeWidth="0.3" opacity="0.35" />

      {/* Bottom telemetry */}
      <text
        x={dim * 0.16}
        y={dim - 5}
        fill={BLUE}
        opacity="0.5"
        fontSize="5"
        fontFamily="monospace"
        letterSpacing="1"
      >
        VRI 02336 · SYS OK
      </text>

      {state === "listening" && (
        <motion.path
          d={`M ${cx - r * 0.65} ${cy} A ${r * 0.65} ${r * 0.65} 0 0 1 ${cx + r * 0.65} ${cy}`}
          fill="none"
          stroke={RED}
          strokeWidth="1"
          opacity={0.75}
          animate={{ opacity: [0.3, 0.95, 0.3] }}
          transition={{ duration: 1.4, repeat: Infinity }}
        />
      )}
    </svg>
  );
}

/** SVG fallback if stock video fails to load */
function WireframeFallback({ dim, state }: { dim: number; state: OrbState }) {
  const r = dim / 2 - 12;
  const cx = dim / 2;
  const cy = dim / 2;
  const pulseSpeed = state === "listening" ? 1.2 : state === "thinking" ? 0.8 : 2;

  return (
    <svg width={dim} height={dim} viewBox={`0 0 ${dim} ${dim}`} className="absolute inset-0">
      <defs>
        <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(14,165,233,0.9)" />
          <stop offset="35%" stopColor="rgba(227,24,55,0.5)" />
          <stop offset="100%" stopColor="rgba(0,100,145,0)" />
        </radialGradient>
      </defs>
      <g className="animate-hud-spin-reverse" style={{ transformOrigin: `${cx}px ${cy}px` }}>
        {Array.from({ length: 8 }).map((_, i) => {
          const angle = (i / 8) * Math.PI;
          const rx = r * 0.9 * Math.abs(Math.cos(angle)) + r * 0.1;
          return (
            <ellipse
              key={i}
              cx={cx}
              cy={cy}
              rx={Math.max(4, rx)}
              ry={r * 0.9}
              fill="none"
              stroke={i % 2 === 0 ? RED_DIM : BLUE_DIM}
              strokeWidth={0.4}
              transform={`rotate(${(i / 8) * 180} ${cx} ${cy})`}
            />
          );
        })}
      </g>
      <motion.circle
        cx={cx}
        cy={cy}
        r={r * 0.12}
        fill="url(#coreGlow)"
        animate={{
          r: state === "listening" ? [r * 0.1, r * 0.16, r * 0.1] : [r * 0.08, r * 0.12, r * 0.08],
          opacity: state === "idle" ? [0.6, 0.85, 0.6] : [0.8, 1, 0.8],
        }}
        transition={{ duration: pulseSpeed, repeat: Infinity, ease: "easeInOut" }}
      />
    </svg>
  );
}

export function AIOrb({ state, size = "large" }: AIOrbProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState(size === "large" ? 260 : 200);
  const [videoOk, setVideoOk] = useState(true);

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

  const pulseSpeed = state === "listening" ? 1.2 : state === "thinking" ? 0.8 : 2;

  return (
    <div
      ref={containerRef}
      className={cn(
        "pointer-events-none relative select-none",
        size === "large" ? "kiosk-orb-size" : "h-[12.5rem] w-[12.5rem]"
      )}
    >
      <motion.div
        className="absolute inset-[10%] overflow-hidden rounded-full"
        style={{ boxShadow: STATE_GLOW[state] }}
        animate={{
          scale:
            state === "listening"
              ? [1, 1.04, 1]
              : state === "speaking"
                ? [1, 1.025, 1]
                : [1, 1.015, 1],
        }}
        transition={{ duration: pulseSpeed, repeat: Infinity, ease: "easeInOut" }}
      >
        {videoOk ? (
          <video
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            src={VIDEO_SRC}
            onError={() => setVideoOk(false)}
            className="jarvis-hud-video absolute inset-0 h-full w-full object-cover"
            style={{ filter: STATE_FILTER[state] }}
          />
        ) : (
          <WireframeFallback dim={Math.round(dim * 0.8)} state={state} />
        )}
      </motion.div>

      <HudOverlay dim={dim} state={state} />
    </div>
  );
}
