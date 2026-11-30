// Käyttöliittymän tekstit (EIT-06): kaikki näkyvä teksti tulee tiedostosta `fi.ts`.
// Uusi kieli: lisää samanmuotoinen tiedosto (esim. `sv.ts`) ja vaihda `messages` sen mukaan.

import { fi, type MessageKey } from "./fi";

export type { MessageKey };

const messages: Record<MessageKey, string> = fi;

/** Hakee tekstin avaimella ja korvaa `{nimi}`-paikkamerkit annetuilla arvoilla. */
export function tr(key: MessageKey, params?: Record<string, unknown>): string {
  const text = messages[key];
  return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text;
}
