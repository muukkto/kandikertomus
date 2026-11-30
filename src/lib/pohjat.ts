// Pohjien lataus sovelluksessa: kytkee pohjamoottorin lataajan (src/engine/loader.ts)
// IndexedDB-tallennukseen, selaimen fetchiin ja valmiiksi käännettyihin validaattoreihin.

import { loadStoredLibrary, syncLibrary, SchemaError, LibraryError, type SyncResult, type TemplateLibrary, type Validators } from "../engine/loader";
import { openKandiDb } from "../storage/db";
import { createIdbTemplateStore } from "../storage/templateStore";

// Pohjat haetaan basen suhteen (GitHub Pages: /<repo>/pohjat/).
export const POHJAT_URL = import.meta.env.BASE_URL + "pohjat/";

export { SchemaError, LibraryError };
export type { Index, IndexEntry } from "../engine/types";
export type { SyncResult, TemplateLibrary };

export interface TemplateSource {
  /** Laitteelle tallennettu kirjasto verkkoa käyttämättä (POH-03). Undefined, jos mitään ei ole vielä tallennettu. */
  stored(): Promise<TemplateLibrary | undefined>;
  /** Tarkistaa palvelimen luettelon ja hakee vain muuttuneet tiedostot. */
  sync(): Promise<SyncResult>;
}

export async function openTemplates(): Promise<TemplateSource> {
  const store = createIdbTemplateStore(await openKandiDb());
  return {
    stored: () => loadStoredLibrary(store).catch((e: unknown) => (e instanceof LibraryError ? undefined : Promise.reject(e))),
    sync: () =>
      syncLibrary({
        store,
        baseUrl: POHJAT_URL,
        // Validaattorit (~50 kt gzip) ladataan omana osanaan, jotta ensimmäinen näkymä aukeaa nopeasti.
        validators: () => import("../generated/validators.js") as Promise<Validators>,
      }),
  };
}
