// Kehotus asentaa sovellus kotinäyttöön (TAL-03). Kotinäyttöön asennettu sovellus säilyttää tiedot paremmin:
// iPhonen Safari voi poistaa selaimen tiedot, kun sivustoa ei ole käytetty viikkoon.

import { useCallback, useEffect, useState } from "react";

/** Selaimen `beforeinstallprompt`-tapahtuma (Chromium, Android). */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallKind = "prompt" | "ios";

export interface InstallEnv {
  userAgent: string;
  maxTouchPoints: number;
  platform?: string;
  /** Sovellus on jo asennettu ja avattu kotinäytöltä. */
  standalone: boolean;
  /** Selaimelta on saatu asennuspyyntö. */
  hasPrompt: boolean;
}

/** Mikä kehotus näytetään: oma asennuspainike, iPhonen ohje tai ei mitään. */
export function installKind(env: InstallEnv): InstallKind | null {
  if (env.standalone) return null;
  if (env.hasPrompt) return "prompt";
  const ios = /iPhone|iPad|iPod/.test(env.userAgent) || (env.platform === "MacIntel" && env.maxTouchPoints > 1); // iPadOS esiintyy Macina
  return ios ? "ios" : null;
}

const KEY = "kandikertomus.asennuskehotus.ohitettu";
const SNOOZE_MS = 30 * 86_400_000;

export function isSnoozed(now = Date.now()): boolean {
  try {
    const t = Number(localStorage.getItem(KEY));
    return Number.isFinite(t) && t > 0 && now - t < SNOOZE_MS;
  } catch {
    return false;
  }
}

export function snooze(now = Date.now()): void {
  try {
    localStorage.setItem(KEY, String(now));
  } catch {
    // selain ei salli tallennusta: kehotus näytetään seuraavalla kerralla uudelleen
  }
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  // Tapahtuma voi tulla ennen kuin käyttöliittymä on piirretty, joten se otetaan talteen heti.
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

const standalone = () => (typeof window !== "undefined" && window.matchMedia?.("(display-mode: standalone)").matches) || (typeof navigator !== "undefined" && (navigator as Navigator & { standalone?: boolean }).standalone === true);

export function useInstallHint(): { kind: InstallKind | null; install(): Promise<void>; dismiss(): void } {
  const [, tick] = useState(0);
  const [hidden, setHidden] = useState(() => isSnoozed());
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  const kind =
    hidden || typeof navigator === "undefined"
      ? null
      : installKind({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0, platform: navigator.platform, standalone: standalone(), hasPrompt: !!deferred });
  const dismiss = useCallback(() => {
    snooze();
    setHidden(true);
  }, []);
  const install = useCallback(async () => {
    const e = deferred;
    if (!e) return;
    await e.prompt();
    const { outcome } = await e.userChoice;
    deferred = null;
    if (outcome === "dismissed") snooze();
    notify();
  }, []);
  return { kind, install, dismiss };
}
