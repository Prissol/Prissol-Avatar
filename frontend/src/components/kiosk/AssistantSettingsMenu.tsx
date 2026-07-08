"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Languages, Settings2, UserRound } from "lucide-react";
import { AVATAR_GENDERS, AVATAR_UI, type AvatarGender } from "@/lib/avatar";
import { LANGUAGE_UI, type AssistantLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";

interface AssistantSettingsMenuProps {
  avatarGender: AvatarGender;
  languageMode: AssistantLanguage;
  languageEngaged: boolean;
  onAvatarChange: (gender: AvatarGender) => void;
  onLanguageChange: (lang: AssistantLanguage) => void;
  /** dropdown = header chip; panel = mic unlock overlay */
  variant?: "dropdown" | "panel";
  className?: string;
}

function SettingsBody({
  avatarGender,
  languageMode,
  languageEngaged,
  onAvatarChange,
  onLanguageChange,
  onSelect,
}: AssistantSettingsMenuProps & { onSelect?: () => void }) {
  return (
    <div className="space-y-3 p-1">
      <div>
        <p className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-kiosk-subtle">
          <UserRound className="h-3 w-3" aria-hidden />
          Avatar · آواز
        </p>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Avatar gender">
          {AVATAR_GENDERS.map((value) => {
            const active = avatarGender === value;
            const ui = AVATAR_UI[value];
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                title={ui.title}
                onClick={() => {
                  if (!active) onAvatarChange(value);
                  onSelect?.();
                }}
                className={cn(
                  "flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-[11px] font-semibold transition-colors",
                  active
                    ? value === "girl"
                      ? "border-domino-red/50 bg-domino-red/10 text-domino-red"
                      : "border-domino-blue/50 bg-domino-blue/10 text-domino-blue"
                    : "border-kiosk bg-kiosk-chip text-kiosk-muted hover:border-domino-blue/30"
                )}
              >
                <span>
                  {ui.label}
                  <span className="ml-1 text-[9px] font-normal text-kiosk-subtle">{ui.shortUr}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-kiosk-subtle">
          <Languages className="h-3 w-3" aria-hidden />
          Language · زبان
        </p>
        <div className="grid grid-cols-1 gap-1" role="group" aria-label="Assistant language">
          {(["en", "ur_roman", "ur_script"] as const).map((lang) => {
            const active = languageMode === lang;
            const ui = LANGUAGE_UI[lang];
            return (
              <button
                key={lang}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  // First visit / refresh: already-highlighted language must still engage
                  if (!languageEngaged || !active) onLanguageChange(lang);
                  onSelect?.();
                }}
                className={cn(
                  "flex items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors",
                  active
                    ? "border-domino-blue/50 bg-domino-blue/10 text-domino-blue"
                    : "border-kiosk bg-kiosk-chip text-kiosk-muted hover:border-domino-blue/30"
                )}
              >
                <span>
                  <span className="text-[11px] font-bold">{ui.short}</span>
                  <span className="ml-2 text-[10px] font-normal text-kiosk-subtle">{ui.title}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
              </button>
            );
          })}
        </div>
        {!languageEngaged && (
          <p className="mt-2 px-1 text-[10px] leading-snug text-domino-blue-light">
            Select a language — I&apos;ll greet you in your choice.
          </p>
        )}
      </div>
    </div>
  );
}

export function AssistantSettingsMenu({
  avatarGender,
  languageMode,
  languageEngaged,
  onAvatarChange,
  onLanguageChange,
  variant = "dropdown",
  className,
}: AssistantSettingsMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const langLabel = LANGUAGE_UI[languageMode].short;
  const avatarLabel = AVATAR_UI[avatarGender].label;

  useEffect(() => {
    if (!open || variant !== "dropdown") return;

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, variant]);

  if (variant === "panel") {
    return (
      <div
        className={cn(
          "relative z-10 w-full max-w-sm rounded-2xl border border-kiosk bg-kiosk-surface-solid p-3 shadow-kiosk-sm",
          className
        )}
      >
        <p className="mb-2 flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-kiosk-muted">
          <Settings2 className="h-3.5 w-3.5" aria-hidden />
          Voice &amp; language setup
        </p>
        <SettingsBody
          avatarGender={avatarGender}
          languageMode={languageMode}
          languageEngaged={languageEngaged}
          onAvatarChange={onAvatarChange}
          onLanguageChange={onLanguageChange}
        />
      </div>
    );
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          "flex max-w-[11rem] items-center gap-1.5 rounded-full border border-kiosk bg-kiosk-surface-solid py-1.5 pl-2.5 pr-2 shadow-kiosk-sm transition-colors hover:border-domino-blue/35 sm:max-w-none sm:pl-3",
          open && "border-domino-blue/40 ring-2 ring-domino-blue/15"
        )}
      >
        <Settings2 className="h-3.5 w-3.5 shrink-0 text-domino-blue-light" aria-hidden />
        <span className="min-w-0 truncate text-[10px] font-semibold text-kiosk sm:text-[11px]">
          <span className="text-kiosk-muted">Voice</span>{" "}
          <span className="text-domino-blue">{avatarLabel}</span>
          <span className="text-kiosk-subtle"> · </span>
          <span className="text-kiosk">{langLabel}</span>
        </span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-kiosk-subtle transition-transform",
            open && "rotate-180"
          )}
          aria-hidden
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+0.35rem)] z-[100] w-[min(17rem,calc(100vw-2rem))] rounded-xl border border-kiosk bg-kiosk-surface-solid p-2 shadow-[0_12px_40px_rgba(0,0,0,0.22)] backdrop-blur-md"
        >
          <SettingsBody
            avatarGender={avatarGender}
            languageMode={languageMode}
            languageEngaged={languageEngaged}
            onAvatarChange={onAvatarChange}
            onLanguageChange={onLanguageChange}
            onSelect={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
