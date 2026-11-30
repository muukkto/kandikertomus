// Viennin ja tuonnin yhteinen toteutus käyttöliittymälle (SIIR-01–03).

import type { Settings } from "../engine/types";
import { downloadBlob } from "../lib/download";
import { buildExport, exportFileName, parseImport, planImport, serializeExport, type ImportPlan } from "../storage/exchange";
import type { RecordRepository } from "../storage/records";
import { tr } from "../i18n";

/** Vie yhden kertomuksen (`ids` = [id]) tai kaikki (`ids` = undefined, mukana asetukset). Palauttaa tiedostonimen. */
export async function exportToFile(repo: RecordRepository, settings: Settings, ids?: string[]): Promise<string> {
  const all = await repo.all();
  const records = ids ? all.filter((r) => ids.includes(r.id)) : all;
  if (!records.length) throw new Error(tr("exchange.eiVietaviaKertomuksia"));
  const name = exportFileName(records);
  const file = buildExport(records, { appVersion: __APP_VERSION__, ...(ids ? {} : { settings }) });
  downloadBlob(new Blob([serializeExport(file)], { type: "application/json" }), name);
  return name;
}

/** Lukee valitun tiedoston ja tarkistaa sen skeemalla; heittää ImportErrorin, jos tiedosto ei kelpaa. */
export async function readImport(repo: RecordRepository, file: File): Promise<ImportPlan> {
  const validators = await import("../generated/validators.js");
  const parsed = parseImport(await file.text(), { validate: validators.validateExport, errors: () => validators.validateExport.errors });
  return planImport(parsed, await repo.identities());
}
