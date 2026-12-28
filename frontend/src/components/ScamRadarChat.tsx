"use client";

import { useEffect, useRef, useState } from "react";
import {
  Globe2,
  Loader2,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ChatTurn, chatWithAiApi } from "@/lib/api";

const LANGUAGES = [
  { label: "English", code: "en-IN" },
  { label: "Hindi", code: "hi-IN" },
];

const QUICK_PROMPTS = [
  "How to use ScamRadar?",
  "Yeh app kaise use karein?",
  "ये ऐप कैसे इस्तेमाल करें?",
  "I clicked a fake KYC link!",
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export default function ScamRadarChat() {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState("English");
  const [speakerOn, setSpeakerOn] = useState(true);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      role: "assistant",
      content:
        "Hi! I'm ScamRadar AI. Ask me how to use this app or check any scam problem — type or tap the mic to speak in English, Hindi, or Hinglish!",
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  function getLangCode(sampleText = "") {
    if (/[\u0900-\u097F]/.test(sampleText)) {
      return "hi-IN";
    }
    return LANGUAGES.find((l) => l.label === language)?.code || "en-IN";
  }

  function stopSpeaking() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  function toggleSpeaker() {
    setSpeakerOn((prev) => {
      if (prev) stopSpeaking();
      return !prev;
    });
  }

  function speakText(text: string) {
    if (!speakerOn || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const clean = text.replace(/\*\*/g, "").replace(/[•😊]/g, "");
    const targetLang = getLangCode(clean);
    const utter = new SpeechSynthesisUtterance(clean);
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.split("-")[0].toLowerCase())) ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ||
      voices.find((v) => v.default) ||
      voices[0];
    if (preferred) {
      utter.voice = preferred;
      utter.lang = preferred.lang;
    } else {
      utter.lang = targetLang;
    }
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  }

  function toggleVoiceInput() {
    if (typeof window === "undefined") return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "Voice typing is not supported in this browser. Please use Google Chrome or Edge, or type your question below.",
        },
      ]);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = getLangCode();
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  }

  async function sendMessage(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const nextMessages: ChatTurn[] = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await chatWithAiApi({
        message: text,
        history: messages.slice(-8),
        language,
      });
      setMessages((prev) => [...prev, { role: "assistant", content: res.reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "I couldn't reach the backend server right now. Please make sure the ScamRadar backend is running on port 8000.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="no-print fixed bottom-5 right-5 z-50">
      {/* Floating 3D Chatbot Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex items-center gap-2.5 rounded-full border border-cyan-400/50 bg-[#091020]/95 p-1.5 pr-4 text-sm font-semibold text-white shadow-[0_0_28px_rgba(6,182,212,0.45)] backdrop-blur-md transition hover:scale-105 hover:border-cyan-300"
          aria-label="Open ScamRadar AI Assistant"
        >
          <div className="relative h-12 w-12 overflow-hidden rounded-full border border-cyan-400/60 bg-[#091020] shadow-[0_0_18px_rgba(34,211,238,0.45)]">
            <img
              src="/scamradar-ai-3d.jpg"
              alt="ScamRadar AI 3D Icon"
              className="h-full w-full object-cover transition duration-300 group-hover:scale-110"
            />
          </div>
          <div className="text-left leading-tight">
            <div className="text-xs font-bold text-white">Ask ScamRadar AI</div>
            <div className="text-[10px] font-medium text-cyan-300">English • Hindi • Hinglish</div>
          </div>
        </button>
      )}

      {/* Chat Drawer */}
      {open && (
        <div className="flex h-[540px] w-[355px] max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-cyan-500/40 bg-[#091020] shadow-[0_20px_60px_rgba(0,0,0,0.7)] sm:w-[400px]">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-[#0d162c] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-cyan-400/50 bg-[#091020] shadow-[0_0_12px_rgba(34,211,238,0.35)]">
                <img
                  src="/scamradar-ai-3d.jpg"
                  alt="ScamRadar AI"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-white">ScamRadar AI</div>
                <div className="truncate text-[10px] text-slate-400">
                  English • Hindi • Hinglish
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* Language Selector */}
              <div className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-1.5 py-1">
                <Globe2 className="h-3 w-3 text-cyan-400" />
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="bg-transparent text-[11px] text-slate-200 focus:outline-none"
                  aria-label="Reply language"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.label} value={l.label} className="bg-slate-900">
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Speaker ON / OFF Toggle at Top */}
              <button
                type="button"
                onClick={toggleSpeaker}
                title={speakerOn ? "Turn speaker off" : "Turn speaker on"}
                aria-label={speakerOn ? "Turn speaker off" : "Turn speaker on"}
                className={`flex h-7 w-7 items-center justify-center rounded-md border transition ${
                  speakerOn
                    ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25"
                    : "border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25"
                }`}
              >
                {speakerOn ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setOpen(false);
                }}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Muted Banner when speaker is OFF */}
          {!speakerOn && (
            <div className="border-b border-red-500/20 bg-red-500/10 px-3 py-1 text-center text-[10px] text-red-300">
              Speaker is muted — tap the speaker icon above to turn audio back on.
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[86%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.role === "user"
                      ? "bg-gradient-to-r from-red-600 to-orange-600 text-white"
                      : "border border-slate-800 bg-[#101a32] text-slate-100"
                  }`}
                >
                  {m.content.replace(/\*\*/g, "")}
                </div>
                {m.role === "assistant" && speakerOn && (
                  <button
                    type="button"
                    onClick={() => speakText(m.content)}
                    className="mt-1 inline-flex items-center gap-1 px-1 text-[10px] text-slate-400 hover:text-cyan-300"
                  >
                    <Volume2 className="h-3 w-3" />
                    Listen
                  </button>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-cyan-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Thinking...
              </div>
            )}
          </div>

          {/* Starter Chips */}
          {messages.length <= 2 && (
            <div className="flex flex-wrap gap-1.5 border-t border-slate-800/70 px-3 py-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="rounded-full border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-[10px] text-slate-300 hover:border-cyan-500/50 hover:text-white"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 border-t border-slate-800 bg-[#0d162c] p-3"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              title={listening ? "Stop listening" : "Speak your question"}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                listening
                  ? "animate-pulse border-red-400 bg-red-500/20 text-red-300"
                  : "border-slate-700 bg-slate-900 text-cyan-300 hover:border-cyan-500/50"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                listening ? "Listening..." : "Type or speak in English, Hindi or Hinglish..."
              }
              className="w-full rounded-xl border border-slate-700 bg-[#070d1c] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
            />

            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-600 text-white hover:bg-cyan-500 disabled:opacity-50"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
