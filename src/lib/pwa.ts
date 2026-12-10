import { useEffect, useState } from "react";
import { api } from "./api.ts";

/* Install, offline shell and reminder alerts. */

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export function registerPwa() {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
  // a new version took over: switch to it right away when the app has just opened, otherwise the
  // next time the person comes back to it (never in the middle of filling something in)
  const started = Date.now();
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) return;
    if (Date.now() - started < 8000) return window.location.reload();
    const onShow = () => {
      if (document.visibilityState === "visible") window.location.reload();
    };
    document.addEventListener("visibilitychange", onShow);
  });
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });
}

export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** "pronto": the browser can install now; "ios": needs Share → Add to Home Screen; "instalado"; "manual": use the browser menu. */
export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    listeners.add(f);
    return () => void listeners.delete(f);
  }, []);
  const state: "instalado" | "pronto" | "ios" | "manual" = isStandalone() ? "instalado" : deferred ? "pronto" : isIos() ? "ios" : "manual";
  const install = async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    emit();
    return outcome === "accepted";
  };
  return { state, install };
}

export function notifyPermission(): NotificationPermission | "indisponivel" {
  return typeof Notification === "undefined" ? "indisponivel" : Notification.permission;
}

export async function requestNotify(): Promise<NotificationPermission | "indisponivel"> {
  if (typeof Notification === "undefined") return "indisponivel";
  return Notification.requestPermission();
}

/** Shows a system notification (through the service worker when there is one, so it works on Android). */
export async function notify(title: string, body: string, tag: string, url = "/lembretes") {
  if (notifyPermission() !== "granted") return;
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  const opts: NotificationOptions & { data: unknown } = { body, tag, icon: "/icon-192.png", badge: "/icon-192.png", data: { url } };
  if (reg) await reg.showNotification(title, opts);
  else new Notification(title, opts);
}

/** App-icon badge with the number of reminders due (where supported). */
export function setBadge(n: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (n > 0) void nav.setAppBadge?.(n);
    else void nav.clearAppBadge?.();
  } catch {
    /* unsupported */
  }
}

/* ── Alerts with the app closed (Web Push) ── */

/** "sim": works here; "instalar": iPhone needs the app on the home screen first; "nao": this browser can't. */
export function pushSupport(): "sim" | "instalar" | "nao" {
  const ok = "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";
  if (ok) return "sim";
  return isIos() && !isStandalone() ? "instalar" : "nao";
}

async function swReg() {
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  return navigator.serviceWorker.ready.then(() => reg);
}

/** Whether this device is already receiving alerts. */
export async function pushActive(): Promise<boolean> {
  if (pushSupport() !== "sim" || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return Boolean(await reg?.pushManager.getSubscription());
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(new ArrayBuffer(b.length));
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

/** Asks permission, subscribes this device and registers it on the server. */
export async function enablePush(): Promise<"ok" | "negado" | "indisponivel"> {
  if (pushSupport() !== "sim") return "indisponivel";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "negado";
  const reg = await swReg();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { key } = await api.pushKey();
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(key) });
  }
  await api.pushSubscribe(sub.toJSON());
  return "ok";
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await api.pushUnsubscribe(sub.endpoint).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}
