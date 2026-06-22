"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, Mic, MicOff, Send, Square } from "lucide-react";
import { AIOrb, type OrbState } from "@/components/kiosk/AIOrb";
import { Button } from "@/components/ui/button";
import { useCart } from "@/context/CartContext";
import { sendAICommand, fetchAIHealth } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { AIAction, ChatMessage, LLMProvider } from "@/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type SpeechRecognitionType = any;

interface AIAssistantProps {
  onAction: (action: AIAction) => void;
}

const WELCOME =
  "Hi! I'm JARVIS, your ordering assistant. Just say show pizzas or add a pepperoni pizza.";

const WELCOME_SPOKEN =
  "Hi, I'm JARVIS, your ordering assistant. Say show pizzas, or add a pepperoni pizza.";

const STOP_WORDS = [
  "stop",
  "stop it",
  "stop speaking",
  "be quiet",
  "quiet",
  "pause",
  "bas",
  "band karo",
  "ruk jao",
  "ruk ja",
  "khamosh",
];

const RUDE_STOP_WORDS = [
  "shut up",
  "shutup",
  "shut-up",
  "chup",
  "chup karo",
  "chup ho jao",
  "chup raho",
];

function normalizeCommand(text: string): string {
  return text.toLowerCase().replace(/[^\w\s'-]/g, " ").replace(/\s+/g, " ").trim();
}

function isStopCommand(text: string): boolean {
  const normalized = normalizeCommand(text);
  return [...STOP_WORDS, ...RUDE_STOP_WORDS].some((phrase) => normalized === phrase || normalized.includes(phrase));
}

function isRudeStopCommand(text: string): boolean {
  const normalized = normalizeCommand(text);
  return RUDE_STOP_WORDS.some((phrase) => normalized === phrase || normalized.includes(phrase));
}

/** Shorter voice line for long on-screen replies — Chrome TTS fails on huge strings. */
function textForSpeech(text: string): string {
  if (text.trim() === WELCOME) return WELCOME_SPOKEN;

  const trimmed = text.trim();
  if (trimmed.length <= 180) return trimmed;

  const listIntro = trimmed.match(/^We have \d+ [^:]+/);
  if (listIntro) {
    return `${listIntro[0]}. Check the screen for the full list.`;
  }

  const sentence = trimmed.match(/^[^.!?]+[.!?]/)?.[0]?.trim();
  if (sentence && sentence.length >= 20) return sentence;

  return `${trimmed.slice(0, 160).trim()}... Check the screen for details.`;
}

function waitForVoices(timeoutMs = 800): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      resolve([]);
      return;
    }

    const existing = window.speechSynthesis.getVoices();
    if (existing.length > 0) {
      resolve(existing);
      return;
    }

    const timer = window.setTimeout(() => {
      window.speechSynthesis.removeEventListener("voiceschanged", onChange);
      resolve(window.speechSynthesis.getVoices());
    }, timeoutMs);

    const onChange = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) return;
      window.clearTimeout(timer);
      window.speechSynthesis.removeEventListener("voiceschanged", onChange);
      resolve(voices);
    };

    window.speechSynthesis.addEventListener("voiceschanged", onChange);
  });
}

function pickEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  return (
    voices.find((v) => v.lang.startsWith("en") && v.localService) ??
    voices.find((v) => v.lang.startsWith("en")) ??
    voices[0] ??
    null
  );
}

const STATUS_HEADLINE: Record<OrbState, string> = {
  idle: "READY TO ASSIST",
  listening: "I AM LISTENING...",
  thinking: "PROCESSING...",
  speaking: "SPEAKING...",
};

const STATUS_SUB: Record<OrbState, string> = {
  idle: "How can I help you order today?",
  listening: "Go ahead, I'm all ears.",
  thinking: "Analyzing your request...",
  speaking: "Here's what I found.",
};

export function AIAssistant({ onAction }: AIAssistantProps) {
  const { items } = useCart();
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "ai", text: WELCOME },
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

  const engineLabel: Record<LLMProvider, string> = {
    openai: "OpenAI",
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
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.getVoices();
    const loadVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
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
      pendingTranscriptRef.current = "";
      handlingTranscriptRef.current = false;
      setMicStatus("Listening...");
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
    (delayMs = 800) => {
      clearResumeTimer();
      if (!voiceActiveRef.current) return;
      if (isSpeakingRef.current) return;
      if (orbStateRef.current === "thinking" || orbStateRef.current === "speaking") return;

      resumeTimerRef.current = setTimeout(() => {
        if (!voiceActiveRef.current || isListeningRef.current || isSpeakingRef.current) return;
        startListeningRef.current();
      }, delayMs);
    },
    [clearResumeTimer]
  );

  scheduleResumeListeningRef.current = scheduleResumeListening;

  const stopCurrentSpeech = useCallback(
    (apologize = false, customerText?: string) => {
      clearResumeTimer();
      pendingTranscriptRef.current = "";
      handlingTranscriptRef.current = false;
      hardCancelSpeech();

      const nextState = voiceActiveRef.current ? "listening" : "idle";
      orbStateRef.current = nextState;
      setOrbState(nextState);
      setInput("");

      if (customerText) {
        setShowChat(true);
        setMessages((prev) => [
          ...prev,
          { role: "user", text: customerText },
          ...(apologize ? [{ role: "ai" as const, text: "Sorry, I'll stay quiet." }] : []),
        ]);
      }

      setMicStatus(apologize ? "Stopped speaking." : "Speech stopped.");
      if (voiceActiveRef.current) scheduleResumeListening(250);
    },
    [clearResumeTimer, hardCancelSpeech, scheduleResumeListening]
  );

  const speak = useCallback(
    (text: string, onDone?: () => void, resumeDelayMs = 1200) => {
      clearResumeTimer();
      hardCancelSpeech(false);
      const runId = ++speechRunIdRef.current;
      isSpeakingRef.current = true;
      orbStateRef.current = "speaking";
      setOrbState("speaking");

      if (typeof window === "undefined" || !window.speechSynthesis) {
        isSpeakingRef.current = false;
        orbStateRef.current = voiceActiveRef.current ? "listening" : "idle";
        onDone?.();
        scheduleResumeListening(resumeDelayMs);
        return;
      }

      const synth = window.speechSynthesis;
      if (voiceActiveRef.current) {
        addSpeechTimer(() => {
          if (speechRunIdRef.current === runId && isSpeakingRef.current) {
            startListeningRef.current(true);
          }
        }, 200);
      }

      void waitForVoices().then((voices) => {
        if (!isSpeakingRef.current || speechRunIdRef.current !== runId) return;

        const spoken = textForSpeech(text);
        const utterance = new SpeechSynthesisUtterance(spoken);
        currentUtteranceRef.current = utterance;
        utterance.rate = 0.95;
        const voice = pickEnglishVoice(voices);
        if (voice) utterance.voice = voice;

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
          if (currentUtteranceRef.current === utterance) {
            currentUtteranceRef.current = null;
          }
          isSpeakingRef.current = false;
          const nextState = voiceActiveRef.current ? "listening" : "idle";
          orbStateRef.current = nextState;
          setOrbState(nextState);
          onDone?.();
          scheduleResumeListening(resumeDelayMs);
        };

        utterance.onstart = () => {
          if (speechRunIdRef.current !== runId) return;
          isSpeakingRef.current = true;
          orbStateRef.current = "speaking";
          setOrbState("speaking");
          // Chrome bug: without pause/resume it often stops after a few words
          addSpeechTimer(() => {
            if (speechRunIdRef.current === runId && synth.speaking) {
              synth.pause();
              synth.resume();
            }
          }, 50);
          const fallbackMs = Math.min(12000, Math.max(2500, spoken.length * 80));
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
      });
    },
    [addSpeechTimer, hardCancelSpeech, scheduleResumeListening, clearResumeTimer]
  );

  const handleSend = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message) return;

      if (isStopCommand(message)) {
        stopCurrentSpeech(isRudeStopCommand(message), message);
        return;
      }

      pauseRecognitionForSpeech();
      clearResumeTimer();
      setInput("");
      setShowChat(true);
      setMessages((prev) => [...prev, { role: "user", text: message }]);
      orbStateRef.current = "thinking";
      setOrbState("thinking");
      setMicStatus(`Processing: ${message}`);

      try {
        const response = await sendAICommand(message, itemsRef.current, sessionIdRef.current);
        if (response.action?.type === "stop_speaking") {
          stopCurrentSpeech(false);
          if (response.reply) {
            setMessages((prev) => [...prev, { role: "ai", text: response.reply }]);
          }
          return;
        }
        setMessages((prev) => [...prev, { role: "ai", text: response.reply }]);
        if (response.action) onAction(response.action);
        setMicStatus("Command processed.");
        if (response.reply) speak(response.reply);
      } catch {
        const errorMsg = "Unable to reach the server. Please check the backend.";
        setMessages((prev) => [...prev, { role: "ai", text: errorMsg }]);
        const nextState = voiceActiveRef.current ? "listening" : "idle";
        orbStateRef.current = nextState;
        setOrbState(nextState);
        setMicStatus("Backend did not respond.");
        scheduleResumeListening(1000);
      }
    },
    [onAction, speak, pauseRecognitionForSpeech, clearResumeTimer, stopCurrentSpeech, scheduleResumeListening]
  );

  const handleSendRef = useRef(handleSend);
  handleSendRef.current = handleSend;
  const speakRef = useRef(speak);
  speakRef.current = speak;
  const stopCurrentSpeechRef = useRef(stopCurrentSpeech);
  stopCurrentSpeechRef.current = stopCurrentSpeech;
  const startListeningRef = useRef(startListening);
  startListeningRef.current = startListening;

  const enableVoice = useCallback(async () => {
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
      setMessages((prev) =>
        prev.some((m) => m.text === WELCOME) ? prev : [...prev, { role: "ai", text: WELCOME }]
      );
      setMicStatus("Mic ready. Speak now.");
      orbStateRef.current = "listening";
      setOrbState("listening");
      window.setTimeout(() => startListeningRef.current(), 250);
      return;
    }

    setMicStatus("Mic ready. Speak now.");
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
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListeningRef.current = true;
      if (isSpeakingRef.current) return;
      setMicStatus("Listening...");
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
          stopCurrentSpeechRef.current(isRudeStopCommand(heard), heard);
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
        setMicStatus(`Heard: ${heard}`);
      }

      const transcript = finalTranscript.trim();
      if (!transcript) return;

      handlingTranscriptRef.current = true;
      pendingTranscriptRef.current = "";
      isListeningRef.current = false;
      try {
        recognition.stop();
      } catch {
        // ignore
      }
      handleSendRef.current(transcript);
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
      if (isSpeakingRef.current) {
        setMicStatus("Listening for stop...");
        window.setTimeout(() => startListeningRef.current(true), 250);
        return;
      }
      if (orbStateRef.current === "thinking" || orbStateRef.current === "speaking") return;

      const pendingTranscript = pendingTranscriptRef.current.trim();
      if (pendingTranscript && !handlingTranscriptRef.current) {
        handlingTranscriptRef.current = true;
        pendingTranscriptRef.current = "";
        handleSendRef.current(pendingTranscript);
        return;
      }

      const now = Date.now();
      if (now - lastClarifyPromptAtRef.current > 9000) {
        lastClarifyPromptAtRef.current = now;
        setMicStatus("I did not catch that clearly.");
        speakRef.current("I didn't catch that. Please say the item name again, like add pepperoni pizza.");
        return;
      }

      orbStateRef.current = "listening";
      setOrbState("listening");
      scheduleResumeListeningRef.current(500);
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
        if (isSpeakingRef.current) {
          setMicStatus("Listening for stop...");
          window.setTimeout(() => startListeningRef.current(true), 500);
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
          setMicStatus("Listening for stop...");
          window.setTimeout(() => startListeningRef.current(true), 300);
          return;
        }
        const now = Date.now();
        if (now - lastClarifyPromptAtRef.current > 9000) {
          lastClarifyPromptAtRef.current = now;
          setMicStatus("I did not hear anything clearly.");
          speakRef.current("I didn't hear you clearly. Please repeat your order.");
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
      {needsMicUnlock && (
        <button
          type="button"
          onClick={enableVoice}
          className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/90 backdrop-blur-sm"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-domino-blue to-domino-red shadow-[0_0_40px_rgba(0,100,145,0.5)]">
            <Mic className="h-8 w-8 text-white" />
          </div>
          <p className="font-[family-name:var(--font-orbitron)] text-sm font-bold tracking-widest text-white">
            TAP TO ENABLE VOICE
          </p>
          <p className="max-w-xs text-center text-xs text-slate-400">
            Your browser needs permission to use the microphone.
          </p>
        </button>
      )}

      {/* Header */}
      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-domino-blue/20 px-[var(--kiosk-page-x)] py-3 lg:items-center lg:px-5 lg:py-4">
        <div className="min-w-0">
          <h2 className="font-[family-name:var(--font-orbitron)] text-base font-bold tracking-[0.15em] text-white sm:text-lg sm:tracking-[0.2em]">
            JARVIS
          </h2>
          <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-domino-blue-light/80 sm:text-[10px] sm:tracking-[0.25em]">
            AI Order Assistant
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
          <Activity className="hidden h-4 w-4 text-domino-blue-light/60 sm:block" />
          <div
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1",
              isLlmEngine
                ? "border-domino-blue-light/40 bg-domino-blue/20"
                : "border-emerald-500/30 bg-emerald-500/10"
            )}
          >
            <span
              className={cn(
                "h-2 w-2 animate-pulse rounded-full",
                isLlmEngine
                  ? "bg-domino-blue-light shadow-[0_0_8px_rgba(14,165,233,0.8)]"
                  : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
              )}
            />
            <span
              className={cn(
                "text-[10px] font-bold uppercase tracking-wider",
                isLlmEngine ? "text-domino-blue-light" : "text-emerald-400"
              )}
            >
              {engineLabel[aiEngine]}
            </span>
          </div>
        </div>
      </div>

      {/* HUD visual — fluid size via CSS vars + ResizeObserver */}
      <div className="kiosk-jarvis-hud flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-[var(--kiosk-page-x)] py-1">
        <AIOrb state={orbState} size="large" />

        <motion.p
          key={STATUS_HEADLINE[orbState]}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-2 shrink-0 text-center font-[family-name:var(--font-orbitron)] text-[clamp(0.6875rem,3vw,0.875rem)] font-bold tracking-[0.08em] text-white"
        >
          {STATUS_HEADLINE[orbState]}
        </motion.p>
        <p className="mt-0.5 shrink-0 text-center text-[clamp(0.625rem,2.8vw,0.75rem)] text-slate-400">
          {STATUS_SUB[orbState]}
        </p>
        {lastHeard && orbState === "listening" && (
          <p className="mt-1 max-w-[92%] shrink-0 text-center text-[clamp(0.625rem,2.6vw,0.6875rem)] leading-relaxed text-domino-blue-light/80 line-clamp-2">
            Heard: {lastHeard}
          </p>
        )}
        {micStatus && voiceActive && (
          <p className="mt-1 max-w-[92%] shrink-0 text-center text-[clamp(0.5625rem,2.4vw,0.625rem)] leading-relaxed text-slate-500 line-clamp-2">
            {micStatus}
          </p>
        )}

        {/* Last AI reply preview */}
        {lastAiMessage && !showChat && (
          <p className="mt-1.5 max-w-[92%] shrink-0 text-center text-[clamp(0.625rem,2.6vw,0.6875rem)] leading-relaxed text-slate-500 line-clamp-2">
            {lastAiMessage.text}
          </p>
        )}

        {/* Mic controls */}
        <div className="mt-2 flex shrink-0 items-center gap-3 lg:mt-3 lg:gap-4">
          <div className="hidden items-center gap-2 text-xs text-slate-500 lg:flex">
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
            className="flex items-center gap-1.5 text-[10px] text-slate-500 hover:text-slate-300 sm:gap-2 sm:text-xs"
          >
            {voiceActive ? <Square className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> : <MicOff className="h-3 w-3 sm:h-3.5 sm:w-3.5" />}
            <span className="hidden sm:inline">{voiceActive ? "Tap to Stop" : "Enable Voice"}</span>
          </button>
        </div>
      </div>

      {/* Bottom panel */}
      <div className="shrink-0 border-t border-domino-blue/20">
        <button
          type="button"
          onClick={() => setShowChat((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-300 sm:px-5 sm:py-2.5"
        >
          <span>Conversation ({messages.length})</span>
          <span>{showChat ? "▲" : "▼"}</span>
        </button>

        <AnimatePresence>
          {showChat && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 120, opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden max-sm:h-[100px]"
            >
              <div className="h-[120px] space-y-2 overflow-y-auto px-3 pb-2 scrollbar-hide max-sm:h-[100px] sm:px-4">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={cn(
                      "max-w-[90%] rounded-xl px-3 py-2 text-xs leading-relaxed",
                      msg.role === "user"
                        ? "ml-auto bg-domino-blue/30 text-blue-100"
                        : "mr-auto border border-domino-blue/20 bg-black/40 text-slate-300"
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

        {/* Quick chips */}
        <div className="flex gap-2 overflow-x-auto px-3 pb-2 pt-1 scrollbar-hide sm:px-4">
          {["Show pizzas", "Best sellers", "Checkout"].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => handleSend(chip)}
              className="shrink-0 rounded-full border border-domino-blue/30 bg-domino-blue/10 px-3 py-1 text-[11px] font-semibold text-domino-blue-light transition-colors hover:border-domino-red/40 hover:bg-domino-red/10 hover:text-white"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Text input */}
        <form
          className="flex items-center gap-2 border-t border-domino-blue/15 px-3 py-2.5 sm:px-4 sm:py-3"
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
            className="h-9 flex-1 rounded-lg border border-domino-blue/25 bg-black/50 px-3 text-sm text-white placeholder:text-slate-600 focus:border-domino-red/50 focus:outline-none"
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
