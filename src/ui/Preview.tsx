import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Download, FileJson, Share2 } from "lucide-react";
import { evaluate } from "../engine/evaluate";
import type { RecordData, Theme } from "../engine/types";
import { href } from "../lib/router";
import { POHJAT_URL } from "../lib/pohjat";
import { useViewport } from "../lib/useViewport";
import { bandsOf, buildPrint, PAGE_TOKEN, PAGES_TOKEN, type PrintDoc, type PrintEntry, type PrintItem, type PrintPart } from "../pdf/model";
import { useApp } from "./AppContext";
import { FigureSvg } from "./FigureSvg";
import { exportToFile } from "./exchange";
import { tr } from "../i18n";

/** PDF-02: esikatselu piirretään samasta tulostusmallista kuin PDF. Sivujako tarkentuu PDF:ssä. */

/** Jakaa sisällön arkkeihin `pageBreakBefore`-kohdista (PDF-13). */
export function sheetsOf(items: PrintItem[]): PrintItem[][] {
  const sheets: PrintItem[][] = [];
  let cur: PrintItem[] = [];
  for (const it of items) {
    if (it.kind === "main" && it.pageBreakBefore && cur.length) {
      sheets.push(cur);
      cur = [];
    }
    cur.push(it);
  }
  if (cur.length) sheets.push(cur);
  return sheets;
}

const pageText = (s: string, page: number, pages: number) => s.split(PAGE_TOKEN).join(String(page)).split(PAGES_TOKEN).join(String(pages));

function Part({ p }: { p: PrintPart }) {
  switch (p.kind) {
    case "text":
      return <p className="pv-text">{p.text}</p>;
    case "table":
      return (
        <div>
          <table className="pv-table">
            <thead>
              <tr>
                {p.head.map((h, i) => (
                  <th key={i}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {p.note && <p className="pv-text pv-note">{p.note}</p>}
        </div>
      );
    case "figure":
      return <FigureSvg className="pv-figure" figure={p.figure} strokes={p.strokes} />;
    case "blank":
      return <div className="pv-blank" style={{ height: p.height * 0.6 }} />;
    case "boxes":
      return (
        <div className="pv-boxes">
          {p.options.map((o) => (
            <span key={o}>
              <span className="pv-box" aria-hidden /> {o}
            </span>
          ))}
        </div>
      );
  }
}

function Entry({ e }: { e: PrintEntry }) {
  return (
    <div className={"pv-entry pv-style-" + e.style}>
      <div className="pv-label">{e.label}</div>
      <div className="pv-body">
        {e.parts.map((p, i) => (
          <Part key={i} p={p} />
        ))}
      </div>
    </div>
  );
}

/** Peräkkäiset twoColumn-merkinnät esitetään rinnakkain ja prose-merkinnät yhtenä tekstinä (PDF-06). */
type Group = PrintItem | { two: PrintEntry[] } | { prose: PrintEntry[] };
function grouped(items: PrintItem[]): Group[] {
  const out: Group[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (it.kind === "entry" && (it.style === "twoColumn" || it.style === "prose")) {
      const key = it.style === "twoColumn" ? "two" : "prose";
      if (last && key in last) (last as Record<string, PrintEntry[]>)[key]!.push(it);
      else out.push(key === "two" ? { two: [it] } : { prose: [it] });
    } else out.push(it);
  }
  return out;
}

/** Yhtenäinen teksti: tekstit jatkuvat samassa kappaleessa, otsikko lihavoituna edessä; taulukko tai kuva katkaisee kappaleen. */
function Prose({ entries }: { entries: PrintEntry[] }) {
  const blocks: ReactNode[] = [];
  let spans: ReactNode[] = [];
  const flush = () => {
    if (spans.length) blocks.push(<p key={blocks.length} className="pv-text pv-prose">{spans}</p>);
    spans = [];
  };
  for (const e of entries)
    e.parts.forEach((p, idx) => {
      if (p.kind === "text") {
        if (idx === 0 && e.label) spans.push(<strong key={spans.length}>{e.label}: </strong>);
        spans.push(<span key={spans.length}>{p.text} </span>);
      } else {
        flush();
        if (idx === 0 && e.label) blocks.push(<div key={blocks.length} className="pv-label pv-prose-label">{e.label}</div>);
        blocks.push(<Part key={blocks.length} p={p} />);
      }
    });
  flush();
  return <div className="pv-proseblock">{blocks}</div>;
}

function Sheet({ items, page, pages, doc }: { items: PrintItem[]; page: number; pages: number; doc: PrintDoc }) {
  return (
    <article className="pv-sheet" aria-label={tr("preview.sivu", { page: page })}>
      <div className="pv-band pv-head">
        <span>{doc.header.left}</span>
        <span>{doc.header.center}</span>
        <span>{doc.header.right}</span>
      </div>
      <div className="pv-content">
        {grouped(items).map((it, i) =>
          "two" in it ? (
            <div key={i} className="pv-bands">
              {bandsOf(it.two).map((b, k) =>
                "full" in b ? (
                  <Entry key={k} e={b.full} />
                ) : (
                  <div key={k} className="pv-two">
                    {[b.left, b.right].map((lane, j) => (
                      <div key={j} className="pv-lane">
                        {lane.map((e) => (
                          <Entry key={e.path} e={e} />
                        ))}
                      </div>
                    ))}
                  </div>
                ),
              )}
            </div>
          ) : "prose" in it ? (
            <Prose key={i} entries={it.prose} />
          ) : it.kind === "main" ? (
            <h2 key={i} className="pv-main">
              {it.title.toLocaleUpperCase("fi")}
            </h2>
          ) : it.kind === "sub" ? (
            <h3 key={i} className="pv-sub">
              {it.title}
            </h3>
          ) : it.kind === "note" ? (
            <p key={i} className="pv-text">
              {it.text}
            </p>
          ) : (
            <Entry key={i} e={it} />
          ),
        )}
      </div>
      <div className="pv-band pv-foot">
        <span>{pageText(doc.footer.left, page, pages)}</span>
        <span>{pageText(doc.footer.center, page, pages)}</span>
        <span>{pageText(doc.footer.right, page, pages)}</span>
      </div>
    </article>
  );
}

export function Preview({ id }: { id: string }) {
  const { repo, library, libraryNote, settings, toast } = useApp();
  const { mobile } = useViewport();
  const [rec, setRec] = useState<RecordData | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void repo.get(id).then((r) => live && setRec(r ?? null));
    return () => {
      live = false;
    };
  }, [repo, id]);

  const theme = useMemo(() => library?.latest("theme", "theme")?.data as Theme | undefined, [library]);
  const doc = useMemo(() => (rec && theme ? buildPrint(evaluate(rec.resolvedTemplate, rec), rec, settings, theme) : undefined), [rec, theme, settings]);
  const sheets = useMemo(() => (doc ? sheetsOf(doc.items) : []), [doc]);

  const save = async () => {
    if (!doc || !theme) return;
    setBusy(true);
    try {
      // PDF-01: pdfmake ja fontit ladataan vasta nyt, ja kaikki tulee sovelluksen mukana.
      const { createPdf, deliverPdf, loadFonts } = await import("../pdf/render");
      const fonts = await loadFonts(theme, new URL(POHJAT_URL, location.href).toString());
      const blob = await createPdf(doc, theme, fonts);
      const done = await deliverPdf(blob, doc.fileName, mobile);
      if (done === "shared") toast({ msg: tr("preview.jakovalikkoAvattu", { fileName: doc.fileName }) });
      else if (done === "downloaded") toast({ msg: tr("preview.ladattu", { fileName: doc.fileName }) });
    } catch (e) {
      toast({ msg: tr("preview.pdfNLuontiEpaonnistui", { message: e instanceof Error ? e.message : String(e) }), ms: 8000 });
    } finally {
      setBusy(false);
    }
  };

  const exportJson = async () => {
    try {
      toast({ msg: tr("preview.viety", { name: await exportToFile(repo, settings, [id]) }) });
    } catch (e) {
      toast({ msg: tr("preview.vientiEpaonnistui", { message: e instanceof Error ? e.message : String(e) }), ms: 6000 });
    }
  };

  const back = href({ view: "kertomus", id });
  return (
    <div className="preview-shell">
      <header className="nav preview-nav">
        <a className="btn btn-ghost btn-icon" href={back} aria-label={tr("preview.takaisinKertomukseen")}>
          <ArrowLeft size={18} aria-hidden />
        </a>
        <div className="nav-title">
          <div className="nav-name">{tr("preview.esikatselu")}</div>
          <div className="nav-sub">{doc?.fileName ?? ""}</div>
        </div>
        <button className="btn btn-secondary" onClick={exportJson} disabled={!rec} aria-label={tr("preview.vieJsonTiedostona")}>
          <FileJson size={16} aria-hidden />
          {!mobile && "JSON"}
        </button>
        <button className="btn btn-primary" onClick={save} disabled={!doc || busy}>
          {mobile ? <Share2 size={16} aria-hidden /> : <Download size={16} aria-hidden />}
          {busy ? tr("preview.luodaan") : mobile ? tr("preview.jaaPdf") : tr("preview.tallennaPdf")}
        </button>
      </header>
      <main className="preview-pages">
        {rec === null ? (
          <p className="hint">{tr("preview.kertomustaEiLoytynyt")}</p>
        ) : !rec || !doc ? (
          <p className="hint">{rec && !theme ? (libraryNote ?? tr("preview.ladataanTeemaa")) : tr("preview.ladataan")}</p>
        ) : sheets.length === 0 ? (
          <p className="hint">{tr("preview.kertomuksessaEiOleViela")}</p>
        ) : (
          <>
            {sheets.map((items, i) => (
              <Sheet key={i} items={items} page={i + 1} pages={sheets.length} doc={doc} />
            ))}
            <p className="hint preview-note">{tr("preview.esikatseluNayttaaSisallonSivunvaihdot")}</p>
          </>
        )}
      </main>
    </div>
  );
}
