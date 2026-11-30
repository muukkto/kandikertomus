// Kertomuksen tallennusmuodon versiointi (OFF-03, recordFormatVersion).
// Migraatio i muuttaa muodon version i + 1 versioksi i + 2. Vanhoja migraatioita ei koskaan muokata.

export const RECORD_FORMAT_VERSION = 1;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RecordMigration = (record: any) => any;

/** Tyhjä, koska muoto 1 on ensimmäinen. Lisää tähän funktio, kun tallennusmuoto muuttuu, ja nosta RECORD_FORMAT_VERSION. */
export const recordMigrations: RecordMigration[] = [];

export class RecordFormatError extends Error {}

/** Päivittää kertomuksen nykyiseen tallennusmuotoon. Uudempaa muotoa ei yritetä lukea. */
export function migrateRecord(raw: unknown, migrations: RecordMigration[] = recordMigrations): unknown {
  if (!raw || typeof raw !== "object") throw new RecordFormatError("kertomus ei ole objekti");
  const current = migrations.length + 1;
  let rec = raw as { recordFormatVersion?: unknown };
  const v = rec.recordFormatVersion;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) throw new RecordFormatError("recordFormatVersion puuttuu tai on virheellinen");
  if (v > current) throw new RecordFormatError(`kertomus on uudemmassa tallennusmuodossa (${v}) kuin sovellus osaa lukea (${current}); päivitä sovellus`);
  for (let i = v - 1; i < migrations.length; i++) {
    rec = migrations[i]!(rec);
    rec.recordFormatVersion = i + 2;
  }
  return rec;
}
