export const ALLOWED_HOSTS: Record<string, string>;
export function checkCsp(html: string): string[];
export function checkBuild(dist: string, options?: { base?: string }): string[];
