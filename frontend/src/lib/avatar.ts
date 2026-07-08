export type AvatarGender = "girl" | "boy";

export const AVATAR_STORAGE_KEY = "kiosk.avatarGender";
export const DEFAULT_AVATAR_GENDER: AvatarGender = "boy";

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp"] as const;

/** Ordered fallback paths — first hit wins; resolved results are cached. */
export const AVATAR_IMAGE_CANDIDATES: Record<AvatarGender, string[]> = {
  girl: IMAGE_EXTENSIONS.map((ext) => `/girl.${ext}`),
  boy: IMAGE_EXTENSIONS.map((ext) => `/boy.${ext}`),
};

export const AVATAR_UI: Record<
  AvatarGender,
  { label: string; title: string; shortUr: string }
> = {
  girl: { label: "Girl", title: "Female voice & avatar", shortUr: "لڑکی" },
  boy: { label: "Boy", title: "Male voice & avatar", shortUr: "لڑکا" },
};

export const AVATAR_GENDERS = ["boy", "girl"] as const satisfies readonly AvatarGender[];

const resolvedSrcCache: Partial<Record<AvatarGender, string>> = {};
const resolving = new Set<AvatarGender>();

export function isAvatarGender(value: unknown): value is AvatarGender {
  return value === "girl" || value === "boy";
}

export function normalizeAvatarGender(value: unknown): AvatarGender {
  return isAvatarGender(value) ? value : DEFAULT_AVATAR_GENDER;
}

export function loadStoredAvatarGender(): AvatarGender | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem(AVATAR_STORAGE_KEY);
    return isAvatarGender(stored) ? stored : null;
  } catch {
    return null;
  }
}

/** Sync init for useState — avoids a flash of the wrong gender after hydration. */
export function getInitialAvatarGender(): AvatarGender {
  return loadStoredAvatarGender() ?? DEFAULT_AVATAR_GENDER;
}

export function saveStoredAvatarGender(gender: AvatarGender): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(AVATAR_STORAGE_KEY, gender);
  } catch {
    // ignore
  }
}

export function primaryAvatarSrc(gender: AvatarGender): string {
  return resolvedSrcCache[gender] ?? AVATAR_IMAGE_CANDIDATES[gender][0];
}

/** Remember a working image path so switches do not re-probe failed extensions. */
export function rememberAvatarSrc(gender: AvatarGender, src: string): void {
  resolvedSrcCache[gender] = src;
}

export function markAvatarSrcFailed(gender: AvatarGender, failedSrc: string): string {
  const candidates = AVATAR_IMAGE_CANDIDATES[gender];
  const idx = candidates.indexOf(failedSrc);
  const next = candidates[Math.min(Math.max(idx + 1, 0), candidates.length - 1)];
  if (next && next !== failedSrc) {
    resolvedSrcCache[gender] = next;
  }
  return next;
}

function probeImage(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    const img = new window.Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

/** Resolve + cache the first working image for a gender (no-op if already cached). */
export async function resolveAvatarSrc(gender: AvatarGender): Promise<string> {
  if (resolvedSrcCache[gender]) return resolvedSrcCache[gender]!;
  if (resolving.has(gender)) return primaryAvatarSrc(gender);

  resolving.add(gender);
  try {
    for (const src of AVATAR_IMAGE_CANDIDATES[gender]) {
      if (await probeImage(src)) {
        resolvedSrcCache[gender] = src;
        return src;
      }
    }
    const fallback = AVATAR_IMAGE_CANDIDATES[gender][0];
    resolvedSrcCache[gender] = fallback;
    return fallback;
  } finally {
    resolving.delete(gender);
  }
}

/** Warm both genders so Boy ↔ Girl switches feel instant. */
export function preloadAvatarImages(genders: AvatarGender[] = [...AVATAR_GENDERS]): void {
  if (typeof window === "undefined") return;
  for (const gender of genders) {
    void resolveAvatarSrc(gender);
  }
}
