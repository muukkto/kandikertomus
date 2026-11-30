// "Poista kaikki tiedot" (TS-07): tyhjentää vain sovelluksen oman IndexedDB-tietokannan, välimuistit ja
// service workerin. Alkuperä on yhteinen muiden <käyttäjä>.github.io-sivujen kanssa, joten muuhun ei kosketa.

export const CACHE_PREFIX = "kandikertomus";

export interface WipeDeps {
  /** Sulkee sovelluksen oman tietokantayhteyden, jotta poisto ei jää odottamaan sitä. */
  closeDb(): void;
  deleteDb(onBlocked: () => void): Promise<void>;
  caches?: Pick<CacheStorage, "keys" | "delete">;
  serviceWorker?: Pick<ServiceWorkerContainer, "getRegistrations">;
  /** Sovelluksen service workerin laajuus (esim. https://x.github.io/repo/). Muiden sivujen rekisteröintejä ei poisteta. */
  scope: string;
  onBlocked?(): void;
}

export interface WipeResult {
  caches: string[];
  registrations: number;
}

export async function wipeAllData(d: WipeDeps): Promise<WipeResult> {
  d.closeDb();
  await d.deleteDb(() => d.onBlocked?.());
  const removed: string[] = [];
  if (d.caches) {
    for (const k of await d.caches.keys()) {
      if (k.startsWith(CACHE_PREFIX) && (await d.caches.delete(k))) removed.push(k);
    }
  }
  let registrations = 0;
  if (d.serviceWorker) {
    for (const r of await d.serviceWorker.getRegistrations()) {
      if (r.scope === d.scope && (await r.unregister())) registrations++;
    }
  }
  return { caches: removed, registrations };
}
