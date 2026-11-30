// PDF:n luonti laitteella (PDF-01, PDF-03–05). pdfmake ladataan vasta, kun PDF tarvitaan (dynaaminen import),
// ja fontit haetaan sovelluksen mukana tulevista tiedostoista (public/fonts, ei ulkoisia yhteyksiä).

import type { TFontDictionary, TVirtualFileSystem } from "pdfmake/interfaces";
import type { Theme } from "../engine/types";
import { downloadBlob } from "../lib/download";
import { toDocDefinition } from "./docDefinition";
import type { PrintDoc } from "./model";

/** Fonttitiedostojen sisältö base64:nä, avaimena tiedoston nimi (pdfmaken vfs). */
export type FontFiles = Record<string, string>;

const fileName = (path: string) => path.split("/").pop()!;

export function fontDictionary(theme: Theme): TFontDictionary {
  const { family, files } = theme.fonts;
  return {
    [family]: { normal: fileName(files.regular), bold: fileName(files.bold), italics: fileName(files.italic), bolditalics: fileName(files.boldItalic) },
  };
}

export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

let fontCache: { key: string; files: Promise<FontFiles> } | undefined;

/** Hakee teeman fontit. `base` on osoite, jota teeman suhteelliset polut seuraavat (pohjat-kansio). */
export function loadFonts(theme: Theme, base: string, fetcher: typeof fetch = fetch): Promise<FontFiles> {
  const paths = Object.values(theme.fonts.files);
  const key = base + "|" + paths.join(",");
  if (fontCache?.key === key) return fontCache.files;
  const files = (async () => {
    const out: FontFiles = {};
    await Promise.all(
      paths.map(async (p) => {
        const url = new URL(p, base).toString();
        const res = await fetcher(url);
        if (!res.ok) throw new Error(`Fonttia ${p} ei voitu ladata (${res.status})`);
        out[fileName(p)] = toBase64(new Uint8Array(await res.arrayBuffer()));
      }),
    );
    return out;
  })();
  fontCache = { key, files };
  files.catch(() => {
    if (fontCache?.files === files) fontCache = undefined;
  });
  return files;
}

type PdfMakeLike = {
  addFonts(f: TFontDictionary): void;
  addVirtualFileSystem(v: TVirtualFileSystem): void;
  createPdf(doc: ReturnType<typeof toDocDefinition>): { getBlob(): Promise<Blob>; getBuffer(): Promise<Uint8Array> };
};

async function defaultPdfMake(): Promise<PdfMakeLike> {
  const mod = (await import("pdfmake/build/pdfmake")) as unknown as { default?: PdfMakeLike } & PdfMakeLike;
  return mod.default ?? mod;
}

/** Luo PDF-tiedoston. `pdfmake` on annettavissa testejä varten. */
export async function createPdf(print: PrintDoc, theme: Theme, fonts: FontFiles, pdfmake?: PdfMakeLike): Promise<Blob> {
  const pm = pdfmake ?? (await defaultPdfMake());
  pm.addFonts(fontDictionary(theme));
  pm.addVirtualFileSystem(fonts);
  return pm.createPdf(toDocDefinition(print, theme)).getBlob();
}

/** PDF-03: puhelimella jakovalikko (Web Share API), muuten lataus. Palauttaa tehdyn toiminnon. */
export async function deliverPdf(blob: Blob, name: string, preferShare: boolean): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], name, { type: "application/pdf" });
  if (preferShare && typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
      // jakaminen ei onnistunut: jatketaan lataukseen
    }
  }
  downloadBlob(blob, name);
  return "downloaded";
}
