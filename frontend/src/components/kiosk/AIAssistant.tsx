"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, Mic, MicOff, Send, Square } from "lucide-react";
import { AIOrb, type OrbState } from "@/components/kiosk/AIOrb";
import { AssistantSettingsMenu } from "@/components/kiosk/AssistantSettingsMenu";
import { Button } from "@/components/ui/button";
import { useCart } from "@/context/CartContext";
import { sendAICommand, fetchAIHealth } from "@/lib/api";
import {
  DEFAULT_AVATAR_GENDER,
  loadStoredAvatarGender,
  preloadAvatarImages,
  saveStoredAvatarGender,
  type AvatarGender,
} from "@/lib/avatar";
import {
  BACKEND_ERROR_BY_LANG,
  LANGUAGE_SWITCH_ACK,
  loadStoredLanguage,
  micText,
  QUICK_CHIPS,
  recognitionLangFor,
  saveStoredLanguage,
  SELECT_LANGUAGE_HINT,
  STATUS_HEADLINE_BY_LANG,
  STATUS_SUB_BY_LANG,
  WELCOME_BY_LANG,
  type AssistantLanguage,
} from "@/lib/language";
import {
  fetchNeuralSpeech,
  pickBestSpeechVoice,
  playAudioBlob,
  prepareNeuralSpeechText,
  prepareSpeechText,
  speechProfileFor,
  speechLangForVoice,
  stopAudioPlayback,
  waitForSpeechVoices,
} from "@/lib/voice";
import { cn } from "@/lib/utils";
import type { AIAction, ChatMessage, LLMProvider } from "@/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type SpeechRecognitionType = any;

interface AIAssistantProps {
  onAction: (action: AIAction) => void;
}

function welcomeForLanguage(lang: AssistantLanguage) {
  return WELCOME_BY_LANG[lang];
}

const STOP_WORDS = [
  "stop",
  "stop it",
  "stop speaking",
  "be quiet",
  "quiet",
  "pause",
  "bas",
  "bas karo",
  "band karo",
  "band kar do",
  "ruk jao",
  "ruk ja",
  "ruko",
  "ruk",
  "khamosh",
  "chup kar",
  "chup ho",
  "shut up",
  "shutup",
  "shut-up",
  "chup",
  "chup karo",
  "chup ho jao",
  "chup raho",
];

const STOP_URDU_MARKERS = ["چپ", "رک", "بس", "خاموش", "رُک", "ruk"];

function normalizeCommand(text: string): string {
  return text.toLowerCase().replace(/[^\w\s'-]/g, " ").replace(/\s+/g, " ").trim();
}

function isStopCommand(text: string): boolean {
  const raw = text.trim();
  if (STOP_URDU_MARKERS.some((m) => raw.includes(m))) return true;
  const normalized = normalizeCommand(text);
  return STOP_WORDS.some((phrase) => normalized === phrase || normalized.includes(phrase));
}

export function AIAssistant({ onAction }: AIAssistantProps) {
  const { items } = useCart();
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "ai", text: SELECT_LANGUAGE_HINT },
  ]);
  const [input, setInput] = useState("");
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [needsMicUnlock, setNeedsMicUnlock] = useState(false);
  const [hasWelcomed, setHasWelcomed] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [aiEngine, setAiEngine] = useState<LLMProvider>("rules");
  const [lastHeard, setLastHeard] = useState("");
  const [micStatus, setMicStatus] = useState("");
  const [languageMode, setLanguageMode] = useState<AssistantLanguage>("ur_script");
  const [avatarGender, setAvatarGender] = useState<AvatarGender>(DEFAULT_AVATAR_GENDER);
  const [languageEngaged, setLanguageEngaged] = useState(false);

  const languageModeRef = useRef<AssistantLanguage>("ur_script");
  languageModeRef.current = languageMode;
  const languageEngagedRef = useRef(false);
  languageEngagedRef.current = languageEngaged;
  const avatarGenderRef = useRef<AvatarGender>(DEFAULT_AVATAR_GENDER);
  avatarGenderRef.current = avatarGender;

  const engineLabel: Record<LLMProvider, string> = {
    openai: "Prissol AI",
    ollama: "Llama",
    groq: "Llama",
    rules: "Rules",
  };

  const isLlmEngine = aiEngine !== "rules";

  const recognitionRef = useRef<SpeechRecognitionType>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef(
    `kiosk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );
  const itemsRef = useRef(items);
  const voiceActiveRef = useRef(voiceActive);
  const orbStateRef = useRef<OrbState>("idle");
  const isListeningRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const pendingTranscriptRef = useRef("");
  const handlingTranscriptRef = useRef(false);
  const intentionalAbortRef = useRef(false);
  const lastClarifyPromptAtRef = useRef(0);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechRunIdRef = useRef(0);
  const speechTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const currentAudioUrlRef = useRef<string | null>(null);
  const preferredVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const suppressClarifyUntilRef = useRef(0);
  const speakRef = useRef<(text: string, onDone?: () => void, resumeDelayMs?: number) => void>(() => {});
  const handleSendRef = useRef<(text: string) => void | Promise<void>>(() => {});
  const submitTranscriptRef = useRef<(transcript: string) => boolean>(() => false);
  const lastProcessedTranscriptRef = useRef("");
  const lastProcessedAtRef = useRef(0);

  itemsRef.current = items;
  voiceActiveRef.current = voiceActive;
  orbStateRef.current = orbState;

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, showChat]);

  useEffect(() => {
    fetchAIHealth()
      .then((health) => setAiEngine(health.ai_engine))
      .catch(() => setAiEngine("rules"));
  }, []);

  useEffect(() => {
    const stored = loadStoredAvatarGender();
    if (stored) {
      setAvatarGender(stored);
      avatarGenderRef.current = stored;
    }
    preloadAvatarImages();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const cachePreferredVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) return;
      preferredVoiceRef.current = pickBestSpeechVoice(
        voices,
        languageModeRef.current,
        avatarGenderRef.current
      );
    };
    cachePreferredVoice();
    window.speechSynthesis.addEventListener("voiceschanged", cachePreferredVoice);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", cachePreferredVoice);
  }, [avatarGender, languageMode]);

  useEffect(() => {
    const stored = loadStoredLanguage();
    if (!stored) return;

    setLanguageMode(stored);
    languageModeRef.current = stored;
    // Returning user — prefs saved; don't force re-pick via up/down toggle
    languageEngagedRef.current = true;
    setLanguageEngaged(true);
    setMicStatus(micText(stored, "languageSelected"));
  }, []);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const clearSpeechTimers = useCallback(() => {
    speechTimersRef.current.forEach(clearTimeout);
    speechTimersRef.current = [];
  }, []);

  const addSpeechTimer = useCallback((callback: () => void, delayMs: number) => {
    const timer = setTimeout(() => {
      speechTimersRef.current = speechTimersRef.current.filter((t) => t !== timer);
      callback();
    }, delayMs);
    speechTimersRef.current.push(timer);
    return timer;
  }, []);

  const hardCancelSpeech = useCallback((withDelayedCancels = true) => {
    speechRunIdRef.current += 1;
    clearSpeechTimers();

    const currentUtterance = currentUtteranceRef.current;
    if (currentUtterance) {
      currentUtterance.onstart = null;
      currentUtterance.onend = null;
      currentUtterance.onerror = null;
      currentUtteranceRef.current = null;
    }

    if (typeof window !== "undefined" && window.speechSynthesis) {
      const synth = window.speechSynthesis;
      synth.cancel();
      synth.pause();
      synth.resume();
      synth.cancel();

      if (withDelayedCancels) {
        addSpeechTimer(() => synth.cancel(), 50);
        addSpeechTimer(() => synth.cancel(), 150);
        addSpeechTimer(() => synth.cancel(), 300);
      }
    }

    stopAudioPlayback(currentAudioRef, currentAudioUrlRef);

    isSpeakingRef.current = false;
  }, [addSpeechTimer, clearSpeechTimers]);

  const pauseRecognitionForSpeech = useCallback(() => {
    clearResumeTimer();
    const recognition = recognitionRef.current;
    if (recognition) {
      try {
        intentionalAbortRef.current = true;
        recognition.abort();
      } catch {
        // ignore
      }
    }
    isListeningRef.current = false;
  }, [clearResumeTimer]);

  const scheduleResumeListeningRef = useRef<(delayMs?: number) => void>(() => {});
  const scheduleInterruptListeningRef = useRef<(delayMs?: number) => void>(() => {});

  const startListening = useCallback((allowWhileSpeaking = false) => {
    const recognition = recognitionRef.current;
    if (!recognition || !voiceActiveRef.current) return;
    if (isListeningRef.current) return;
    if (isSpeakingRef.current && !allowWhileSpeaking) return;
    if (
      orbStateRef.current === "thinking" ||
      (orbStateRef.current === "speaking" && !allowWhileSpeaking)
    ) {
      return;
    }

    try {
      handlingTranscriptRef.current = false;
      setMicStatus(
        isSpeakingRef.current
          ? micText(languageModeRef.current, "listeningForStop")
          : micText(languageModeRef.current, "listening")
      );
      recognition.start();
      isListeningRef.current = true;
      if (!isSpeakingRef.current) {
        orbStateRef.current = "listening";
        setOrbState("listening");
      }
    } catch {
      setMicStatus("Mic is restarting...");
      // Chrome throws if already running. During TTS, retry interrupt listening directly.
      if (allowWhileSpeaking) {
        setTimeout(() => startListeningRef.current(true), 700);
      } else {
        scheduleResumeListeningRef.current(1200);
      }
    }
  }, []);

  const stopListening = useCallback((goIdle = false) => {
    const recognition = recognitionRef.current;
    if (recognition && isListeningRef.current) {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    }
    isListeningRef.current = false;
    if (goIdle && orbStateRef.current === "listening") {
      orbStateRef.current = "idle";
      setOrbState("idle");
    }
  }, []);

  const scheduleResumeListening = useCallback(
    (delayMs = 400) => {
      clearResumeTimer();
      if (!voiceActiveRef.current) return;
      if (isSpeakingRef.current) return;
      if (orbStateRef.current === "thinking") return;

      resumeTimerRef.current = setTimeout(() => {
        if (!voiceActiveRef.current || isListeningRef.current || isSpeakingRef.current) return;
        if (orbStateRef.current === "thinking") return;
        startListeningRef.current();
      }, delayMs);
    },
    [clearResumeTimer]
  );

  /** Keep mic open during TTS so "stop" / "chup" interrupts immediately */
  const scheduleInterruptListening = useCallback(
    (delayMs = 280) => {
      clearResumeTimer();
      if (!voiceActiveRef.current || !isSpeakingRef.current) return;

      resumeTimerRef.current = setTimeout(() => {
        if (!voiceActiveRef.current || !isSpeakingRef.current) return;
        startListeningRef.current(true);
      }, delayMs);
    },
    [clearResumeTimer]
  );

  scheduleResumeListeningRef.current = scheduleResumeListening;
  scheduleInterruptListeningRef.current = scheduleInterruptListening;

  const stopCurrentSpeech = useCallback(
    (customerText?: string) => {
      clearResumeTimer();
      pendingTranscriptRef.current = "";
      handlingTranscriptRef.current = false;
      suppressClarifyUntilRef.current = Date.now() + 60_000;
      hardCancelSpeech();

      const nextState = voiceActiveRef.current ? "listening" : "idle";
      orbStateRef.current = nextState;
      setOrbState(nextState);
      setInput("");

      if (customerText) {
        setShowChat(true);
        setMessages((prev) => [...prev, { role: "user", text: customerText }]);
      }

      setMicStatus(micText(languageModeRef.current, "waitingSilent"));

      if (voiceActiveRef.current) {
        window.setTimeout(() => startListeningRef.current(), 180);
      }
    },
    [clearResumeTimer, hardCancelSpeech]
  );

  const speak = useCallback(
    (text: string, onDone?: () => void, resumeDelayMs = 200) => {
      clearResumeTimer();
      hardCancelSpeech(false);
      const runId = ++speechRunIdRef.current;
      isSpeakingRef.current = true;
      orbStateRef.current = "speaking";
      setOrbState("speaking");

      if (typeof window === "undefined") {
        isSpeakingRef.current = false;
        orbStateRef.current = voiceActiveRef.current ? "listening" : "idle";
        onDone?.();
        scheduleResumeListening(resumeDelayMs);
        return;
      }

      const synth = typeof window.speechSynthesis !== "undefined" ? window.speechSynthesis : null;
      scheduleInterruptListening(320);

      void (async () => {
        const lang = languageModeRef.current;
        const voiceProfile = speechProfileFor(lang, avatarGenderRef.current);
        const spokenNeural = prepareNeuralSpeechText(text, lang);
        const spokenBrowser = prepareSpeechText(text, lang, false);
        let finished = false;
        let finishTimer: ReturnType<typeof window.setTimeout> | null = null;

        const finish = () => {
          if (speechRunIdRef.current !== runId) return;
          if (finished) return;
          finished = true;
          if (finishTimer) {
            window.clearTimeout(finishTimer);
            speechTimersRef.current = speechTimersRef.current.filter((t) => t !== finishTimer);
          }
          if (currentUtteranceRef.current) {
            currentUtteranceRef.current = null;
          }
          isSpeakingRef.current = false;
          const nextState = voiceActiveRef.current ? "listening" : "idle";
          orbStateRef.current = nextState;
          setOrbState(nextState);
          onDone?.();
          scheduleResumeListening(resumeDelayMs);
        };

        const neuralBlob = await fetchNeuralSpeech(spokenNeural, lang, avatarGenderRef.current);
        if (speechRunIdRef.current !== runId) return;

        if (neuralBlob) {
          const fallbackMs = Math.min(9000, Math.max(1800, spokenNeural.length * 52));
          finishTimer = addSpeechTimer(() => {
            if (!finished) finish();
          }, fallbackMs);

          await playAudioBlob(
            neuralBlob,
            runId,
            speechRunIdRef,
            currentAudioRef,
            currentAudioUrlRef,
            () => {
              if (speechRunIdRef.current !== runId) return;
              isSpeakingRef.current = true;
              orbStateRef.current = "speaking";
              setOrbState("speaking");
              startListeningRef.current(true);
            },
            finish,
            voiceProfile.playbackRate
          );
          return;
        }

        if (speechRunIdRef.current !== runId) return;

        const voices = await waitForSpeechVoices();
        if (!isSpeakingRef.current || speechRunIdRef.current !== runId) return;
        if (!synth) {
          finish();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(spokenBrowser);
        currentUtteranceRef.current = utterance;
        utterance.rate = voiceProfile.rate;
        utterance.pitch = voiceProfile.pitch;
        utterance.volume = voiceProfile.volume;

        const voice =
          preferredVoiceRef.current ?? pickBestSpeechVoice(voices, lang, avatarGenderRef.current);
        if (voice) {
          preferredVoiceRef.current = voice;
          utterance.voice = voice;
          const speechLang = speechLangForVoice(voice);
          if (speechLang) utterance.lang = speechLang;
        }

        utterance.onstart = () => {
          if (speechRunIdRef.current !== runId) return;
          isSpeakingRef.current = true;
          orbStateRef.current = "speaking";
          setOrbState("speaking");
          startListeningRef.current(true);
          addSpeechTimer(() => {
            if (speechRunIdRef.current === runId && synth.speaking) {
              synth.pause();
              synth.resume();
            }
          }, 50);
          const fallbackMs = Math.min(10000, Math.max(2200, spokenBrowser.length * 65));
          finishTimer = addSpeechTimer(finish, fallbackMs);
        };

        utterance.onend = finish;

        utterance.onerror = (event) => {
          if (event.error === "canceled") return;
          if (event.error === "interrupted") {
            addSpeechTimer(() => {
              if (speechRunIdRef.current === runId && !synth.speaking) finish();
            }, 250);
            return;
          }
          finish();
        };

        addSpeechTimer(() => {
          if (!isSpeakingRef.current || speechRunIdRef.current !== runId) return;
          if (currentUtteranceRef.current !== utterance) return;
          if (synth.paused) synth.resume();
          synth.speak(utterance);
        }, 120);
      })();
    },
    [addSpeechTimer, hardCancelSpeech, scheduleResumeListening, scheduleInterruptListening, clearResumeTimer]
  );

  const submitTranscript = useCallback((transcript: string) => {
    const cleaned = transcript.trim();
    if (!cleaned || cleaned.length < 2) return false;

    const now = Date.now();
    if (
      cleaned === lastProcessedTranscriptRef.current &&
      now - lastProcessedAtRef.current < 2500
    ) {
      return false;
    }

    lastProcessedTranscriptRef.current = cleaned;
    lastProcessedAtRef.current = now;
    handlingTranscriptRef.current = true;
    pendingTranscriptRef.current = "";
    isListeningRef.current = false;
    handleSendRef.current(cleaned);
    return true;
  }, []);

  const handleSend = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message) return;

      if (isStopCommand(message)) {
        stopCurrentSpeech(message);
        return;
      }

      const activeLang = languageModeRef.current;

      pauseRecognitionForSpeech();
      clearResumeTimer();
      setInput("");
      setShowChat(true);
      setMessages((prev) => [...prev, { role: "user", text: message }]);
      orbStateRef.current = "thinking";
      setOrbState("thinking");
      setMicStatus(micText(activeLang, "processing", message));

      try {
        const response = await sendAICommand(
          message,
          itemsRef.current,
          sessionIdRef.current,
          activeLang
        );
        if (response.action?.type === "stop_speaking") {
          stopCurrentSpeech(message);
          return;
        }
        setMessages((prev) => [...prev, { role: "ai", text: response.reply }]);
        if (response.action) onAction(response.action);
        setMicStatus(micText(languageModeRef.current, "commandProcessed"));
        handlingTranscriptRef.current = false;
        if (response.reply?.trim()) {
          speak(response.reply);
        } else if (voiceActiveRef.current) {
          orbStateRef.current = "listening";
          setOrbState("listening");
          scheduleResumeListening(300);
        }
      } catch {
        const errorMsg = BACKEND_ERROR_BY_LANG[languageModeRef.current];
        setMessages((prev) => [...prev, { role: "ai", text: errorMsg }]);
        const nextState = voiceActiveRef.current ? "listening" : "idle";
        orbStateRef.current = nextState;
        setOrbState(nextState);
        setMicStatus(micText(languageModeRef.current, "backendError"));
        handlingTranscriptRef.current = false;
        scheduleResumeListening(1000);
      }
    },
    [onAction, speak, pauseRecognitionForSpeech, clearResumeTimer, stopCurrentSpeech, scheduleResumeListening]
  );

  handleSendRef.current = handleSend;
  submitTranscriptRef.current = submitTranscript;
  speakRef.current = speak;
  const stopCurrentSpeechRef = useRef(stopCurrentSpeech);
  stopCurrentSpeechRef.current = stopCurrentSpeech;
  const startListeningRef = useRef(startListening);
  startListeningRef.current = startListening;

  const enableVoice = useCallback(async () => {
    if (!languageEngagedRef.current) {
      setMicStatus(micText(languageModeRef.current, "pickLanguageFirst"));
      return;
    }

    setNeedsMicUnlock(false);

    if (!voiceSupported || !recognitionRef.current) {
      setMicStatus("Voice recognition is not available in this browser. Please use Chrome.");
      return;
    }

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch {
      setNeedsMicUnlock(true);
      setVoiceActive(false);
      voiceActiveRef.current = false;
      orbStateRef.current = "idle";
      setOrbState("idle");
      setMicStatus("Microphone permission is blocked. Click the lock icon in Chrome and allow microphone.");
      return;
    }

    setVoiceActive(true);
    voiceActiveRef.current = true;

    if (!hasWelcomed) {
      setHasWelcomed(true);
      const welcome = welcomeForLanguage(languageModeRef.current);
      setMessages((prev) =>
        prev.length <= 1 && prev[0]?.role === "ai"
          ? [{ role: "ai", text: welcome.text }]
          : prev.some((m) => m.text === welcome.text)
            ? prev
            : [...prev, { role: "ai", text: welcome.text }]
      );
      setMicStatus(micText(languageModeRef.current, "micReady"));
      orbStateRef.current = "listening";
      setOrbState("listening");
      suppressClarifyUntilRef.current = Date.now() + 90_000;
      speakRef.current(welcome.spoken, () => {
        startListeningRef.current();
      }, 400);
      return;
    }

    setMicStatus(micText(languageModeRef.current, "micReady"));
    orbStateRef.current = "listening";
    setOrbState("listening");
    window.setTimeout(() => startListeningRef.current(), 250);
  }, [hasWelcomed, voiceSupported]);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    setVoiceSupported(true);
    setNeedsMicUnlock(true);

    const recognition = new SpeechRecognition();
    recognition.lang = recognitionLangFor(languageModeRef.current);
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListeningRef.current = true;
      if (isSpeakingRef.current) {
        setMicStatus(micText(languageModeRef.current, "listeningForStop"));
        return;
      }
      setMicStatus(micText(languageModeRef.current, "listening"));
      if (orbStateRef.current !== "thinking" && orbStateRef.current !== "speaking") {
        orbStateRef.current = "listening";
        setOrbState("listening");
      }
    };

    recognition.onresult = (event: any) => {
      let finalTranscript = "";
      let interimTranscript = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += text;
        } else {
          interimTranscript += text;
        }
      }
      const heard = (finalTranscript || interimTranscript).trim();
      if (heard && isSpeakingRef.current) {
        if (isStopCommand(heard)) {
          handlingTranscriptRef.current = true;
          pendingTranscriptRef.current = "";
          isListeningRef.current = false;
          stopCurrentSpeechRef.current(heard);
          try {
            intentionalAbortRef.current = true;
            recognition.abort();
          } catch {
            // ignore
          }
        }
        return;
      }

      if (heard) {
        lastClarifyPromptAtRef.current = 0;
        pendingTranscriptRef.current = heard;
        setLastHeard(heard);
        setMicStatus(micText(languageModeRef.current, "heard", heard));
      }

      const transcript = finalTranscript.trim();
      if (!transcript) return;

      try {
        recognition.stop();
      } catch {
        // ignore
      }
      submitTranscriptRef.current(transcript);
    };

    recognition.onspeechend = () => {
      if (!isListeningRef.current || isSpeakingRef.current) return;
      setMicStatus("Processing speech...");
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    };

    recognition.onend = () => {
      isListeningRef.current = false;
      if (!voiceActiveRef.current) return;

      // While JARVIS speaks, keep a light interrupt mic loop for "stop" / "chup"
      if (isSpeakingRef.current && voiceActiveRef.current) {
        scheduleInterruptListeningRef.current(350);
        return;
      }

      if (isSpeakingRef.current || orbStateRef.current === "speaking") {
        return;
      }
      if (orbStateRef.current === "thinking") return;

      const pendingTranscript = pendingTranscriptRef.current.trim();
      if (pendingTranscript && !handlingTranscriptRef.current && pendingTranscript.length >= 2) {
        pendingTranscriptRef.current = "";
        submitTranscriptRef.current(pendingTranscript);
        return;
      }

      if (Date.now() < suppressClarifyUntilRef.current) {
        scheduleResumeListeningRef.current(400);
        return;
      }

      const now = Date.now();
      if (now - lastClarifyPromptAtRef.current > 25_000) {
        lastClarifyPromptAtRef.current = now;
        setMicStatus(micText(languageModeRef.current, "notHeard"));
        // Wait quietly — customer may be reading the menu.
      }

      orbStateRef.current = "listening";
      setOrbState("listening");
      scheduleResumeListeningRef.current(800);
    };

    recognition.onerror = (event: any) => {
      isListeningRef.current = false;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setNeedsMicUnlock(true);
        setVoiceActive(false);
        voiceActiveRef.current = false;
        orbStateRef.current = "idle";
        setOrbState("idle");
        setMicStatus("Microphone permission is blocked. Allow mic access in Chrome.");
        return;
      }
      if (event.error === "aborted") {
        const wasIntentional = intentionalAbortRef.current;
        intentionalAbortRef.current = false;
        if (isSpeakingRef.current || orbStateRef.current === "speaking") {
          return;
        }
        if (wasIntentional) return;
        if (voiceActiveRef.current) {
          setMicStatus("Listening will resume...");
          scheduleResumeListeningRef.current(700);
        }
        return;
      }
      if (event.error === "no-speech") {
        if (isSpeakingRef.current) {
          setMicStatus(micText(languageModeRef.current, "listeningForStop"));
          window.setTimeout(() => startListeningRef.current(true), 300);
          return;
        }
        if (Date.now() < suppressClarifyUntilRef.current) {
          scheduleResumeListeningRef.current(500);
          return;
        }

        const now = Date.now();
        if (now - lastClarifyPromptAtRef.current > 20_000) {
          lastClarifyPromptAtRef.current = now;
          setMicStatus("I did not hear anything clearly.");
          scheduleResumeListeningRef.current(500);
          return;
        }
        scheduleResumeListeningRef.current(500);
        return;
      }
      setMicStatus(`Mic issue: ${event.error}. Trying again...`);
      if (voiceActiveRef.current && !isSpeakingRef.current) {
        orbStateRef.current = "listening";
        setOrbState("listening");
        scheduleResumeListeningRef.current(event.error === "no-speech" ? 300 : 900);
      }
    };

    recognitionRef.current = recognition;
    return () => {
      clearResumeTimer();
      recognition.abort();
    };
  }, [clearResumeTimer]);

  useEffect(() => {
    if (recognitionRef.current) {
      recognitionRef.current.lang = recognitionLangFor(languageMode);
    }
  }, [languageMode]);

  useEffect(() => {
    if (!voiceActive) return;

    const watchdog = window.setInterval(() => {
      if (!voiceActiveRef.current) return;
      if (isSpeakingRef.current || orbStateRef.current === "thinking" || orbStateRef.current === "speaking") return;
      if (isListeningRef.current) return;
      startListeningRef.current(false);
    }, 2500);

    return () => window.clearInterval(watchdog);
  }, [voiceActive]);

  const changeAvatarGender = useCallback(
    (gender: AvatarGender) => {
      if (gender === avatarGenderRef.current) return;

      const wasSpeaking = isSpeakingRef.current;
      hardCancelSpeech();
      preferredVoiceRef.current = null;

      setAvatarGender(gender);
      avatarGenderRef.current = gender;
      saveStoredAvatarGender(gender);

      if (typeof window !== "undefined" && window.speechSynthesis) {
        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          preferredVoiceRef.current = pickBestSpeechVoice(
            voices,
            languageModeRef.current,
            gender
          );
        }
      }

      // If voice was mid-sentence, resume listening with the new voice profile.
      if (wasSpeaking && voiceActiveRef.current) {
        orbStateRef.current = "listening";
        setOrbState("listening");
        setMicStatus(micText(languageModeRef.current, "waitingSilent"));
        window.setTimeout(() => startListeningRef.current(), 220);
      }
    },
    [hardCancelSpeech]
  );

  const changeLanguage = useCallback(
    (lang: AssistantLanguage) => {
      const wasEngaged = languageEngagedRef.current;
      const previousLang = languageModeRef.current;
      const switchingMidSession = wasEngaged && previousLang !== lang;
      const firstEngage = !wasEngaged;

      hardCancelSpeech();
      stopListening(true);
      clearResumeTimer();
      preferredVoiceRef.current = null;

      setLanguageMode(lang);
      languageModeRef.current = lang;
      languageEngagedRef.current = true;
      setLanguageEngaged(true);
      saveStoredLanguage(lang);

      if (recognitionRef.current) {
        recognitionRef.current.lang = recognitionLangFor(lang);
      }

      const phrase = switchingMidSession ? LANGUAGE_SWITCH_ACK[lang] : WELCOME_BY_LANG[lang];

      setMessages((prev) => {
        const onlyHint =
          prev.length <= 1 &&
          prev[0]?.role === "ai" &&
          (prev[0].text === SELECT_LANGUAGE_HINT ||
            prev[0].text === WELCOME_BY_LANG[previousLang].text);
        if (onlyHint || firstEngage) {
          return [{ role: "ai", text: phrase.text }];
        }
        return [...prev, { role: "ai", text: phrase.text }];
      });

      setMicStatus(micText(lang, "languageSelected"));
      suppressClarifyUntilRef.current = Date.now() + 90_000;

      // Setup overlay: greet after mic unlock, not on silent re-engage from storage
      if (firstEngage && needsMicUnlock) {
        setHasWelcomed(false);
        return;
      }

      setHasWelcomed(true);
      speakRef.current(
        phrase.spoken,
        () => {
          if (voiceActiveRef.current) {
            orbStateRef.current = "listening";
            setOrbState("listening");
            startListeningRef.current();
          } else {
            orbStateRef.current = "idle";
            setOrbState("idle");
          }
        },
        400
      );
    },
    [clearResumeTimer, hardCancelSpeech, stopListening, needsMicUnlock]
  );

  const toggleVoice = useCallback(() => {
    if (voiceActive) {
      setVoiceActive(false);
      voiceActiveRef.current = false;
      clearResumeTimer();
      stopListening(true);
      isSpeakingRef.current = false;
      window.speechSynthesis?.cancel();
      orbStateRef.current = "idle";
      setOrbState("idle");
    } else {
      enableVoice();
    }
  }, [voiceActive, clearResumeTimer, stopListening, enableVoice]);

  const lastAiMessage = [...messages].reverse().find((m) => m.role === "ai");

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-transparent">
      {/* Header — compact toolbar (z-30 keeps Voice/language menu above the avatar) */}
      <div className="relative z-30 shrink-0 border-b border-kiosk bg-kiosk-header/95 px-[var(--kiosk-page-x)] py-2 backdrop-blur-md lg:px-4">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-domino-blue/40 to-transparent" />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-[family-name:var(--font-orbitron)] text-xs font-black uppercase leading-none tracking-[0.16em] text-kiosk sm:text-sm">
              AI Assistant
            </h2>
            <p className="mt-0.5 truncate text-[9px] font-semibold uppercase tracking-[0.18em] text-domino-blue sm:text-[10px]">
              Domino&apos;s voice order
            </p>
          </div>

          <div className="relative z-20 flex shrink-0 items-center gap-1.5">
            {!needsMicUnlock && (
              <AssistantSettingsMenu
                avatarGender={avatarGender}
                languageMode={languageMode}
                languageEngaged={languageEngaged}
                onAvatarChange={changeAvatarGender}
                onLanguageChange={changeLanguage}
              />
            )}

            <div
              title={engineLabel[aiEngine]}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full border shadow-kiosk-sm",
                isLlmEngine
                  ? "border-domino-blue/35 bg-domino-blue/10"
                  : "border-emerald-500/30 bg-emerald-500/10"
              )}
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  isLlmEngine
                    ? "animate-pulse bg-domino-blue-light shadow-[0_0_8px_rgba(14,165,233,0.85)]"
                    : "animate-pulse bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                )}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Setup gate — solid cover so avatar glow cannot bleed through language picker */}
      {needsMicUnlock && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-kiosk-surface-solid px-4 py-6">
          <AssistantSettingsMenu
            variant="panel"
            avatarGender={avatarGender}
            languageMode={languageMode}
            languageEngaged={languageEngaged}
            onAvatarChange={changeAvatarGender}
            onLanguageChange={changeLanguage}
          />
          <button
            type="button"
            onClick={enableVoice}
            disabled={!languageEngaged}
            className={cn(
              "relative z-10 flex flex-col items-center gap-3 transition-opacity",
              !languageEngaged && "cursor-not-allowed opacity-50"
            )}
          >
            <div
              className={cn(
                "flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-domino-blue to-domino-red shadow-[0_0_40px_rgba(0,100,145,0.5)]",
                languageEngaged && "animate-pulse"
              )}
            >
              <Mic className="h-8 w-8 text-white" />
            </div>
            <p className="font-[family-name:var(--font-orbitron)] text-sm font-bold tracking-widest text-kiosk">
              {languageEngaged ? "TAP TO ENABLE VOICE" : "SELECT LANGUAGE FIRST"}
            </p>
            <p className="max-w-xs text-center text-xs text-kiosk-muted">
              {languageEngaged
                ? "Your browser needs permission to use the microphone."
                : micText(languageMode, "pickLanguageFirst")}
            </p>
          </button>
        </div>
      )}

      {/* HUD visual — avatar + status only; speak controls stay pinned below */}
      {!needsMicUnlock && (
        <div className="kiosk-jarvis-hud relative z-0 flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-[var(--kiosk-page-x)] py-0.5">
          <AIOrb state={orbState} size="large" gender={avatarGender} />

          <motion.p
            key={`${languageEngaged}-${languageMode}-${STATUS_HEADLINE_BY_LANG[languageMode][orbState]}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-1.5 shrink-0 text-center font-[family-name:var(--font-orbitron)] text-[clamp(0.6875rem,3vw,0.875rem)] font-bold tracking-[0.08em] text-kiosk"
          >
            {!languageEngaged
              ? "SELECT LANGUAGE · زبان"
              : STATUS_HEADLINE_BY_LANG[languageMode][orbState]}
          </motion.p>
          <p className="mt-0.5 shrink-0 text-center text-[clamp(0.625rem,2.8vw,0.75rem)] text-kiosk-muted line-clamp-1">
            {!languageEngaged
              ? "EN · Roman · اردو — phir main usi zuban mein bolunga"
              : STATUS_SUB_BY_LANG[languageMode][orbState]}
          </p>
          {lastHeard && orbState === "listening" && (
            <p className="mt-1 max-w-[92%] shrink-0 text-center text-[clamp(0.625rem,2.6vw,0.6875rem)] leading-relaxed text-domino-blue-light/80 line-clamp-1">
              {micText(languageMode, "heard", lastHeard)}
            </p>
          )}
          {micStatus && (voiceActive || languageEngaged) && (
            <p className="mt-0.5 max-w-[92%] shrink-0 text-center text-[clamp(0.5625rem,2.4vw,0.625rem)] leading-relaxed text-kiosk-subtle line-clamp-1">
              {micStatus}
            </p>
          )}
          {lastAiMessage && !showChat && (
            <p className="mt-1 max-w-[92%] shrink-0 text-center text-[clamp(0.625rem,2.6vw,0.6875rem)] leading-relaxed text-kiosk-muted line-clamp-2">
              {lastAiMessage.text}
            </p>
          )}
        </div>
      )}

      {needsMicUnlock && <div className="min-h-0 flex-1" aria-hidden />}

      {/* Speak bar — always visible; never covered by conversation growth */}
      {!needsMicUnlock && (
        <div className="kiosk-speak-bar relative z-20 flex shrink-0 items-center justify-center gap-3 border-t border-kiosk bg-kiosk-surface/70 px-[var(--kiosk-page-x)] py-2 backdrop-blur-sm sm:gap-4 sm:py-2.5">
          <div className="hidden items-center gap-2 text-xs text-kiosk-muted lg:flex">
            <Activity className="h-3.5 w-3.5 text-domino-blue-light" />
            <span>Speak Now</span>
          </div>

          <button
            type="button"
            onClick={
              orbState === "listening"
                ? () => stopListening(true)
                : voiceActive
                  ? () => startListening()
                  : enableVoice
            }
            className={cn(
              "kiosk-touch relative flex items-center justify-center rounded-full transition-all",
              orbState === "listening"
                ? "bg-gradient-to-br from-domino-red to-domino-red-dark shadow-[0_0_30px_rgba(227,24,55,0.6)]"
                : "bg-gradient-to-br from-domino-blue to-domino-blue-dark shadow-[0_0_30px_rgba(0,100,145,0.5)]"
            )}
            aria-label={orbState === "listening" ? "Stop listening" : "Start listening"}
          >
            {orbState === "listening" ? (
              <Square className="h-6 w-6 fill-white text-white" />
            ) : (
              <Mic className="h-7 w-7 text-white" />
            )}
            {orbState === "listening" && (
              <span className="absolute inset-0 animate-ping rounded-full border-2 border-domino-red/50" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleVoice}
            className="flex items-center gap-1.5 text-[10px] text-kiosk-subtle hover:text-kiosk-muted sm:gap-2 sm:text-xs"
          >
            {voiceActive ? (
              <Square className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            ) : (
              <MicOff className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            )}
            <span className="hidden sm:inline">{voiceActive ? "Tap to Stop" : "Enable Voice"}</span>
          </button>
        </div>
      )}

      {/* Bottom panel — conversation scrolls inside a capped area so speak bar stays visible */}
      <div className="relative z-20 flex min-h-0 max-h-[min(42vh,18rem)] shrink-0 flex-col border-t border-kiosk bg-kiosk-chip/40 backdrop-blur-sm sm:max-h-[min(46vh,20rem)] lg:max-h-[min(48vh,22rem)]">
        <button
          type="button"
          onClick={() => setShowChat((v) => !v)}
          className="flex w-full shrink-0 items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wider text-kiosk-subtle hover:text-kiosk-muted sm:px-5 sm:py-2.5"
        >
          <span>Conversation ({messages.length})</span>
          <span>{showChat ? "▲" : "▼"}</span>
        </button>

        <AnimatePresence initial={false}>
          {showChat && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="min-h-0 overflow-hidden"
            >
              <div className="kiosk-chat-scroll space-y-2 overflow-y-auto px-3 pb-2 scrollbar-hide sm:px-4">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={cn(
                      "max-w-[90%] break-words rounded-xl px-3 py-2 text-xs leading-relaxed",
                      msg.role === "user"
                        ? "ml-auto bg-domino-blue/25 text-kiosk shadow-kiosk-sm"
                        : "mr-auto border border-kiosk bg-kiosk-card text-kiosk-muted shadow-kiosk-sm"
                    )}
                  >
                    {msg.text}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Quick chips — scroll horizontally on all sizes */}
        <div className="flex shrink-0 gap-2 overflow-x-auto px-3 pb-2 pt-1 scrollbar-hide sm:px-4">
          {QUICK_CHIPS[languageMode].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => handleSend(chip.message)}
              className="shrink-0 rounded-full border border-kiosk bg-kiosk-chip px-3 py-1 text-[11px] font-semibold text-domino-blue transition-colors hover:border-domino-red/40 hover:bg-domino-red/10 hover:text-domino-red"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Text input */}
        <form
          className="flex shrink-0 items-center gap-2 border-t border-kiosk px-3 py-2.5 sm:px-4 sm:py-3"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(input);
          }}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='Try: "Order 1 pepperoni pizza"'
            className="h-9 min-w-0 flex-1 rounded-lg border border-kiosk bg-kiosk-input px-3 text-sm text-kiosk placeholder:text-kiosk-subtle focus:border-domino-red/50 focus:outline-none focus:ring-2 focus:ring-domino-blue/20"
          />
          <Button
            type="submit"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-lg"
            disabled={!input.trim()}
            aria-label="Send message"
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        </form>
      </div>
    </div>
  );
}
