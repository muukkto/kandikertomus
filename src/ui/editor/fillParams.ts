import type { Scalar } from "../../engine/types";

/** Korvaa `{params.x}`-paikkamerkit käyttökerran parametreilla (pikalauseet). */
export function fillParams(s: string, params?: Record<string, Scalar>): string {
  return s.replace(/\{params\.([a-z_][a-z0-9_]*)\}/gi, (_m, k: string) => String(params?.[k] ?? ""));
}
