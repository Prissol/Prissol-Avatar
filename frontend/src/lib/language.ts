export type AssistantLanguage = "en" | "ur_roman" | "ur_script";

const URDU_SCRIPT_RE = /[\u0600-\u06FF]/;

const ROMAN_URDU_HINTS = [
  "mujhe", "mujhay", "chahiye", "dikhao", "batao", "karo", "kar do", "kitna",
  "salam", "assalam", "theek", "aur", "cart", "bill", "recommend", "spicy",
  "bata dein", "add karo", "order", "ji ", " zaroor", "bilkul",
];

const URDU_SPEECH_WORDS: Record<string, string> = {
  "ٹھیک": "Theek",
  "جی": "Ji",
  "بالکل": "Bilkul",
  "معذرت": "Maaf kijiye",
  "کارٹ": "cart",
  "شامل": "shamil",
  "خالی": "khali",
  "بل": "bill",
  "کل": "total",
  "ہمارے": "hamare",
  "آپ": "aap",
  "کیا": "kya",
  "چاہیے": "chahiye",
  "مجھے": "mujhe",
  "دکھاؤ": "dikhao",
  "بتائیں": "bata dein",
  "سن": "sun",
  "رہا": "raha",
  "ہوں": "hun",
  "ہے": "hai",
  "نہیں": "nahi",
  "سلام": "Salam",
  "علیکم": "Alaikum",
  "خوش آمدید": "khush amdeed",
  "مدد": "madad",
  "آرڈر": "order",
  "مقبول": "popular",
  "مزید": "aur",
};

export const LANGUAGE_STORAGE_KEY = "kiosk.preferredLanguage";

/** Shown before the customer confirms a language pill. */
export const SELECT_LANGUAGE_HINT =
  "Select your language — EN, Roman, or اردو. I will greet you and take your order in that language.";

export const WELCOME_BY_LANG: Record<AssistantLanguage, { text: string; spoken: string }> = {
  en: {
    text: "Hello! Welcome to Domino's Pizza. The menu is on your screen — tell me what you'd like to add. If you want, I can read the menu aloud. I'm waiting for you.",
    spoken:
      "Hello! Welcome to Domino's Pizza. The menu is on your screen. Tell me what to add, or say read the menu. I'm waiting for you.",
  },
  ur_roman: {
    text: "Assalam o alaikum! Domino's Pizza mein khush amdeed. مینو screen par hai — jo add karna ho bata dein. Chahen to poora مینو bhi suna deta hun. Main aap ke jawab ka intezar kar raha hun.",
    spoken:
      "Assalam o alaikum! Do mee noz pizza mein khush amdeed. مے نو screen par hai. Jo add karna ho bata dein. Main intezar kar raha hun.",
  },
  ur_script: {
    text: "السلام علیکم! ڈومینوز پیزا میں خوش آمدید۔ مینو اسکرین پر ہے — جو شامل کرنا ہو بتائیں۔ اگر چاہیں تو مکمل مینو بھی بتا دیتا ہوں۔ میں آپ کے جواب کا انتظار کر رہا ہوں۔",
    spoken:
      "السلام علیکم! ڈومی نوز پیزا میں خوش آمدید۔ مینو اسکرین پر ہے۔ جو شامل کرنا ہو بتائیں۔ اگر چاہیں تو مکمل مینو بھی بتا دیتا ہوں۔ میں انتظار کر رہا ہوں۔",
  },
};

/** Short spoken confirmation when switching language mid-session. */
export const LANGUAGE_SWITCH_ACK: Record<AssistantLanguage, { text: string; spoken: string }> = {
  en: {
    text: "English selected. Tell me what you'd like from the menu.",
    spoken: "English selected. Tell me what you'd like from the menu.",
  },
  ur_roman: {
    text: "Roman Urdu select ho gayi. مینو se kya order karna hai bata dein.",
    spoken:
      "Roman Urdu select ho gayi jee. مے نو se kya order karna hai bata dein.",
  },
  ur_script: {
    text: "اردو منتخب ہو گئی۔ مینو سے کیا آرڈر کرنا ہے بتائیں۔",
    spoken: "اردو منتخب ہو گئی جی۔ مینو سے کیا آرڈر کرنا ہے بتائیں۔",
  },
};

export const LANGUAGE_UI: Record<
  AssistantLanguage,
  { short: string; title: string; hint: string }
> = {
  en: {
    short: "EN",
    title: "English",
    hint: "Voice & replies in English",
  },
  ur_roman: {
    short: "Roman",
    title: "Roman Urdu",
    hint: "Urdu bol-chaal — Roman script",
  },
  ur_script: {
    short: "اردو",
    title: "اردو",
    hint: "اردو میں بولیں اور جواب سنیں",
  },
};

export const BACKEND_ERROR_BY_LANG: Record<AssistantLanguage, string> = {
  en: "Unable to reach the server. Please check the backend.",
  ur_roman: "Server se rabta nahi ho raha. Backend check karein.",
  ur_script: "سرور سے رابطہ نہیں ہو رہا۔ Backend چیک کریں۔",
};

export const STOP_APOLOGY_BY_LANG: Record<AssistantLanguage, string> = {
  en: "Sorry, I'll stay quiet.",
  ur_roman: "Maaf kijiye. Ab main chup ho jata hun.",
  ur_script: "معذرت، اب میں چپ رہوں گا۔",
};

export type OrbUiLanguage = AssistantLanguage;

export const STATUS_HEADLINE_BY_LANG: Record<
  AssistantLanguage,
  Record<"idle" | "listening" | "thinking" | "speaking", string>
> = {
  en: {
    idle: "READY TO ASSIST",
    listening: "I AM LISTENING...",
    thinking: "PROCESSING...",
    speaking: "SPEAKING...",
  },
  ur_roman: {
    idle: "TAYAR HUN",
    listening: "SUN RAHA HUN...",
    thinking: "SAMAJH RAHA HUN...",
    speaking: "BOL RAHA HUN...",
  },
  ur_script: {
    idle: "تیار ہوں",
    listening: "سن رہا ہوں...",
    thinking: "سمجھ رہا ہوں...",
    speaking: "بول رہا ہوں...",
  },
};

export const STATUS_SUB_BY_LANG: Record<
  AssistantLanguage,
  Record<"idle" | "listening" | "thinking" | "speaking", string>
> = {
  en: {
    idle: "I'm waiting for your order.",
    listening: "I'm listening — go ahead.",
    thinking: "Analyzing your request...",
    speaking: "Here's what I found.",
  },
  ur_roman: {
    idle: "Main aap ke jawab ka intezar kar raha hun.",
    listening: "Ji, main sun raha hun — bata dein.",
    thinking: "Aap ki baat samajh raha hun...",
    speaking: "Yeh raha jawab.",
  },
  ur_script: {
    idle: "میں آپ کے جواب کا انتظار کر رہا ہوں۔",
    listening: "جی، میں سن رہا ہوں — بتائیں۔",
    thinking: "آپ کی بات سمجھ رہا ہوں...",
    speaking: "یہ رہا جواب۔",
  },
};

export const MIC_STATUS_BY_LANG = {
  listening: {
    en: "Listening...",
    ur_roman: "Sun raha hun...",
    ur_script: "سن رہا ہوں...",
  },
  heard: {
    en: (text: string) => `Heard: ${text}`,
    ur_roman: (text: string) => `Suna: ${text}`,
    ur_script: (text: string) => `سنا: ${text}`,
  },
  processing: {
    en: (text: string) => `Understanding: ${text}`,
    ur_roman: (text: string) => `Samajh raha hun: ${text}`,
    ur_script: (text: string) => `سمجھ رہا ہوں: ${text}`,
  },
  listeningForStop: {
    en: "Listening for stop...",
    ur_roman: "Stop ke liye sun raha hun...",
    ur_script: "روکنے کے لیے سن رہا ہوں...",
  },
  micReady: {
    en: "Mic ready. Speak now.",
    ur_roman: "Mic tayar hai. Ab bolen.",
    ur_script: "مائک تیار ہے۔ اب بولیں۔",
  },
  waitingSilent: {
    en: "Stopped. I'm listening — go ahead when ready.",
    ur_roman: "Ruk gaya. Main sun raha hun — jab bolna ho bolen.",
    ur_script: "رک گیا۔ میں سن رہا ہوں — جب بولنا ہو tab بولیں۔",
  },
  micBlocked: {
    en: "Microphone permission is blocked. Allow mic in Chrome.",
    ur_roman: "Mic blocked hai. Chrome se allow karein.",
    ur_script: "مائک بلاک ہے۔ Chrome سے allow کریں۔",
  },
  commandProcessed: {
    en: "Done.",
    ur_roman: "Ho gaya.",
    ur_script: "ہو گیا۔",
  },
  languageSelected: {
    en: "Language set. Tap the mic to start ordering.",
    ur_roman: "Zuban set ho gayi. Order ke liye mic dabayein.",
    ur_script: "زبان سیٹ ہو گئی۔ آرڈر کے لیے مائک دبائیں۔",
  },
  pickLanguageFirst: {
    en: "Please select a language first — EN, Roman, or اردو.",
    ur_roman: "Pehle zuban select karein — EN, Roman, ya اردو.",
    ur_script: "پہلے زبان منتخب کریں — EN، Roman، یا اردو۔",
  },
  backendError: {
    en: "Backend did not respond.",
    ur_roman: "Server jawab nahi de raha.",
    ur_script: "سرور جواب نہیں دے رہا۔",
  },
  notHeard: {
    en: "Didn't catch that — speak again when ready.",
    ur_roman: "Samajh nahi aaya — jab tayar hon tab dubara bolen.",
    ur_script: "سمجھ نہیں آیا — جب تیار ہوں دوبارہ بولیں۔",
  },
} as const;

export function micText(
  lang: AssistantLanguage,
  key: keyof typeof MIC_STATUS_BY_LANG,
  arg?: string
): string {
  const entry = MIC_STATUS_BY_LANG[key][lang];
  return typeof entry === "function" ? entry(arg ?? "") : entry;
}

export function recognitionLangFor(mode: AssistantLanguage): string {
  if (mode === "ur_script") return "ur-PK";
  if (mode === "ur_roman") return "en-PK";
  return "en-US";
}

export function hasUrduScript(text: string): boolean {
  return URDU_SCRIPT_RE.test(text);
}

export function detectSpokenLanguage(text: string): AssistantLanguage | null {
  if (hasUrduScript(text)) return "ur_script";
  const lower = text.toLowerCase();
  if (ROMAN_URDU_HINTS.some((hint) => lower.includes(hint))) return "ur_roman";
  return null;
}

export function transliterateForSpeech(text: string): string {
  let out = text;
  for (const [urdu, roman] of Object.entries(URDU_SPEECH_WORDS)) {
    out = out.replaceAll(urdu, roman);
  }
  if (hasUrduScript(out)) {
    return "Screen par details dekhein.";
  }
  return out;
}

const URDU_VOICE_HINTS = ["ur-pk", "asad", "uzma", "pakistan", "urdu", "lahore", "microsoft asad"];

export function pickUrduVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const urdu = voices.filter((v) => v.lang.toLowerCase().startsWith("ur"));
  if (urdu.length === 0) return null;
  return [...urdu].sort((a, b) => {
    const score = (voice: SpeechSynthesisVoice) => {
      const name = voice.name.toLowerCase();
      return URDU_VOICE_HINTS.reduce((s, hint) => (name.includes(hint) ? s + 5 : s), 0);
    };
    return score(b) - score(a);
  })[0];
}

export function isAssistantLanguage(value: unknown): value is AssistantLanguage {
  return value === "en" || value === "ur_roman" || value === "ur_script";
}

export function loadStoredLanguage(): AssistantLanguage | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return isAssistantLanguage(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function saveStoredLanguage(lang: AssistantLanguage): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // ignore quota / private mode
  }
}

export function isUrduMode(lang: AssistantLanguage): boolean {
  return lang === "ur_roman" || lang === "ur_script";
}

export const QUICK_CHIPS: Record<AssistantLanguage, Array<{ label: string; message: string }>> = {
  en: [
    { label: "Show pizzas", message: "show pizzas" },
    { label: "Best sellers", message: "best sellers" },
    { label: "Order done", message: "order done" },
    { label: "Checkout", message: "checkout" },
  ],
  ur_roman: [
    { label: "Menu batao", message: "menu batao" },
    { label: "Pizzas dikhao", message: "pizzas dikhao" },
    { label: "Order done", message: "order done" },
    { label: "Checkout", message: "checkout karo" },
  ],
  ur_script: [
    { label: "مینو بتائیں", message: "menu batao" },
    { label: "پیزا دکھاؤ", message: "pizzas dikhao" },
    { label: "آرڈر مکمل", message: "آرڈر مکمل" },
    { label: "چیک آؤٹ", message: "چیک آؤٹ" },
  ],
};
