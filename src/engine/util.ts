// Yhteiset apufunktiot: polut, versiot ja arvojen käsittely.

export const has = (v: unknown): boolean =>
  v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);

export const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

export const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  return ka.length === kb.length && ka.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

// ---- Polut ----

export const joinPath = (...parts: (string | undefined)[]): string => parts.filter((p) => p).join(".");

/** Poistaa toistuvan ryhmän järjestysnumerot ja kaikkien kohteiden merkinnän: `oire[2].kesto` ja `oire[].kesto` → `oire.kesto`. */
export const stripIndex = (p: string): string => p.replace(/\[\d*\]/g, "");

export const splitPath = (p: string): string[] => stripIndex(p).split(".").filter(Boolean);

export const parentPath = (p: string): string => {
  const i = p.lastIndexOf(".");
  return i < 0 ? "" : p.slice(0, i);
};

export const lastSegment = (p: string): string => p.slice(p.lastIndexOf(".") + 1);

// ---- Versiot ----

export interface SemVer {
  major: number;
  minor: number;
  patch: number;
}

export function parseSemVer(v: string): SemVer | undefined {
  const m = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(v);
  return m ? { major: +m[1]!, minor: +m[2]!, patch: +m[3]! } : undefined;
}

export function compareSemVer(a: string, b: string): number {
  const x = parseSemVer(a);
  const y = parseSemVer(b);
  if (!x || !y) return a.localeCompare(b);
  return x.major - y.major || x.minor - y.minor || x.patch - y.patch;
}

/** `status.app-nervosum@1` → `{ id, major }`. */
export function parseRef(ref: string): { id: string; major: number } | undefined {
  const m = /^([a-z0-9]+(?:[.-][a-z0-9]+)*)@(0|[1-9]\d*)$/.exec(ref);
  return m ? { id: m[1]!, major: +m[2]! } : undefined;
}

// ---- Numerot ----

/** Käyttäjän syöttämä luku (pilkku tai piste desimaalierottimena). */
export const toNumber = (v: unknown): number => {
  if (typeof v === "number") return v;
  return Number(String(v ?? "").trim().replace(",", "."));
};

/** Muotoilee luvun desimaalipilkulla. Jos `decimals` on annettu, pyöristetään siihen. */
export function formatNumber(v: unknown, decimals?: number): string {
  if (!has(v)) return "";
  const x = toNumber(v);
  if (Number.isNaN(x)) return String(v);
  return (decimals != null ? x.toFixed(decimals) : String(x)).replace(".", ",");
}
