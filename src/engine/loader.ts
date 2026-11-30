// Pohjien lataus (POH-01–03, OFF-01):
//   index.json → laitteelle tallennettu kopio; vain muuttuneet tiedostot (sha256) haetaan;
//   tallennetut tiedostot ovat käytössä ilman verkkoa.
//
// Tiedostot tallennetaan sisällön tiivisteellä (sha256) avainnettuna. Siksi vanha ja uusi
// versio voivat olla samaan aikaan laitteella, kunnes uusi luettelo on kokonaan haettu ja
// tallennettu: keskeytynyt päivitys ei koskaan jätä luetteloa ja tiedostoja ristiriitaan.

import { createLibrary, type AssembleLibrary } from "./assemble";
import type { FileKind, Index, IndexEntry } from "./types";
import { compareSemVer } from "./util";

// ---- Tallennusrajapinta ----

export interface StoredFile {
  sha256: string;
  path: string;
  data: unknown;
}

export interface StoredIndex {
  index: Index;
  syncedAt: string;
}

export interface TemplateStore {
  getIndex(): Promise<StoredIndex | undefined>;
  getFile(sha256: string): Promise<StoredFile | undefined>;
  putFile(file: StoredFile): Promise<void>;
  /** Tallentaa luettelon ja poistaa tiedostot, joiden tiivistettä luettelo ei enää listaa. */
  commitIndex(stored: StoredIndex): Promise<void>;
}

/** Muistinvarainen tallennus testeihin ja varatilaan. */
export class MemoryTemplateStore implements TemplateStore {
  index?: StoredIndex;
  files = new Map<string, StoredFile>();
  async getIndex() {
    return this.index;
  }
  async getFile(sha256: string) {
    return this.files.get(sha256);
  }
  async putFile(file: StoredFile) {
    this.files.set(file.sha256, file);
  }
  async commitIndex(stored: StoredIndex) {
    this.index = stored;
    const keep = new Set(stored.index.files.map((f) => f.sha256));
    for (const k of [...this.files.keys()]) if (!keep.has(k)) this.files.delete(k);
  }
}

// ---- Virheet ----

/** Verkko ei ole käytettävissä tai palvelin ei vastannut. Tallennetut tiedostot säilyvät käytössä. */
export class NetworkError extends Error {
  constructor(
    public url: string,
    public reason: unknown,
  ) {
    super(`${url}: verkkoyhteys ei onnistunut (${reason instanceof Error ? reason.message : String(reason)})`);
    this.name = "NetworkError";
  }
}

/** Palvelimen tiedosto ei vastaa skeemaa. */
export class SchemaError extends Error {
  constructor(
    public file: string,
    public errors: unknown,
  ) {
    super(`${file} ei vastaa skeemaa`);
    this.name = "SchemaError";
  }
}

/** Palvelimen tiedoston sisältö ei vastaa luettelon tiivistettä tai tunnistetta. */
export class IntegrityError extends Error {
  constructor(
    public file: string,
    message: string,
  ) {
    super(`${file}: ${message}`);
    this.name = "IntegrityError";
  }
}

/** Tallennetusta luettelosta puuttuu tiedostoja. Pohjat pitää hakea uudelleen. */
export class LibraryError extends Error {
  constructor(public missing: string[]) {
    super(`Tallennetusta pohjakirjastosta puuttuu tiedostoja: ${missing.join(", ")}`);
    this.name = "LibraryError";
  }
}

// ---- Kirjasto ----

export type TemplateLibrary = AssembleLibrary & {
  index: Index;
  syncedAt?: string;
  template(id: string, version?: string): { id: string; version: string; path: string; data: unknown } | undefined;
  /** Kertomustyypin valintalista (KOT-07): kunkin pohjan uusin versio. */
  templates(): IndexEntry[];
  /** Tiedoston uusin versio, esim. teema. */
  latest(kind: FileKind, id: string): { id: string; version: string; path: string; data: unknown } | undefined;
};

export function buildLibrary(index: Index, data: Map<string, unknown>, syncedAt?: string): TemplateLibrary {
  const entries = index.files.map((entry) => ({ entry, data: data.get(entry.sha256) }));
  const base = createLibrary(entries);
  const latest = (kind: FileKind, id: string) => {
    const hits = entries.filter((e) => e.entry.kind === kind && e.entry.id === id).sort((a, b) => compareSemVer(b.entry.version, a.entry.version));
    const h = hits[0];
    return h ? { id: h.entry.id, version: h.entry.version, path: h.entry.path, data: h.data } : undefined;
  };
  return {
    ...base,
    index,
    syncedAt,
    latest,
    templates() {
      const byId = new Map<string, IndexEntry>();
      for (const e of index.files) {
        if (e.kind !== "template") continue;
        const cur = byId.get(e.id);
        if (!cur || compareSemVer(e.version, cur.version) > 0) byId.set(e.id, e);
      }
      return [...byId.values()].sort((a, b) => (a.title ?? a.id).localeCompare(b.title ?? b.id, "fi"));
    },
  };
}

/** Avaa laitteelle tallennetun kirjaston verkkoa käyttämättä (POH-03, OFF-01). Palauttaa undefined, jos mitään ei ole tallennettu. */
export async function loadStoredLibrary(store: TemplateStore): Promise<TemplateLibrary | undefined> {
  const stored = await store.getIndex();
  if (!stored) return undefined;
  const data = new Map<string, unknown>();
  const missing: string[] = [];
  for (const entry of stored.index.files) {
    if (data.has(entry.sha256)) continue;
    const f = await store.getFile(entry.sha256);
    if (f) data.set(entry.sha256, f.data);
    else missing.push(entry.path);
  }
  if (missing.length) throw new LibraryError(missing);
  return buildLibrary(stored.index, data, stored.syncedAt);
}

// ---- Päivitys ----

export interface ValidateFn {
  (data: unknown): boolean;
  errors?: unknown;
}

export interface Validators {
  validateIndex: ValidateFn;
  validateTemplate: ValidateFn;
  validateComponent: ValidateFn;
  validateCalculator: ValidateFn;
  validateSource: ValidateFn;
  validateTheme: ValidateFn;
  validateInterview: ValidateFn;
}

export interface SyncDeps {
  store: TemplateStore;
  /** Pohjakansion osoite, esim. `/<repo>/pohjat/`. Päättyy kauttaviivaan. */
  baseUrl: string;
  /** Validaattorit ladataan vasta tarvittaessa. */
  validators: () => Promise<Validators>;
  /** Hakee tiedoston tavuina. Heittää NetworkErrorin, kun verkkoa ei ole. */
  fetchBytes?: (url: string) => Promise<Uint8Array>;
  sha256?: (bytes: Uint8Array) => Promise<string>;
  now?: () => Date;
  /** Sovelluksen versio; luettelon `minAppVersion` tarkistetaan sitä vasten. */
  appVersion?: string;
  /** Rinnakkaisten hakujen enimmäismäärä. */
  concurrency?: number;
}

export type SyncResult =
  | { status: "unchanged"; library: TemplateLibrary }
  | { status: "updated"; library: TemplateLibrary; changed: string[]; removed: string[] }
  | { status: "offline"; library?: TemplateLibrary; error: NetworkError }
  | { status: "failed"; library?: TemplateLibrary; error: Error };

export async function defaultFetchBytes(url: string): Promise<Uint8Array> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-cache" });
  } catch (e) {
    throw new NetworkError(url, e);
  }
  if (!res.ok) throw new NetworkError(url, `HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export async function defaultSha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function parseJson(file: string, bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder("utf-8").decode(bytes));
  } catch {
    throw new SchemaError(file, "ei ole kelvollista JSONia");
  }
}

const VALIDATOR_OF: Record<FileKind, keyof Validators> = {
  template: "validateTemplate",
  component: "validateComponent",
  calculator: "validateCalculator",
  source: "validateSource",
  theme: "validateTheme",
  interview: "validateInterview",
};

/**
 * Tarkistaa palvelimen luettelon ja hakee vain muuttuneet tiedostot (POH-03). Mikään ei muutu
 * laitteella ennen kuin kaikki tarvittavat tiedostot on haettu ja tarkistettu. Jos verkko ei ole
 * käytettävissä tai palvelimen aineisto on virheellistä, tallennettu kirjasto säilyy käytössä.
 */
export async function syncLibrary(deps: SyncDeps): Promise<SyncResult> {
  const { store, baseUrl } = deps;
  const fetchBytes = deps.fetchBytes ?? defaultFetchBytes;
  const sha256 = deps.sha256 ?? defaultSha256;
  const stored = await loadStoredLibrary(store).catch(() => undefined);

  try {
    const indexBytes = await fetchBytes(baseUrl + "index.json");
    const v = await deps.validators();
    const indexData = parseJson("index.json", indexBytes);
    if (!v.validateIndex(indexData)) throw new SchemaError("index.json", v.validateIndex.errors);
    const index = indexData as Index;

    if (deps.appVersion && index.minAppVersion && compareSemVer(deps.appVersion, index.minAppVersion) < 0) {
      throw new IntegrityError("index.json", `pohjat vaativat sovellusversion ${index.minAppVersion} tai uudemman (käytössä ${deps.appVersion})`);
    }

    const data = new Map<string, unknown>();
    const toFetch: IndexEntry[] = [];
    const seen = new Set<string>();
    for (const entry of index.files) {
      if (seen.has(entry.sha256)) continue;
      seen.add(entry.sha256);
      const have = await store.getFile(entry.sha256);
      if (have) data.set(entry.sha256, have.data);
      else toFetch.push(entry);
    }

    // Haetaan muuttuneet tiedostot, enintään `concurrency` kerrallaan.
    const fetched: StoredFile[] = [];
    const limit = Math.max(1, deps.concurrency ?? 6);
    for (let i = 0; i < toFetch.length; i += limit) {
      const batch = toFetch.slice(i, i + limit);
      fetched.push(
        ...(await Promise.all(
          batch.map(async (entry): Promise<StoredFile> => {
            const bytes = await fetchBytes(baseUrl + entry.path);
            const hash = await sha256(bytes);
            if (hash !== entry.sha256) throw new IntegrityError(entry.path, "sisältö ei vastaa luettelon tiivistettä (aja npm run index)");
            const json = parseJson(entry.path, bytes);
            const validate = v[VALIDATOR_OF[entry.kind]];
            if (!validate(json)) throw new SchemaError(entry.path, validate.errors);
            const d = json as { id?: string; version?: string };
            if (d.id !== entry.id || d.version !== entry.version) throw new IntegrityError(entry.path, `tunniste ${d.id}@${d.version} ei vastaa luettelon riviä ${entry.id}@${entry.version}`);
            // Sisältöosoitteinen tallennus on turvallista heti: keskeytynyt päivitys jatkuu vain puuttuvista tiedostoista.
            const file = { sha256: entry.sha256, path: entry.path, data: json };
            await store.putFile(file);
            return file;
          }),
        )),
      );
    }

    for (const f of fetched) data.set(f.sha256, f.data);

    const previous = await store.getIndex();
    const prevPaths = new Map((previous?.index.files ?? []).map((f) => [f.path, f.sha256]));
    const nextPaths = new Map(index.files.map((f) => [f.path, f.sha256]));
    const changed = index.files.filter((f) => prevPaths.get(f.path) !== f.sha256).map((f) => f.path);
    const removed = [...prevPaths.keys()].filter((p) => !nextPaths.has(p));
    const indexChanged = !previous || previous.index.generated !== index.generated || changed.length > 0 || removed.length > 0;

    const syncedAt = (deps.now?.() ?? new Date()).toISOString();
    if (indexChanged) await store.commitIndex({ index, syncedAt });
    const library = buildLibrary(index, data, indexChanged ? syncedAt : (previous?.syncedAt ?? syncedAt));
    return changed.length || removed.length || !previous ? { status: "updated", library, changed, removed } : { status: "unchanged", library };
  } catch (e) {
    if (e instanceof NetworkError) return { status: "offline", library: stored, error: e };
    return { status: "failed", library: stored, error: e instanceof Error ? e : new Error(String(e)) };
  }
}
