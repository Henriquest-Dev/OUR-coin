/*
 * Dictation for the chat box: the words appear in the box while the person speaks (browser speech
 * recognition), or — where the browser has none — the audio is recorded and transcribed on the
 * server when they tap ✓. Nothing is sent until they press Enviar.
 */
import { useEffect, useRef, useState } from "react";
import { api } from "./api.ts";
import { blobToWavBase64, getRecognizer, type Recognizer } from "../components/VoiceMode.tsx";

export type DictationState = "idle" | "starting" | "listening" | "transcribing";

export function useDictation({ serverStt, onText, onError }: { serverStt: boolean; onText: (text: string) => void; onError: (msg: string) => void }) {
  const [state, setState] = useState<DictationState>("idle");
  const [interim, setInterim] = useState("");
  const [level, setLevel] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<Recognizer | null>(null);
  const media = useRef<{ stream: MediaStream; recorder: MediaRecorder; ctx: AudioContext; raf: number; cancel: boolean } | null>(null);
  const finalText = useRef("");
  /** words still being recognised when the person stopped: kept too, so nothing is lost */
  const liveText = useRef("");
  const keep = useRef(true);
  const cb = useRef({ onText, onError });
  cb.current = { onText, onError };

  const Recog = getRecognizer();
  const supported = !!Recog || (serverStt && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    if (state !== "listening") return;
    setSeconds(0);
    const started = Date.now();
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    return () => window.clearInterval(id);
  }, [state]);

  useEffect(
    () => () => {
      rec.current?.abort();
      const m = media.current;
      if (m) {
        m.cancel = true;
        cancelAnimationFrame(m.raf);
        if (m.recorder.state !== "inactive") m.recorder.stop();
      }
    },
    [],
  );

  const startRecognizer = () => {
    const r = new Recog!();
    r.lang = "pt-PT";
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    finalText.current = "";
    liveText.current = "";
    keep.current = true;
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText.current = `${finalText.current} ${res[0].transcript}`.trim();
        else live += res[0].transcript;
      }
      liveText.current = live;
      setInterim(`${finalText.current} ${live}`.trim());
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") cb.current.onError("Sem acesso ao microfone. Autorize o microfone nas definições do navegador.");
      else if (e.error !== "no-speech" && e.error !== "aborted") cb.current.onError("Não consegui ouvir bem. Tente outra vez.");
    };
    r.onend = () => {
      rec.current = null;
      const text = `${finalText.current} ${liveText.current}`.trim();
      liveText.current = "";
      setInterim("");
      setState("idle");
      if (keep.current && text) cb.current.onText(text);
    };
    rec.current = r;
    r.start();
    setState("listening");
  };

  const startRecorder = async () => {
    setState("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setState("idle");
      cb.current.onError("Sem acesso ao microfone. Autorize o microfone nas definições do navegador.");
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
    const tick = () => {
      an.getByteTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += (v - 128) ** 2;
      setLevel(Math.min(1, (Math.sqrt(sum / data.length) / 128) * 6));
      if (performance.now() - started > 90_000) return recorder.stop(); // safety limit
      if (media.current) media.current.raf = requestAnimationFrame(tick);
    };
    recorder.onstop = async () => {
      const m = media.current;
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      if (m) cancelAnimationFrame(m.raf);
      media.current = null;
      setLevel(0);
      if (m?.cancel || !chunks.length) return setState("idle");
      setState("transcribing");
      try {
        const b64 = await blobToWavBase64(new Blob(chunks, { type: recorder.mimeType }));
        const { text } = await api.voiceTranscribe(b64, "wav");
        if (text.trim()) cb.current.onText(text.trim());
        else cb.current.onError("Não percebi nada. Fale mais perto do telefone.");
      } catch (e) {
        cb.current.onError((e as Error).message || "Não consegui transcrever o áudio.");
      } finally {
        setState("idle");
      }
    };
    media.current = { stream, recorder, ctx, raf: requestAnimationFrame(tick), cancel: false };
    recorder.start();
    setState("listening");
  };

  return {
    state,
    interim,
    level,
    seconds,
    supported,
    /** live words are shown by the browser; the server fallback only shows a level meter */
    live: !!Recog,
    start: () => {
      if (state !== "idle") return;
      if (Recog) {
        try {
          startRecognizer();
          return;
        } catch {
          /* fall through to the recorder */
        }
      }
      if (serverStt) void startRecorder();
    },
    /** stop and keep what was said */
    stop: () => {
      keep.current = true;
      rec.current?.stop();
      if (media.current && media.current.recorder.state !== "inactive") media.current.recorder.stop();
    },
    /** stop and throw it away */
    cancel: () => {
      keep.current = false;
      rec.current?.abort();
      if (media.current) {
        media.current.cancel = true;
        if (media.current.recorder.state !== "inactive") media.current.recorder.stop();
      }
      setInterim("");
    },
  };
}
