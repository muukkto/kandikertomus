export function parseVersionFile(path: string): { id: string; version: string } | undefined;
export function compareVersions(a: string, b: string): number;
export function checkChanges(input: {
  changes: { status: string; path: string }[];
  baseFiles: string[];
  headFiles: string[];
  read(path: string): { id?: string; version?: string } | undefined;
}): string[];
