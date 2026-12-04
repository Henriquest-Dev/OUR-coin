import { useEffect, useState } from "react";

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
