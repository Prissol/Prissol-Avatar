import type { AssistantLanguage } from "@/lib/language";
import { isUrduMode, transliterateForSpeech, WELCOME_BY_LANG } from "@/lib/language";
import type { AvatarGender } from "@/lib/avatar";

const FEMALE_VOICE_HINTS = [
  "uzma",
  "libby",
  "female",
  "sonia",
  "jenny",
  "aria",
  "zira",
  "samantha",
  "karen",
  "natasha",
  "maisie",
];

const MALE_VOICE_HINTS_EXTRA = [
  "alfie",
  "asad",
  "male",
  "ryan",
  "guy",
  "christopher",
  "prabhat",
  "thomas",
  "james",
  "oliver",
];

const MALE_VOICE_HINTS = [
  "neural",
  "natural",
  "online",
  "ur-pk",
  "pakistan",
  "lahore",
  "en-in",
  ...MALE_VOICE_HINTS_EXTRA,
];

const ROBOTIC_VOICE_HINTS = [
  "espeak",
  "david",
  "mark",
  "default voice",
  "desktop",
  "compact",
];

/** Soft humanoid playback — boy & girl matched for natural pace */
export const SPEECH_PROFILE_BY_LANG_GENDER = {
  en: {
    boy: { rate: 1.02, pitch: 1.04, volume: 1.0, playbackRate: 1.02 },
    girl: { rate: 1.02, pitch: 1.06, volume: 1.0, playbackRate: 1.02 },
  },
  ur_roman: {
    boy: { rate: 0.98, pitch: 1.05, volume: 1.0, playbackRate: 1.0 },
    girl: { rate: 0.98, pitch: 1.06, volume: 1.0, playbackRate: 1.0 },
  },
  ur_script: {
    boy: { rate: 0.98, pitch: 1.05, volume: 1.0, playbackRate: 1.0 },
    girl: { rate: 0.98, pitch: 1.06, volume: 1.0, playbackRate: 1.0 },
  },
} as const;

export function speechProfileFor(
  lang: AssistantLanguage,
  gender: AvatarGender = "boy"
) {
  return SPEECH_PROFILE_BY_LANG_GENDER[lang][gender];
}

/** @deprecated Use speechProfileFor(lang, gender) */
export const SPEECH_PROFILE = SPEECH_PROFILE_BY_LANG_GENDER.ur_script.boy;

const NEURAL_WELCOME_UR_SCRIPT =
  "السلام علیکم! ڈومی نوز پیزا میں خوش آمدید۔ مینو اسکرین پر ہے۔ جو شامل کرنا ہو بتائیں۔ اگر چاہیں تو مکمل مینو بھی بتا دیتا ہوں۔ میں انتظار کر رہا ہوں۔";

const NEURAL_WELCOME_UR_ROMAN =
  "Assalam o alaikum! Do mee noz pizza mein khush amdeed. مینو screen par hai. Jo add karna ho bata dein. Main intezar kar raha hun.";

/** Never say jee/ji immediately after Assalam o alaikum. */
function stripJeeAfterSalam(text: string): string {
  return text
    .replace(/(السلام\s+علیکم)\s+جی(?=[!.،,\s]|$)/g, "$1")
    .replace(/(assalaam\s+o\s+alaikum)\s+jee\b/gi, "$1")
    .replace(/(assalam\s+o\s+alaikum)\s+jee\b/gi, "$1")
    .replace(/(assalamu\s+alaikum)\s+jee\b/gi, "$1")
    .replace(/(salam\s+o\s+alaikum)\s+jee\b/gi, "$1")
    .replace(/(assalaam\s+o\s+alaikum)\s+ji\b/gi, "$1")
    .replace(/(assalam\s+o\s+alaikum)\s+ji\b/gi, "$1");
}

/** Lahori "menu" for TTS — مے نو (not meenu / manyou / English menu). */
function applyMenuSpeechNormalization(text: string, lang: AssistantLanguage): string {
  if (!isUrduMode(lang)) return text;
  return text
    .replace(/\b(may-noo|maay-noo|maynoo|manyou|maanyou|menyou|meenu|menue|minoo|mainoo|manuu|menu)\b/gi, "مے نو")
    .replace(/مینو/g, "مے نو")
    .replace(/مینيو/g, "مے نو");
}

function applyBrandSpeechNormalization(text: string, lang: AssistantLanguage): string {
  if (lang === "en") return text;
  let out = text;
  if (lang === "ur_roman") {
    out = out.replace(/domino's pizza/gi, "do mee noz pizza");
    out = out.replace(/dominos pizza/gi, "do mee noz pizza");
    out = out.replace(/domino's/gi, "do mee noz");
    out = out.replace(/dominos/gi, "do mee noz");
  }
  if (lang === "ur_script" || lang === "ur_roman") {
    out = out.replace(/Domino['']?s\s+Pizza/gi, "ڈومی نوز پیزا");
    out = out.replace(/Domino['']?s/gi, "ڈومی نوز");
    out = out.replace(/Dominos\s+Pizza/gi, "ڈومی نوز پیزا");
    out = out.replace(/Dominos/gi, "ڈومی نوز");
    out = out.replace(/ڈومینوز\s+پیزا/g, "ڈومی نوز پیزا");
    out = out.replace(/ڈومینوز/g, "ڈومی نوز");
  }
  return out;
}

export function scoreNaturalVoice(
  voice: SpeechSynthesisVoice,
  lang?: AssistantLanguage,
  gender: AvatarGender = "boy"
): number {
  const name = voice.name.toLowerCase();
  const langTag = voice.lang.toLowerCase();
  if (!langTag.startsWith("en") && !langTag.startsWith("ur")) return -100;

  let score = 0;
  for (const hint of MALE_VOICE_HINTS) {
    if (name.includes(hint)) score += 14;
  }
  for (const hint of ROBOTIC_VOICE_HINTS) {
    if (name.includes(hint)) score -= 14;
  }

  if (gender === "girl") {
    for (const hint of FEMALE_VOICE_HINTS) {
      if (name.includes(hint)) score += 22;
    }
    for (const hint of MALE_VOICE_HINTS_EXTRA) {
      if (name.includes(hint)) score -= 18;
    }
  } else {
    for (const hint of MALE_VOICE_HINTS_EXTRA) {
      if (name.includes(hint)) score += 22;
    }
    for (const hint of FEMALE_VOICE_HINTS) {
      if (name.includes(hint)) score -= 12;
    }
  }

  if (langTag.startsWith("ur-pk")) score += 24;
  else if (langTag.startsWith("ur")) score += 10;
  if (langTag.startsWith("en-in")) score += 8;

  if (lang === "ur_script" || lang === "ur_roman") {
    if (langTag.startsWith("ur-pk")) score += 30;
    if (langTag.startsWith("en")) score -= 20;
    if (name.includes("hindi") || langTag.includes("hi-")) score -= 40;
  }

  if (!voice.localService) score += 18;
  else score -= 8;

  return score;
}

export function pickBestSpeechVoice(
  voices: SpeechSynthesisVoice[],
  lang: AssistantLanguage,
  gender: AvatarGender = "boy"
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  if (lang === "ur_script" || lang === "ur_roman") {
    const urduPk: SpeechSynthesisVoice[] = [];
    const urduAny: SpeechSynthesisVoice[] = [];

    for (const voice of voices) {
      const tag = voice.lang.toLowerCase();
      const name = voice.name.toLowerCase();
      if (!tag.startsWith("ur")) continue;

      urduAny.push(voice);
      if (!tag.startsWith("ur-pk") && !(name.includes("uzma") || name.includes("asad") || name.includes("pakistan"))) {
        continue;
      }

      const isFemale = FEMALE_VOICE_HINTS.some((hint) => name.includes(hint));
      const isMale = MALE_VOICE_HINTS_EXTRA.some((hint) => name.includes(hint));
      const genderOk =
        gender === "girl"
          ? isFemale || name.includes("uzma") || name.includes("libby")
          : isMale || name.includes("asad") || name.includes("alfie") || (!isFemale && tag.startsWith("ur-pk"));

      if (genderOk) urduPk.push(voice);
    }

    const urduGenderPreferred =
      gender === "girl"
        ? urduAny.filter((voice) => {
            const name = voice.name.toLowerCase();
            return FEMALE_VOICE_HINTS.some((hint) => name.includes(hint)) || name.includes("uzma");
          })
        : urduAny.filter((voice) => {
            const name = voice.name.toLowerCase();
            return MALE_VOICE_HINTS_EXTRA.some((hint) => name.includes(hint)) || name.includes("asad");
          });
    const urduPool =
      urduPk.length > 0
        ? urduPk
        : urduGenderPreferred.length > 0
          ? urduGenderPreferred
          : urduAny;
    if (urduPool.length > 0) {
      let best = urduPool[0];
      let bestScore = scoreNaturalVoice(best, lang, gender);
      for (let i = 1; i < urduPool.length; i++) {
        const candidate = urduPool[i];
        const score = scoreNaturalVoice(candidate, lang, gender);
        if (score > bestScore) {
          best = candidate;
          bestScore = score;
        }
      }
      return best;
    }
  }

  const english = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = english.length > 0 ? english : voices;
  if (pool.length === 0) return null;

  let best = pool[0];
  let bestScore = scoreNaturalVoice(best, lang, gender);
  for (let i = 1; i < pool.length; i++) {
    const candidate = pool[i];
    const score = scoreNaturalVoice(candidate, lang, gender);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

type HumanizeOptions = {
  keepUrduScript?: boolean;
};

export function humanizeForSpeech(
  text: string,
  lang: AssistantLanguage,
  options: HumanizeOptions = {}
): string {
  let out = text.trim();

  out = out.replace(/\s+/g, " ");
  out = out.replace(/Rs\s*([\d,]+)/gi, (_, amount: string) => {
    const digits = amount.replace(/,/g, "");
    return `${digits} rupees`;
  });
  out = out.replace(/(\d+)x/gi, "$1 ");
  out = out.replace(/\!\!/g, "!");
  out = out.replace(/\?+/g, "?");
  // Never let TTS say "slash" — choice lists become "ya" / "or"
  out = out.replace(/\s*\/\s*/g, isUrduMode(lang) ? " یا " : " or ");
  out = out.replace(/\|/g, isUrduMode(lang) ? " یا " : " or ");
  out = out.replace(/\\/g, " ");
  out = out.replace(/(یا\s*){2,}/g, "یا ");
  out = out.replace(/\s+/g, " ").trim();

  if (isUrduMode(lang)) {
    out = stripJeeAfterSalam(out);
    out = applyBrandSpeechNormalization(out, lang);
    out = applyMenuSpeechNormalization(out, lang);
  }

  // Roman Urdu uses ur-PK neural voice — keep مینو etc.; never English-transliterate mixed script
  if (
    lang === "ur_script" &&
    /[\u0600-\u06FF]/.test(out) &&
    !options.keepUrduScript
  ) {
    out = transliterateForSpeech(out);
  }

  return out;
}

function isWelcomeText(text: string): boolean {
  const trimmed = text.trim();
  return Object.values(WELCOME_BY_LANG).some(
    (w) => w.text === trimmed || w.spoken === trimmed
  );
}

export function prepareNeuralSpeechText(text: string, lang: AssistantLanguage): string {
  if (isWelcomeText(text)) {
    if (lang === "ur_script") {
      return humanizeForSpeech(NEURAL_WELCOME_UR_SCRIPT, lang, { keepUrduScript: true });
    }
    if (lang === "ur_roman") {
      return humanizeForSpeech(NEURAL_WELCOME_UR_ROMAN, lang);
    }
    const match = Object.values(WELCOME_BY_LANG).find((w) => w.text === text.trim());
    return humanizeForSpeech(match?.spoken ?? text, lang);
  }

  // Urdu modes → keep مینو in script for ur-PK-AsadNeural (backend also normalizes Roman)
  return humanizeForSpeech(text, lang, {
    keepUrduScript: isUrduMode(lang),
  });
}

export function prepareSpeechText(
  text: string,
  lang: AssistantLanguage,
  _hasUrduVoice: boolean
): string {
  const speechOpts = { keepUrduScript: isUrduMode(lang) };

  if (isWelcomeText(text)) {
    const trimmed = text.trim();
    const match = Object.values(WELCOME_BY_LANG).find(
      (w) => w.text === trimmed || w.spoken === trimmed
    );
    return humanizeForSpeech(match?.spoken ?? text, lang, speechOpts);
  }

  const trimmed = humanizeForSpeech(text, lang, speechOpts);

  if (trimmed.length <= 180) return trimmed;

  const listIntro =
    trimmed.match(/^We have \d+ [^:]+/) ??
    trimmed.match(/^Hamare paas \d+ [^:]+/) ??
    trimmed.match(/^Hamari popular picks: [^.]+/);
  if (listIntro) {
    return `${listIntro[0]}. Check the screen for details.`;
  }

  const sentence = trimmed.match(/^[^.!?]+[.!?]/)?.[0]?.trim();
  if (sentence && sentence.length >= 20) return sentence;

  return `${trimmed.slice(0, 150).trim()}. Check the screen for details.`;
}

export function waitForSpeechVoices(timeoutMs = 2000): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      resolve([]);
      return;
    }

    const synth = window.speechSynthesis;
    const collect = () => synth.getVoices();

    const existing = collect();
    if (existing.length > 0) {
      resolve(existing);
      return;
    }

    const timer = window.setTimeout(() => {
      synth.removeEventListener("voiceschanged", onChange);
      resolve(collect());
    }, timeoutMs);

    const onChange = () => {
      const voices = collect();
      if (voices.length === 0) return;
      window.clearTimeout(timer);
      synth.removeEventListener("voiceschanged", onChange);
      resolve(voices);
    };

    synth.addEventListener("voiceschanged", onChange);
    synth.getVoices();
  });
}

export function speechLangForVoice(voice: SpeechSynthesisVoice | null): string | undefined {
  if (!voice) return undefined;
  const lang = voice.lang.toLowerCase();
  if (lang.startsWith("en")) return lang;
  if (lang.startsWith("ur")) return lang;
  return "en-IN";
}

export async function fetchNeuralSpeech(
  text: string,
  language: AssistantLanguage,
  gender: AvatarGender = "boy"
): Promise<Blob | null> {
  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12_000);

    const response = await fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, language, voice_gender: gender }),
      signal: controller.signal,
    });

    window.clearTimeout(timeout);
    if (!response.ok) return null;

    const blob = await response.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

export function stopAudioPlayback(
  audioRef: { current: HTMLAudioElement | null },
  urlRef: { current: string | null }
): void {
  const audio = audioRef.current;
  if (audio) {
    audio.onended = null;
    audio.onerror = null;
    audio.onpause = null;
    audio.pause();
    audio.currentTime = 0;
    audioRef.current = null;
  }

  if (urlRef.current) {
    URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }
}

export function playAudioBlob(
  blob: Blob,
  runId: number,
  speechRunIdRef: { current: number },
  audioRef: { current: HTMLAudioElement | null },
  urlRef: { current: string | null },
  onStart?: () => void,
  onFinish?: () => void,
  playbackRate: number = 1.06
): Promise<boolean> {
  return new Promise((resolve) => {
    if (speechRunIdRef.current !== runId) {
      resolve(false);
      return;
    }

    stopAudioPlayback(audioRef, urlRef);

    const url = URL.createObjectURL(blob);
    urlRef.current = url;
    const audio = new Audio(url);
    audio.playbackRate = playbackRate;
    audioRef.current = audio;

    const cleanup = (ok: boolean) => {
      if (audioRef.current === audio) {
        stopAudioPlayback(audioRef, urlRef);
      }
      resolve(ok);
    };

    audio.onended = () => {
      onFinish?.();
      cleanup(true);
    };

    audio.onerror = () => cleanup(false);

    void audio.play().then(
      () => {
        if (speechRunIdRef.current !== runId) {
          stopAudioPlayback(audioRef, urlRef);
          cleanup(false);
          return;
        }
        onStart?.();
      },
      () => cleanup(false)
    );
  });
}
