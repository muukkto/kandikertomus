// Pysyvä tallennustila (TAL-02): pyydetään selaimelta, ja kieltäytyminen näytetään käyttäjälle.

export interface PersistenceState {
  supported: boolean;
  persisted: boolean;
}

type PersistApi = { persist?: () => Promise<boolean>; persisted?: () => Promise<boolean> };

export async function requestPersistence(storage: PersistApi | undefined = typeof navigator === "undefined" ? undefined : navigator.storage): Promise<PersistenceState> {
  if (!storage?.persist) return { supported: false, persisted: false };
  try {
    if (await storage.persisted?.()) return { supported: true, persisted: true };
    return { supported: true, persisted: await storage.persist() };
  } catch {
    return { supported: true, persisted: false };
  }
}
