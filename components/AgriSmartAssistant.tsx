
'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from '@/lib/locales/translate';
import {
  Bot, Send, X, Loader2, Mic, Volume2, Square,
} from 'lucide-react';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

type Lang = 'en';

const LOCALES: Record<Lang, string> = {
  en: 'en-IN',
};

function normalizeLang(_value: string): Lang {
  return 'en';
}

function mergePartial(previous: string, current: string) {
  const oldWords = previous.trim().split(/\s+/).filter(Boolean);
  const newWords = current.trim().split(/\s+/).filter(Boolean);

  if (!oldWords.length) return current;
  if (!newWords.length) return previous;

  let overlap = 0;
  const max = Math.min(oldWords.length, newWords.length);

  for (let count = max; count > 0; count--) {
    const oldEnd = oldWords.slice(-count).join(' ');
    const newStart = newWords.slice(0, count).join(' ');

    if (oldEnd === newStart) {
      overlap = count;
      break;
    }
  }

  return [...oldWords, ...newWords.slice(overlap)].join(' ');
}

function resampleTo16k(input: Float32Array, inputRate: number) {
  const ratio = inputRate / 16000;
  const outputLength = Math.floor(input.length / ratio);
  const output = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const position = i * ratio;
    const index = Math.floor(position);
    const fraction = position - index;

    const first = input[index] || 0;
    const second = input[index + 1] || first;
    const sample = first + (second - first) * fraction;

    const clamped = Math.max(-1, Math.min(1, sample));
    output[i] = clamped < 0
      ? clamped * 32768
      : clamped * 32767;
  }

  return output;
}

export default function AgriSmartAssistant() {
  const { language } = useTranslation();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [detectedLanguage, setDetectedLanguage] = useState<Lang | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const socketRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentRef = useRef<GainNode | null>(null);

  const partialRef = useRef('');
  const finalRef = useRef('');
  const voiceReplyRef = useRef(false);
  const voiceSessionRef = useRef(false);
  const sendingRef = useRef(false);
  const messagesRef = useRef<ChatMessage[]>([]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = setTimeout(() => {
      setCooldown(value => (value <= 1 ? 0 : value - 1));
    }, 1000);

    return () => clearTimeout(timer);
  }, [cooldown]);

  async function cleanupAudio() {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    silentRef.current?.disconnect();
    silentRef.current = null;

    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;

    if (contextRef.current) {
      await contextRef.current.close().catch(() => {});
      contextRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      socketRef.current?.close();
      streamRef.current?.getTracks().forEach(track => track.stop());
      contextRef.current?.close().catch(() => {});

      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function speak(text: string, lang: Lang) {
    if (!('speechSynthesis' in window)) {
      setError('Voice playback is not supported by this browser.');
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const locale = LOCALES[lang];
    utterance.lang = locale;
    utterance.rate = 0.95;

    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(v =>
      v.lang.toLowerCase() === locale.toLowerCase()
    ) || voices.find(v =>
      v.lang.toLowerCase().startsWith(lang)
    );

    if (voice) utterance.voice = voice;

    window.speechSynthesis.speak(utterance);
  }

  async function startListening() {
    if (listening || processing || loading) return;

    try {
      setError('');
      setInput('');
      setDetectedLanguage(null);
      partialRef.current = '';
      finalRef.current = '';
      voiceReplyRef.current = true;
      voiceSessionRef.current = true;

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone access requires localhost or HTTPS.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;

      // Same origin by default, so the browser talks to the reverse proxy on the
      // app port and never to Whisper directly. NEXT_PUBLIC_WS_TRANSCRIBE_URL can
      // still override it when the services run on separate hosts.
      const socket = new WebSocket(
        process.env.NEXT_PUBLIC_WS_TRANSCRIBE_URL ||
          `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/transcribe`
      );
      socket.binaryType = 'arraybuffer';
      socketRef.current = socket;

      socket.onmessage = event => {
        try {
          const data = JSON.parse(event.data);

          if (data.type === 'error') {
            setError(data.message || 'Transcription error.');
            setProcessing(false);
            voiceSessionRef.current = false;
            return;
          }

          const detected = normalizeLang(data.detected_language || '');

          if (detected) setDetectedLanguage(detected);

          if (data.type === 'partial') {
            partialRef.current = mergePartial(
              partialRef.current,
              data.transcript || ''
            );

            setInput(partialRef.current);
          }

          if (data.type === 'final') {
            finalRef.current = data.transcript || '';

            setInput(finalRef.current);
            setDetectedLanguage(detected);
            setProcessing(false);

            if (!finalRef.current.trim()) {
              setError('No speech recognized. Please try speaking again.');
              voiceReplyRef.current = false;
              voiceSessionRef.current = false;
            }
          }
        } catch {
          setError('Invalid transcription response.');
        }
      };

      socket.onerror = () => {
        setError('Cannot connect to the live Whisper service.');
        setListening(false);
        setProcessing(false);
        voiceSessionRef.current = false;
        cleanupAudio();
      };

      socket.onclose = () => {
        setListening(false);
      };

      await new Promise<void>((resolve, reject) => {
        socket.onopen = () => resolve();
        socket.addEventListener('error', () => {
          reject(new Error('Could not connect to the Whisper transcription service.'));
        }, { once: true });
      });

      const audioContext = new AudioContext();
      contextRef.current = audioContext;

      await audioContext.resume();

      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      const silent = audioContext.createGain();

      silent.gain.value = 0;

      processorRef.current = processor;
      silentRef.current = silent;

      processor.onaudioprocess = event => {
        if (socket.readyState !== WebSocket.OPEN) return;

        const audio = event.inputBuffer.getChannelData(0);
        const pcm = resampleTo16k(audio, audioContext.sampleRate);

        socket.send(pcm.buffer);
      };

      source.connect(processor);
      processor.connect(silent);
      silent.connect(audioContext.destination);

      setListening(true);
    } catch (err) {
      await cleanupAudio();

      setListening(false);
      setError(
        err instanceof Error ? err.message : 'Could not start microphone.'
      );
    }
  }

  async function stopListening() {
    if (!listening) return;

    setListening(false);
    setProcessing(true);

    await cleanupAudio();

    const socket = socketRef.current;

    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'stop' }));
    } else {
      setProcessing(false);
      setError('Whisper connection closed before transcription finished.');
    }
  }

  async function send() {
    // Synchronous guard: React state updates are async, so `loading` alone
    // cannot stop a double click or a held Enter key from firing overlapping
    // requests that burn the Gemini quota.
    if (sendingRef.current) return;
    if (loading || processing || listening) return;
    if (cooldown > 0) return;

    const message = input.trim();

    if (!message) return;

    // Voice input is only submittable once Whisper has produced a final
    // transcript. Partials are preview-only and never reach Gemini.
    if (voiceSessionRef.current && !finalRef.current.trim()) {
      setError('Waiting for the final transcription before sending.');
      return;
    }

    const lang =
      detectedLanguage ||
      normalizeLang(language || 'en') ||
      'en';

    const shouldSpeak = voiceReplyRef.current;
    voiceReplyRef.current = false;

    const previousHistory = messagesRef.current;

    sendingRef.current = true;

    setInput('');
    setError('');

    setMessages(previous => [
      ...previous,
      { role: 'user', content: message },
    ]);

    setLoading(true);

    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          language: lang,
          history: previousHistory,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('Retry-After')) || 30;

        setCooldown(retryAfter);

        throw new Error(
          data.error ||
            `Gemini API quota exceeded. Please wait ${retryAfter}s and try again.`
        );
      }

      if (!response.ok) {
        throw new Error(data.error || 'Assistant request failed.');
      }

      const reply = data.reply || 'I could not understand that.';

      setMessages(previous => [
        ...previous,
        { role: 'assistant', content: reply },
      ]);

      if (shouldSpeak) speak(reply, lang);

      setDetectedLanguage(null);
      voiceSessionRef.current = false;
      finalRef.current = '';
    } catch (err) {
      voiceReplyRef.current = shouldSpeak;

      setError(
        err instanceof Error ? err.message : 'Assistant error.'
      );
    } finally {
      sendingRef.current = false;
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label="Open AgriSmart Assistant"
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg"
      >
        <Bot />
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 flex max-h-[75vh] w-80 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
      <div className="flex items-center justify-between border-b p-3">
        <span className="font-semibold text-emerald-700">
          AgriSmart Assistant
        </span>
        <button onClick={() => setOpen(false)} aria-label="Close assistant">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {messages.map((message, index) => (
          <div
            key={index}
            className={message.role === 'user' ? 'text-right' : 'text-left'}
          >
            <span className={`inline-block max-w-[90%] rounded-xl px-3 py-2 text-sm ${
              message.role === 'user' ? 'bg-emerald-100' : 'bg-slate-100'
            }`}>
              {message.content}
            </span>

            {message.role === 'assistant' && (
              <button
                onClick={() => speak(
                  message.content,
                  detectedLanguage || normalizeLang(language || 'en') || 'en'
                )}
                className="ml-2 text-slate-500"
                aria-label="Read response aloud"
              >
                <Volume2 className="inline h-4 w-4" />
              </button>
            )}
          </div>
        ))}

        {listening && (
          <p className="text-sm text-emerald-700">
            Listening... Speak naturally.
          </p>
        )}

        {processing && (
          <p className="flex items-center gap-2 text-sm text-blue-600">
            <Loader2 className="h-4 w-4 animate-spin" />
            Finalizing transcription...
          </p>
        )}

        {loading && (
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        )}

        {cooldown > 0 && (
          <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-700">
            Gemini quota cooldown: {cooldown}s remaining.
          </p>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 p-2 text-sm text-red-600">
            {error}
          </p>
        )}
      </div>

      <div className="flex gap-2 border-t p-3">
        <button
          type="button"
          onClick={listening ? stopListening : startListening}
          disabled={processing || loading}
          aria-label={listening ? 'Stop recording' : 'Start recording'}
          className={`rounded-lg px-3 py-2 disabled:opacity-50 ${
            listening ? 'bg-red-500 text-white' : 'bg-slate-200'
          }`}
        >
          {listening ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <input
          value={input}
          onChange={event => {
            setInput(event.target.value);
            setDetectedLanguage(null);
            voiceReplyRef.current = false;
            voiceSessionRef.current = false;
            finalRef.current = '';
          }}
          onKeyDown={event => {
            if (event.key === 'Enter') send();
          }}
          disabled={processing || loading || listening}
          placeholder={listening ? 'Listening...' : 'Type or speak...'}
          className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm outline-none focus:border-emerald-500"
        />

        <button
          onClick={send}
          disabled={
            !input.trim() ||
            loading ||
            processing ||
            listening ||
            cooldown > 0
          }
          className="rounded-lg bg-emerald-600 px-3 py-2 text-white disabled:opacity-50"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
