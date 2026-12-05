import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Keyboard, MessageSquareText, Mic, MicOff, PhoneOff, Send, Square } from "./fa.tsx";
import { api } from "../lib/api.ts";
import { VoiceVisual } from "./VoiceVisual.tsx";

/* Minimal typing for the Web Speech API (not in TS's DOM lib everywhere). */
interface SRResult {
  isFinal: boolean;
  0: { transcript: string };
}
export interface SREvent {
  resultIndex: number;
  results: ArrayLike<SRResult>;
}
export interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onspeechstart: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognizerCtor = new () => Recognizer;
export const getRecognizer = (): RecognizerCtor | undefined =>
  typeof window === "undefined" ? undefined : ((window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: RecognizerCtor }).webkitSpeechRecognition);

export type Gender = "feminina" | "masculina";
type Phase = "idle" | "listening" | "thinking" | "speaking";
const VOICE_KEY = "ourcoin.voice";

export function loadGender(): Gender {
  try {
    return localStorage.getItem(VOICE_KEY) === "masculina" ? "masculina" : "feminina";
  } catch {
    return "feminina";
  }
}

/** Splits a reply into speakable chunks (sentences, merged when very short). */
export function sentences(text: string): string[] {
  const parts = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…:;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    if (out.length && (out[out.length - 1].length < 40 || p.length < 18) && out[out.length - 1].length + p.length < 260) out[out.length - 1] += ` ${p}`;
    else out.push(p);
  }
  return out.flatMap((s) => (s.length <= 280 ? [s] : s.match(/.{1,260}(\s|$)/g) ?? [s]));
}

/* ── WAV encoding for the server-side transcription fallback ── */
export async function blobToWavBase64(blob: Blob): Promise<string> {
  const ctx = new AudioContext();
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  const rate = 16000;
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * rate), rate);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  void ctx.close();
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  out.setUint32(4, 36 + pcm.length * 2, true);
  w(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  w(36, "data");
  out.setUint32(40, pcm.length * 2, true);
  pcm.forEach((v, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  let bin = "";
  const bytes = new Uint8Array(out.buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const SILENT_MP3 = "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAABgAAAykAWlpaWlpaWlpaWlpaWlpaWnt7e3t7e3t7e3t7e3t7e3t7nJycnJycnJycnJycnJycnL29vb29vb29vb29vb29vb293t7e3t7e3t7e3t7e3t7e3t7/////////////////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQCowAAAAAAAAMpso+sIAAAAAAAAAAAAAAAAAD/80DEAAAAA0gAAAAATEFNRTMuMTAwVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsRbAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=";

export function VoiceMode({
  onClose,
  ask,
  serverStt,
  onShowChat,
}: {
  onClose: () => void;
  /** sends the utterance and resolves with the assistant reply text + whether it left a proposal on screen */
  ask: (text: string, onText?: (t: string) => void) => Promise<{ text: string; hasTools: boolean } | null>;
  serverStt: boolean;
  onShowChat: () => void;
}) {
  const [gender, setGender] = useState<Gender>(loadGender);
  const [phase, setPhase] = useState<Phase>("idle");
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const [hasTools, setHasTools] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const levelRef = useRef(0);
  const setLevel = (v: number) => void (levelRef.current = v);
  const [seconds, setSeconds] = useState(0);

  const Recognizer = getRecognizer();
  const canListen = !!Recognizer || (serverStt && typeof MediaRecorder !== "undefined");

  const audio = useRef<HTMLAudioElement | null>(null);
  const playback = useRef<{ ctx: AudioContext; an: AnalyserNode; data: Uint8Array<ArrayBuffer>; raf: number } | null>(null);
  const rec = useRef<Recognizer | null>(null);
  const media = useRef<{ stream: MediaStream; recorder: MediaRecorder; ctx: AudioContext; raf: number } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const phaseRef = useRef<Phase>("idle");
  const setP = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const genderRef = useRef(gender);
  genderRef.current = gender;

  const stopAll = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    rec.current?.abort();
    rec.current = null;
    if (media.current) {
      cancelAnimationFrame(media.current.raf);
      if (media.current.recorder.state !== "inactive") media.current.recorder.stop();
      media.current.stream.getTracks().forEach((t) => t.stop());
      void media.current.ctx.close();
      media.current = null;
    }
    if (audio.current) {
      audio.current.pause();
      audio.current.removeAttribute("src");
    }
    setLevel(0);
  }, []);

  useEffect(() => {
    alive.current = true;
    const timer = window.setInterval(() => setSeconds((x) => x + 1), 1000);
    return () => {
      alive.current = false;
      window.clearInterval(timer);
      stopAll();
      if (playback.current) {
        cancelAnimationFrame(playback.current.raf);
        void playback.current.ctx.close();
        playback.current = null;
      }
    };
  }, [stopAll]);

  /** Measures the assistant's voice while it plays, to drive the waves. */
  const meterPlayback = () => {
    const p = playback.current;
    if (!p) return;
    cancelAnimationFrame(p.raf);
    const tick = () => {
      p.an.getByteTimeDomainData(p.data);
      let sum = 0;
      for (const v of p.data) sum += (v - 128) ** 2;
      const rms = Math.sqrt(sum / p.data.length) / 128;
      if (phaseRef.current === "speaking") levelRef.current = Math.min(1, rms * 4.5);
      p.raf = requestAnimationFrame(tick);
    };
    p.raf = requestAnimationFrame(tick);
  };

  /* ── speaking ── */
  const playBlob = (blob: Blob, signal: AbortSignal) =>
    new Promise<void>((resolve) => {
      const el = audio.current!;
      const url = URL.createObjectURL(blob);
      const done = () => {
        URL.revokeObjectURL(url);
        el.onended = el.onerror = null;
        resolve();
      };
      signal.addEventListener("abort", done, { once: true });
      el.onended = done;
      el.onerror = done;
      el.src = url;
      void playback.current?.ctx.resume();
      meterPlayback();
      void el.play().catch(done);
    });

  const speakText = async (text: string) => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    const parts = sentences(text);
    setP("speaking");
    // prefetch: request sentence i+1 while sentence i plays
    const fetches: Promise<Blob | null>[] = [];
    const get = (i: number) => (fetches[i] ??= api.voiceSpeak(parts[i], genderRef.current, ctrl.signal).catch(() => null));
    for (let i = 0; i < parts.length && !ctrl.signal.aborted; i++) {
      const blob = await get(i);
      if (i + 1 < parts.length) void get(i + 1);
      if (ctrl.signal.aborted) return false;
      if (!blob) {
        setError("Não consegui gerar a voz desta frase.");
        continue;
      }
      await playBlob(blob, ctrl.signal);
    }
    return !ctrl.signal.aborted;
  };

  /* ── one conversational turn ── */
  const handleUtterance = async (text: string) => {
    const t = text.trim();
    if (!t) {
      setP("idle");
      return;
    }
    setHeard(t);
    setReply("");
    setHasTools(false);
    setError(null);
    setP("thinking");
    // speak each sentence as soon as it is complete, while the rest of the reply is still coming
    const ctrl = new AbortController();
    abort.current = ctrl;
    const queue: string[] = [];
    let buf = "";
    let shown = "";
    let ended = false;
    let wake: (() => void) | null = null;
    const nudge = () => {
      wake?.();
      wake = null;
    };
    const tts = (x: string) => x.replace(/[*_#`•]/g, "").replace(/\s+/g, " ").trim();
    const take = (final: boolean) => {
      for (;;) {
        const m = buf.match(/^([\s\S]*?[.!?…])\s+/);
        if (!m || (m[1].length < 24 && !final)) break;
        if (tts(m[1])) queue.push(tts(m[1]));
        buf = buf.slice(m[0].length);
      }
      if (final && tts(buf)) {
        queue.push(tts(buf));
        buf = "";
      }
      nudge();
    };
    const player = (async () => {
      let spoke = false;
      const fetches = new Map<string, Promise<Blob | null>>();
      const get = (x: string) => {
        if (!fetches.has(x)) fetches.set(x, api.voiceSpeak(x, genderRef.current, ctrl.signal).catch(() => null));
        return fetches.get(x)!;
      };
      for (;;) {
        if (ctrl.signal.aborted) return false;
        const next = queue.shift();
        if (!next) {
          if (ended) return true;
          await new Promise<void>((r) => (wake = r));
          continue;
        }
        if (queue[0]) void get(queue[0]);
        const blob = await get(next);
        if (ctrl.signal.aborted) return false;
        if (!spoke) {
          spoke = true;
          setP("speaking");
        }
        if (blob) await playBlob(blob, ctrl.signal);
        else setError("Não consegui gerar a voz desta frase.");
      }
    })();
    const r = await ask(t, (piece) => {
      buf += piece;
      shown += piece;
      setReply(shown);
      take(false);
    });
    if (!alive.current) return;
    if (!r) {
      ended = true;
      nudge();
      setP("idle");
      return;
    }
    setReply(r.text);
    setHasTools(r.hasTools);
    // nothing was streamed (e.g. only a proposal card): say the short final text
    if (!shown.trim()) buf = r.text;
    take(true);
    ended = true;
    nudge();
    const finished = await player;
    if (!alive.current) return;
    if (finished && canListen && !r.hasTools) listen(); // hands-free: keep the conversation going
    else setP("idle");
  };

  /* ── listening ── */
  const listen = () => {
    stopAll();
    setError(null);
    setHeard("");
    if (Recognizer) return listenBrowser();
    if (serverStt) return void listenRecorder();
    setTyping(true);
  };

  const listenBrowser = () => {
    const r = new Recognizer!();
    r.lang = "pt-PT";
    r.continuous = false;
    r.interimResults = true;
    r.maxAlternatives = 1;
    let final = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) final += res[0].transcript;
        else interim += res[0].transcript;
      }
      setHeard((final + " " + interim).trim());
      setLevel(0.6 + Math.random() * 0.4);
    };
    r.onspeechstart = () => setLevel(0.8);
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setError("Sem acesso ao microfone. Autoriza o microfone nas definições do navegador.");
      else if (e.error !== "no-speech" && e.error !== "aborted") setError("Não percebi. Toca para tentar outra vez.");
    };
    r.onend = () => {
      if (rec.current !== r) return;
      rec.current = null;
      setLevel(0);
      if (final.trim()) void handleUtterance(final);
      else setP("idle");
    };
    rec.current = r;
    setP("listening");
    try {
      r.start();
    } catch {
      setP("idle");
    }
  };

  /** Fallback for browsers without speech recognition: record until silence, transcribe on the server. */
  const listenRecorder = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setError("Sem acesso ao microfone. Autoriza o microfone nas definições do navegador.");
      return;
    }
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(an);
    const data = new Uint8Array(an.fftSize);
    const started = performance.now();
    let spoke = false;
    let lastLoud = performance.now();
    const tick = () => {
      an.getByteTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += (v - 128) ** 2;
      const rms = Math.sqrt(sum / data.length) / 128;
      setLevel(Math.min(1, rms * 6));
      const now = performance.now();
      if (rms > 0.04) {
        spoke = true;
        lastLoud = now;
      }
      if ((spoke && now - lastLoud > 1200) || now - started > 15000 || (!spoke && now - started > 7000)) {
        recorder.stop();
        return;
      }
      if (media.current) media.current.raf = requestAnimationFrame(tick);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      media.current = null;
      setLevel(0);
      if (!spoke || !alive.current) return setP("idle");
      setP("thinking");
      try {
        const b64 = await blobToWavBase64(new Blob(chunks, { type: recorder.mimeType }));
        const { text } = await api.voiceTranscribe(b64, "wav");
        await handleUtterance(text);
      } catch (e) {
        setError((e as Error).message);
        setP("idle");
      }
    };
    media.current = { stream, recorder, ctx, raf: requestAnimationFrame(tick) };
    recorder.start();
    setP("listening");
  };

  /* ── orb tap ── */
  const unlockAudio = () => {
    if (!audio.current) {
      audio.current = new Audio();
      audio.current.setAttribute("playsinline", "");
    }
    // play a silent clip inside the tap so iOS allows later playback
    const el = audio.current;
    if (!el.src) {
      el.src = SILENT_MP3;
      void el.play().catch(() => {});
    }
    // route playback through an analyser (created inside the tap, as browsers require)
    if (!playback.current) {
      try {
        const ctx = new AudioContext();
        const an = ctx.createAnalyser();
        an.fftSize = 512;
        ctx.createMediaElementSource(el).connect(an);
        an.connect(ctx.destination);
        playback.current = { ctx, an, data: new Uint8Array(new ArrayBuffer(an.fftSize)), raf: 0 };
      } catch {
        /* no Web Audio: waves fall back to a gentle animation */
      }
    }
  };
  const onOrb = () => {
    unlockAudio();
    if (phase === "listening") {
      rec.current?.stop();
      if (media.current?.recorder.state === "recording") media.current.recorder.stop();
      return;
    }
    if (phase === "speaking" || phase === "thinking") {
      stopAll();
      setP("idle");
      if (phase === "speaking" && canListen) listen();
      return;
    }
    if (!canListen) return setTyping(true);
    listen();
  };

  const pickGender = (g: Gender) => {
    setGender(g);
    try {
      localStorage.setItem(VOICE_KEY, g);
    } catch {
      /* ignore */
    }
  };
  const preview = async () => {
    unlockAudio();
    stopAll();
    setReply(gender === "feminina" ? "Olá! Esta é a voz feminina do OurCoin." : "Olá! Esta é a voz masculina do OurCoin.");
    setHeard("");
    await speakText(gender === "feminina" ? "Olá! Esta é a voz feminina do OurCoin." : "Olá! Esta é a voz masculina do OurCoin.");
    if (alive.current) setP("idle");
  };

  const sendTyped = (e: FormEvent) => {
    e.preventDefault();
    unlockAudio();
    const t = draft.trim();
    if (!t) return;
    setDraft("");
    void handleUtterance(t);
  };

  const label = { idle: canListen ? "Toca no microfone para falar" : "Escreve a tua pergunta", listening: "A ouvir-te…", thinking: "A pensar…", speaking: "A falar — toca para interromper" }[phase];
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <motion.div
      className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-[radial-gradient(120%_80%_at_50%_0%,#163d2e_0%,#0a1912_55%,#050c09_100%)] text-white"
      initial={{ opacity: 0, scale: 1.02 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.25 }}
      role="dialog"
      aria-modal="true"
      aria-label="Chamada com o assistente"
    >
      <VoiceVisual levelRef={levelRef} phase={phase} />

      {/* top bar */}
      <div className="relative flex items-center gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">Assistente OurCoin</p>
          <p className="tabular text-xs text-white/55">
            <span className={`mr-1.5 inline-block size-1.5 rounded-full align-middle ${phase === "idle" ? "bg-white/40" : "animate-pulse bg-lime"}`} />
            {clock}
          </p>
        </div>
        <div className="flex rounded-full bg-white/10 p-1 backdrop-blur" role="radiogroup" aria-label="Voz">
          {(["feminina", "masculina"] as Gender[]).map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={gender === g}
              onClick={() => pickGender(g)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold capitalize transition ${gender === g ? "bg-lime text-forest" : "text-white/70"}`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>
      <button type="button" onClick={preview} disabled={phase === "speaking" || phase === "thinking"} className="relative mx-auto mt-2 text-xs font-semibold text-white/50 underline-offset-2 hover:underline disabled:opacity-40">
        Ouvir esta voz
      </button>

      {/* status + transcript, below the waves */}
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-end gap-4 px-6 pb-4">
        <p className="text-center text-base font-semibold text-white/80" aria-live="polite">
          {label}
        </p>
        <div className="max-h-[30dvh] w-full max-w-lg space-y-3 overflow-y-auto text-center">
          <AnimatePresence mode="popLayout">
            {heard && (
              <motion.p key={`h-${heard.length > 0}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-white/55">
                “{heard}”
              </motion.p>
            )}
            {reply && (
              <motion.p key="r" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-lg leading-snug font-semibold">
                {reply}
              </motion.p>
            )}
          </AnimatePresence>
          {hasTools && (
            <button type="button" onClick={onShowChat} className="mx-auto rounded-full bg-lime px-4 py-2 text-sm font-bold text-forest">
              Ver a proposta no chat
            </button>
          )}
          {error && <p className="text-sm font-semibold text-[#ffb4ad]">{error}</p>}
        </div>
        {(typing || !canListen) && (
          <form onSubmit={sendTyped} className="flex w-full max-w-lg gap-2 rounded-full bg-white/10 p-2 backdrop-blur">
            <input className="min-w-0 flex-1 bg-transparent px-4 font-medium text-white outline-none placeholder:text-white/40" placeholder="Escreve e eu respondo em voz…" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus aria-label="Pergunta" />
            <button type="submit" disabled={!draft.trim() || phase === "thinking"} className="grid size-11 place-items-center rounded-full bg-lime text-forest disabled:opacity-40" aria-label="Enviar">
              <Send className="size-5" />
            </button>
          </form>
        )}
        {!canListen && <p className="text-center text-xs text-white/50">Este navegador não reconhece voz. Usa o Chrome ou o Safari para falar; as respostas continuam a ser faladas.</p>}
      </div>

      {/* call controls */}
      <div className="relative flex items-center justify-center gap-6 px-6 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-col items-center gap-1.5">
          <button type="button" onClick={() => setTyping((x) => !x)} className={`grid size-14 place-items-center rounded-full backdrop-blur transition ${typing ? "bg-white text-forest" : "bg-white/12 text-white hover:bg-white/20"}`} aria-label="Escrever" aria-pressed={typing}>
            <Keyboard className="size-6" />
          </button>
          <span className="text-[0.7rem] text-white/55">Escrever</span>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={onOrb}
            className={`relative grid size-20 place-items-center rounded-full transition active:scale-95 ${phase === "listening" ? "bg-white text-forest" : phase === "speaking" || phase === "thinking" ? "bg-white/15 text-white" : "bg-lime text-forest"} shadow-[0_0_50px_-6px_rgba(196,240,106,0.7)]`}
            aria-label={label}
          >
            {phase === "listening" && <span className="absolute inset-0 animate-ping rounded-full bg-white/30" />}
            {phase === "speaking" || phase === "thinking" ? <Square className="size-7 fill-current" /> : canListen ? <Mic className="size-9" strokeWidth={2.2} /> : <MicOff className="size-9" strokeWidth={2.2} />}
          </button>
          <span className="text-[0.7rem] text-white/55">{phase === "listening" ? "Enviar" : phase === "idle" ? "Falar" : "Parar"}</span>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <button type="button" onClick={onShowChat} className="grid size-14 place-items-center rounded-full bg-white/12 text-white backdrop-blur hover:bg-white/20" aria-label="Mudar para o chat">
            <MessageSquareText className="size-6" />
          </button>
          <span className="text-[0.7rem] text-white/55">Chat</span>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <button type="button" onClick={onClose} className="grid size-14 place-items-center rounded-full bg-coral text-white hover:brightness-110" aria-label="Terminar chamada">
            <PhoneOff className="size-6" />
          </button>
          <span className="text-[0.7rem] text-white/55">Terminar</span>
        </div>
      </div>
    </motion.div>
  );
}
