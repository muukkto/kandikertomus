// Kertomusten tallennus IndexedDB:hen (MAL-01–04, KOT-01, KOT-03, KOT-06, TAL-04, TS-06).

import { initialState } from "../engine/actions";
import { assembleById } from "../engine/assemble";
import type { TemplateLibrary } from "../engine/loader";
import type { RecordData, ResolvedTemplate } from "../engine/types";
import { clone } from "../engine/util";
import type { Db } from "./db";
import { migrateRecord, RECORD_FORMAT_VERSION } from "./recordFormat";

export interface RecordSummary {
  id: string;
  name: string;
  tag?: string;
  status: "draft" | "done";
  /** Kertomustyypin nimi (KOT-01). */
  type: string;
  createdAt: string;
  updatedAt: string;
}

export class RecordValidationError extends Error {
  constructor(public errors: unknown) {
    super("Kertomus ei vastaa tallennusmuodon skeemaa");
  }
}

export interface RecordRepositoryOptions {
  /** Skeemavalidaattori (validateRecord). Jos annettu, virheellistä kertomusta ei tallenneta. */
  validate?: (data: unknown) => boolean;
  validationErrors?: () => unknown;
  now?: () => Date;
  uuid?: () => string;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function uniqueName(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}_${i}`)) return `${base}_${i}`;
}

/** `VVVV-KK-PP_HHMM_Tyyppi` laitteen paikallisessa ajassa (KOT-03); käytössä oleva nimi saa juoksevan numeron (`_2`). */
export function recordName(now: Date, type: string, existing: Iterable<string>): string {
  const base = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}_${type}`;
  return uniqueName(base, new Set(existing));
}

/** Kertomuksen tiedot (KOT-10) tallennusmuotoon: tyhjät jätetään pois. */
export function meta(v: { tag?: string; group?: string; organisation?: string; unit?: string }): Pick<RecordData, "tag" | "group" | "organisation" | "unit"> {
  const out: Pick<RecordData, "tag" | "group" | "organisation" | "unit"> = {};
  for (const k of ["tag", "group", "organisation", "unit"] as const) {
    const s = v[k]?.trim();
    if (s) out[k] = s;
  }
  return out;
}

export class RecordRepository {
  private now: () => Date;
  private uuid: () => string;

  constructor(
    private db: Db,
    private opts: RecordRepositoryOptions = {},
  ) {
    this.now = opts.now ?? (() => new Date());
    this.uuid = opts.uuid ?? (() => crypto.randomUUID());
  }

  newId(): string {
    return this.uuid();
  }

  /** Kertomukset, uusin muokkaus ensin (KOT-01). */
  async list(): Promise<RecordSummary[]> {
    const all = await this.db.getAll("kertomukset");
    return all
      .map((r): RecordSummary => ({ id: r.id, name: r.name, tag: r.tag, status: r.status, type: r.resolvedTemplate.title, createdAt: r.createdAt, updatedAt: r.updatedAt }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<RecordData | undefined> {
    const raw = await this.db.get("kertomukset", id);
    return raw ? (migrateRecord(raw) as RecordData) : undefined;
  }

  /** Kertomusten tunnukset ja nimet (tuonnin nimiristiriidat). */
  async identities(): Promise<{ id: string; name: string }[]> {
    return (await this.db.getAll("kertomukset")).map((r) => ({ id: r.id, name: r.name }));
  }

  async all(): Promise<RecordData[]> {
    return (await this.db.getAll("kertomukset")).map((r) => migrateRecord(r) as RecordData);
  }

  async names(): Promise<string[]> {
    return (await this.db.getAll("kertomukset")).map((r) => r.name);
  }

  /** Tallentaa kertomuksen. `touch: false` säilyttää aikaleiman (esim. tuonti). */
  async put(rec: RecordData, opts: { touch?: boolean } = {}): Promise<RecordData> {
    const next: RecordData = opts.touch === false ? rec : { ...rec, updatedAt: this.now().toISOString() };
    if (this.opts.validate && !this.opts.validate(next)) throw new RecordValidationError(this.opts.validationErrors?.());
    await this.db.put("kertomukset", next);
    return next;
  }

  /** Poisto on välitön ja pysyvä (KOT-06). */
  async delete(id: string): Promise<void> {
    await this.db.delete("kertomukset", id);
  }

  /** Uusi kertomus pohjasta (KOT-03, MAL-02): kopio kootusta pohjasta ja alkuarvot. */
  async create(lib: TemplateLibrary, templateId: string, opts: { tag?: string; group?: string; organisation?: string; unit?: string; version?: string } = {}): Promise<RecordData> {
    return this.createFromResolved(assembleById(lib, templateId, opts.version), opts);
  }

  /** Uusi kertomus valmiiksi kootusta pohjasta (myös paikallisesta tiedostosta koottu esikatselupohja, POH-17). */
  async createFromResolved(resolved: ResolvedTemplate, opts: { tag?: string; group?: string; organisation?: string; unit?: string } = {}): Promise<RecordData> {
    const now = this.now();
    const iso = now.toISOString();
    const state = initialState(resolved, now);
    const rec: RecordData = {
      recordFormatVersion: RECORD_FORMAT_VERSION,
      id: this.uuid(),
      name: recordName(now, resolved.title, await this.names()),
      ...meta(opts),
      status: "draft",
      createdAt: iso,
      updatedAt: iso,
      template: { id: resolved.id, version: resolved.version },
      resolvedTemplate: resolved,
      answers: state.answers,
      blocks: state.blocks,
    };
    return this.put(rec, { touch: false });
  }

  /** Kopio keskeneräisenä uudella tunnuksella ja nimellä `<nimi>_2`. */
  async duplicate(id: string): Promise<RecordData> {
    const src = await this.get(id);
    if (!src) throw new Error(`Kertomusta ${id} ei ole`);
    const iso = this.now().toISOString();
    const copy: RecordData = { ...clone(src), id: this.uuid(), name: uniqueName(src.name, new Set(await this.names())), status: "draft", createdAt: iso, updatedAt: iso };
    return this.put(copy, { touch: false });
  }

  /** Poistaa valmiit kertomukset, joita ei ole muokattu `days` päivään (TS-06). Palauttaa poistettujen määrän. */
  async deleteExpired(days: number): Promise<number> {
    const limit = this.now().getTime() - days * 86_400_000;
    let n = 0;
    for (const r of await this.db.getAll("kertomukset")) {
      if (r.status === "done" && Date.parse(r.updatedAt) < limit) {
        await this.db.delete("kertomukset", r.id);
        n++;
      }
    }
    return n;
  }
}

// ---- Istunto (TAL-04): mihin jäätiin ----

export interface Session {
  recordId: string;
  section?: string;
  /** Editorin näkymä (NOP-16). */
  view?: "teksti" | "haastattelu";
}

export async function getSession(db: Db): Promise<Session | undefined> {
  return (await db.get("meta", "istunto")) as Session | undefined;
}

export async function setSession(db: Db, session: Session | undefined): Promise<void> {
  if (session) await db.put("meta", session, "istunto");
  else await db.delete("meta", "istunto");
}
