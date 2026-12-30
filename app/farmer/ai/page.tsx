'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Bot,
  Send,
  Sparkles,
  Trash2,
  CheckCircle2,
  ChevronLeft,
  Loader2,
  Cpu,
  MapPin,
  Mic,
  MicOff,
  Volume2,
  TrendingUp,
  AlertCircle,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';

interface AIMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  isError?: boolean;
}

const QUICK_PROMPTS = [
  'Best crops to grow in my current location?',
  'Latest APMC market price for Tomato & Onion?',
  'Check my latest IoT soil moisture & weather advice',
  'How to control leaf curl pest organically on Chilli?',
  'What products & orders do I currently have?',
];

function renderInlineBold(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAIText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-800 break-words">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (/^#{1,3}\s+/.test(line)) {
          const heading = line.replace(/^#{1,3}\s+/, '');
          return (
            <h4 key={idx} className="font-extrabold text-emerald-900 text-sm pt-1">
              {renderInlineBold(heading)}
            </h4>
          );
        }

        if (/^[-*•]\s+/.test(line)) {
          const body = line.replace(/^[-*•]\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
              <div className="flex-1">{renderInlineBold(body)}</div>
            </div>
          );
        }

        const numMatch = line.match(/^(\d+[.)])\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="font-bold text-emerald-700 text-xs mt-0.5 shrink-0">{numMatch[1]}</span>
              <div className="flex-1">{renderInlineBold(numMatch[2])}</div>
            </div>
          );
        }

        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export default function AIFarmAgronomistPage() {
  const { user, currentLocation } = useMarketplace();

  const profileLocation = [user?.villageOrCity, user?.district, user?.state]
    .filter(Boolean)
    .join(', ');
  const locText = currentLocation || profileLocation || 'Karnataka';

  const makeWelcome = useCallback(() => {
    const targetName = user?.name || 'Farmer';
    return `Namaste ${targetName}! I am your AgriSmart AI Farm Agronomist powered by Google Gemini. Ask me about crops for ${locText}, live IoT soil readings, official daily AGMARKNET mandi rates, pest management, or your farm orders and listings.`;
  }, [user?.name, locText]);

  const [messages, setMessages] = useState<AIMessage[]>([
    {
      id: 'welcome-init',
      sender: 'ai',
      text: makeWelcome(),
      timestamp: 'Now',
    },
  ]);

  const [inputPrompt, setInputPrompt] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [liveMoisture, setLiveMoisture] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const didRunQueryParamRef = useRef(false);

  useEffect(() => {
    setMessages((prev) => {
      const hasConversation = prev.some((m) => m.sender === 'user');
      if (hasConversation) return prev;
      return [
        {
          id: 'welcome-init',
          sender: 'ai',
          text: makeWelcome(),
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
    });
  }, [makeWelcome]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    let active = true;
    fetch('/api/iot/live')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        const m = data?.sensors?.soilMoisture?.value ?? data?.sensors?.soilMoisture?.lastKnown;
        if (typeof m === 'number' && Number.isFinite(m)) setLiveMoisture(m);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSendMessage = useCallback(
    async (textToSend?: string) => {
      const text = (textToSend ?? inputPrompt).trim();
      if (!text || isTyping || cooldown > 0) return;

      const userMsg: AIMessage = {
        id: `user-${Date.now()}`,
        sender: 'user',
        text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      const historyPayload = messages
        .filter((m) => !m.id.startsWith('welcome-') && !m.isError)
        .slice(-10)
        .map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.text,
        }));

      setMessages((prev) => [...prev, userMsg]);
      if (!textToSend) setInputPrompt('');
      setIsTyping(true);
      setVoiceError('');

      try {
        const res = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: historyPayload,
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (res.status === 429) {
          const retryAfter = Number(res.headers.get('Retry-After')) || 30;
          setCooldown(retryAfter);
          throw new Error(
            data.error ||
              `Gemini free-tier quota cooldown: please wait ${retryAfter}s before sending the next message.`
          );
        }

        if (!res.ok) {
          throw new Error(data.error || 'AI Farm Agronomist request failed.');
        }

        const reply =
          data.reply || 'I could not generate a response. Please try again.';

        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            sender: 'ai',
            text: reply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } catch (e: any) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            sender: 'ai',
            text: e?.message || 'AI provider temporarily unavailable.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            isError: true,
          },
        ]);
      } finally {
        setIsTyping(false);
      }
    },
    [inputPrompt, isTyping, cooldown, messages]
  );

  useEffect(() => {
    if (didRunQueryParamRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    if (q && q.trim()) {
      didRunQueryParamRef.current = true;
      setInputPrompt(q.trim());
    }
  }, []);

  const handleClearChat = () => {
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: 'ai',
        text: makeWelcome(),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const toggleVoiceInput = () => {
    if (typeof window === 'undefined') return;
    setVoiceError('');

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Voice dictation is not supported in this browser.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || '';
      if (transcript.trim()) {
        setInputPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const speakReply = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ''));
    utter.lang = 'en-IN';
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="max-w-4xl mx-auto h-[calc(100dvh-10.5rem)] lg:h-[calc(100dvh-6.5rem)] min-h-[520px] flex flex-col bg-gradient-to-br from-emerald-50/60 via-white to-teal-50/40 rounded-3xl border border-emerald-200/80 shadow-xl overflow-hidden">
      {/* Top Header */}
      <div className="p-3.5 sm:p-5 border-b border-emerald-800/20 bg-gradient-to-r from-emerald-900 via-teal-900 to-emerald-950 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/farmer"
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
            aria-label="Back to Farmer Dashboard"
          >
            <ChevronLeft className="w-4 h-4" />
          </Link>
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-400 to-teal-300 p-0.5 shadow-md shrink-0">
            <div className="w-full h-full bg-slate-900 rounded-2xl flex items-center justify-center text-emerald-400">
              <Bot className="w-5 h-5" />
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-extrabold text-sm sm:text-base tracking-tight truncate">
                AI Farm Agronomist
              </h1>
              <span className="text-[10px] font-mono font-bold bg-emerald-500/25 text-emerald-200 px-2 py-0.5 rounded-full border border-emerald-400/30">
                Smart • Gemini
              </span>
            </div>
            <p className="text-[11px] text-emerald-100/85 truncate">
              Gemini Agronomist • Live MySQL, IoT Telemetry &amp; AGMARKNET Rates
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClearChat}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors"
          title="Clear Chat"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Clear Chat</span>
        </button>
      </div>

      {/* Live Context Strip */}
      <div className="px-4 py-2 bg-emerald-50/90 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-900 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 font-semibold">
            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
            Location: <strong>{locText}</strong>
          </span>
          {liveMoisture !== null && (
            <span className="inline-flex items-center gap-1 font-mono bg-white px-2 py-0.5 rounded-full border border-emerald-200 text-emerald-800">
              <Cpu className="w-3 h-3 text-emerald-600" />
              Soil {liveMoisture.toFixed(1)}%
            </span>
          )}
        </div>
        <Link href="/farmer/market-prices" className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline">
          <TrendingUp className="w-3 h-3" />
          Mandi Rates
        </Link>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex items-end gap-2.5 ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {m.sender === 'ai' && (
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                  m.isError
                    ? 'bg-rose-100 text-rose-700 border border-rose-200'
                    : 'bg-emerald-600 text-white'
                }`}
              >
                {m.isError ? <AlertCircle className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>
            )}

            <div
              className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 shadow-xs ${
                m.sender === 'user'
                  ? 'bg-emerald-600 text-white rounded-br-sm'
                  : m.isError
                  ? 'bg-rose-50 border border-rose-200 text-rose-900 rounded-bl-sm'
                  : 'bg-white border border-slate-200/90 text-slate-800 rounded-bl-sm'
              }`}
            >
              {m.sender === 'user' ? (
                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{m.text}</p>
              ) : (
                <FormattedAIText text={m.text} />
              )}

              <div
                className={`mt-2 flex items-center justify-between gap-3 text-[10px] font-mono ${
                  m.sender === 'user' ? 'text-emerald-100' : 'text-slate-400'
                }`}
              >
                <span>{m.timestamp}</span>
                {m.sender === 'ai' && !m.isError && (
                  <button
                    type="button"
                    onClick={() => speakReply(m.text)}
                    className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-sans font-semibold"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>Read aloud</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        {isTyping && (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
            <div className="px-4 py-2.5 rounded-2xl bg-white border border-emerald-200 text-xs font-medium text-emerald-800 shadow-xs">
              Analyzing real farm, IoT &amp; mandi records...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Cooldown / Voice Warning */}
      {(cooldown > 0 || voiceError) && (
        <div className="px-4 py-2 bg-amber-50 border-t border-amber-200 text-xs font-medium text-amber-800 flex items-center gap-2 shrink-0">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            {voiceError ||
              `Gemini free-tier quota cooldown: please wait ${cooldown}s before sending the next message.`}
          </span>
        </div>
      )}

      {/* Quick Prompts */}
      <div className="px-3.5 sm:px-5 py-2.5 bg-slate-50/90 border-t border-slate-200/80 shrink-0">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
          <Sparkles className="w-3 h-3 text-emerald-600" />
          <span>Quick Questions</span>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={isTyping || cooldown > 0}
              onClick={() => handleSendMessage(q)}
              className="whitespace-nowrap px-3 py-1.5 rounded-full bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-400 text-xs font-semibold text-slate-700 hover:text-emerald-900 transition-all shrink-0 disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage();
        }}
        className="p-3 sm:p-4 bg-white border-t border-slate-200 shrink-0 space-y-1.5"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleVoiceInput}
            disabled={isTyping}
            title="Voice input"
            className={`p-2.5 rounded-xl border transition-all shrink-0 ${
              listening
                ? 'bg-rose-500 text-white border-rose-500 animate-pulse'
                : 'bg-slate-50 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border-slate-200'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={inputPrompt}
            onChange={(e) => setInputPrompt(e.target.value)}
            placeholder={
              listening
                ? 'Listening... speak in English'
                : 'Ask about crops, mandi prices, IoT soil moisture, pests...'
            }
            disabled={isTyping}
            className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:bg-white transition-colors"
          />

          <button
            type="submit"
            disabled={!inputPrompt.trim() || isTyping || cooldown > 0}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Ask AI</span>
          </button>
        </div>

        <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
          <span className="inline-flex items-center gap-1 truncate">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
            <span className="truncate">
              Powered by Google Gemini • Grounded in your database, IoT sensors &amp; AGMARKNET reports.
            </span>
          </span>
        </div>
      </form>
    </div>
  );
}
