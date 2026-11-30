// Kertomusten vienti ja tuonti JSON-tiedostona (SIIR-01–04, export.schema.json).

import type { RecordData, Settings } from "../engine/types";
import { migrateRecord, RecordFormatError } from "./recordFormat";
import { uniqueName, type RecordRepository } from "./records";
import { tr } from "../i18n";

export const EXPORT_FORMAT_VERSION = 1;

export interface ExportFile {
  exportFormatVersion: number;
  appVersion: string;
  exportedAt: string;
  records: RecordData[];
  /** Vain kaikkien kertomusten varmuuskopiossa. */
  settings?: Settings;
}

/** SIIR-01, SIIR-02: yksi tai useampi kertomus; asetukset mukaan vain varmuuskopioon. */
export function buildExport(records: RecordData[], opts: { appVersion: string; settings?: Settings; now?: Date }): ExportFile {
  return {
    exportFormatVersion: EXPORT_FORMAT_VERSION,
    appVersion: opts.appVersion,
    exportedAt: (opts.now ?? new Date()).toISOString(),
    records,
    ...(opts.settings ? { settings: opts.settings } : {}),
  };
}

export function serializeExport(file: ExportFile): string {
  return JSON.stringify(file, null, 2) + "\n";
}

/** Yhden kertomuksen tiedostonimi on kertomuksen nimi; varmuuskopion nimessä on päivämäärä. */
export function exportFileName(records: RecordData[], now = new Date()): string {
  if (records.length === 1) return `${records[0]!.name}.json`;
  const p = (n: number) => String(n).padStart(2, "0");
  return `kandikertomus-varmuuskopio_${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

// ---- Tuonti ----

export class ImportError extends Error {}

export interface ImportValidator {
  validate(data: unknown): boolean;
  errors(): { instancePath?: string; message?: string }[] | null | undefined;
}

const describeErrors = (errs: ReturnType<ImportValidator["errors"]>) =>
  (errs ?? [])
    .slice(0, 3)
    .map((e) => `${e.instancePath || "(juuri)"}: ${e.message ?? "virheellinen"}`)
    .join("; ");

/**
 * Lukee ja tarkistaa vientitiedoston (SIIR-03). Vanhemmat tallennusmuodot päivitetään, uudempia ei yritetä lukea,
 * ja rakenne tarkistetaan `export.schema.json`-skeemalla ennen kuin mitään tallennetaan.
 */
export function parseImport(text: string, v: ImportValidator): ExportFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError(tr("exchange.tiedostoEiOleKelvollista"));
  }
  if (!data || typeof data !== "object" || Array.isArray(data) || !("exportFormatVersion" in data)) {
    throw new ImportError(tr("exchange.tiedostoEiOleKandikertomus"));
  }
  const file = data as { exportFormatVersion: unknown; records?: unknown };
  if (typeof file.exportFormatVersion !== "number" || file.exportFormatVersion < 1) throw new ImportError(tr("exchange.tiedostonExportformatversionOnVirheellinen"));
  if (file.exportFormatVersion > EXPORT_FORMAT_VERSION) {
    throw new ImportError(tr("exchange.tiedostoOnUudemmassaVientimuodossa", { exportFormatVersion: file.exportFormatVersion, EXPORT_FORMAT_VERSION: EXPORT_FORMAT_VERSION }));
  }
  if (Array.isArray(file.records)) {
    try {
      file.records = file.records.map((r) => migrateRecord(r));
    } catch (e) {
      if (e instanceof RecordFormatError) throw new ImportError(tr("exchange.tiedostonKertomusEiKelpaa", { message: e.message }));
      throw e;
    }
  }
  if (!v.validate(file)) throw new ImportError(tr("exchange.tiedostonRakenneEiVastaa", { details: describeErrors(v.errors()) }));
  return file as unknown as ExportFile;
}

export interface Conflict {
  incoming: RecordData;
  /** Laitteella jo olevat kertomukset, joilla on sama nimi tai tunnus. */
  existing: { id: string; name: string }[];
}

export interface ImportPlan {
  /** Kertomukset, joilla ei ole ristiriitaa. */
  fresh: RecordData[];
  conflicts: Conflict[];
  settings?: Settings;
}

/** SIIR-03: ristiriita on samanniminen tai samatunnuksinen kertomus laitteella. */
export function planImport(file: ExportFile, existing: { id: string; name: string }[]): ImportPlan {
  const fresh: RecordData[] = [];
  const conflicts: Conflict[] = [];
  for (const incoming of file.records) {
    const hits = existing.filter((e) => e.name === incoming.name || e.id === incoming.id);
    if (hits.length) conflicts.push({ incoming, existing: hits });
    else fresh.push(incoming);
  }
  return { fresh, conflicts, ...(file.settings ? { settings: file.settings } : {}) };
}

export type Resolution = "replace" | "copy";

export interface ImportResult {
  imported: number;
  replaced: number;
  copied: number;
}

/** Tallentaa tuotavat kertomukset. Peruminen tarkoittaa, ettei tätä kutsuta. */
export async function applyImport(repo: RecordRepository, plan: ImportPlan, resolution: Resolution): Promise<ImportResult> {
  const names = new Set(await repo.names());
  const result: ImportResult = { imported: 0, replaced: 0, copied: 0 };
  const store = async (rec: RecordData) => {
    await repo.put(rec, { touch: false });
    names.add(rec.name);
  };
  for (const rec of plan.fresh) {
    // Saman tiedoston kaksi samannimistä kertomusta: jälkimmäinen saa juoksevan numeron.
    const name = uniqueName(rec.name, names);
    await store(name === rec.name ? rec : { ...rec, id: repo.newId(), name });
    result.imported++;
  }
  for (const c of plan.conflicts) {
    if (resolution === "replace") {
      for (const e of c.existing) {
        if (e.id !== c.incoming.id) await repo.delete(e.id);
        names.delete(e.name);
      }
      await store(c.incoming);
      result.replaced++;
    } else {
      await store({ ...c.incoming, id: repo.newId(), name: uniqueName(c.incoming.name, names) });
      result.copied++;
    }
  }
  return result;
}
