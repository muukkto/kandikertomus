import { useEffect, useRef, useState } from "react";
import { Plus, Settings as SettingsIcon, Upload } from "lucide-react";
import { useInstallHint } from "../lib/install";
import { href } from "../lib/router";
import { useViewport } from "../lib/useViewport";
import { applyImport, ImportError, type ImportPlan, type Resolution } from "../storage/exchange";
import type { RecordSummary } from "../storage/records";
import { useApp } from "./AppContext";
import { DeleteDialog, ImportDialog, NewRecordDialog, SettingsDialog } from "./dialogs";
import { exportToFile, readImport } from "./exchange";
import { Menu } from "./Menu";
import { tr } from "../i18n";

/** "Tänään 9.41", "Eilen 15.20" tai "3.11.2026". */
export function formatModified(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  const time = `${d.getHours()}.${String(d.getMinutes()).padStart(2, "0")}`;
  if (diff === 0) return tr("home.tanaan", { time: time });
  if (diff === 1) return tr("home.eilen", { time: time });
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

type Filter = "all" | "draft" | "done";
type Dlg = { kind: "new" } | { kind: "delete"; rec: RecordSummary } | { kind: "settings" } | { kind: "import"; plan: ImportPlan } | null;

/** Kehotus asentaa sovellus kotinäyttöön (TAL-03). */
function InstallBanner() {
  const { kind, install, dismiss } = useInstallHint();
  if (!kind) return null;
  return (
    <aside className="notice" aria-label={tr("home.asennaSovellus")}>
      <div>
        <strong>{tr("home.asennaSovellusKotinayttoon")}</strong>
        <p className="hint">
          {kind === "ios"
            ? tr("home.napautaSafarissaJaaPainiketta")
            : tr("home.asennettunaSovellusAvautuuOmana")}
        </p>
      </div>
      <div className="notice-actions">
        {kind === "prompt" && (
          <button className="btn btn-primary btn-sm" onClick={() => void install()}>{tr("home.asenna")}</button>
        )}
        <button className="btn btn-ghost btn-sm" onClick={dismiss}>{tr("home.eiNyt")}</button>
      </div>
    </aside>
  );
}

export function Home() {
  const { repo, listVersion, bumpList, persistence, toast, libraryNote, settings, updateSettings } = useApp();
  const fileInput = useRef<HTMLInputElement>(null);
  const { mobile, wide } = useViewport();
  const [records, setRecords] = useState<RecordSummary[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [type, setType] = useState("all");
  const [dlg, setDlg] = useState<Dlg>(null);

  useEffect(() => {
    let live = true;
    void repo.list().then((l) => live && setRecords(l));
    return () => {
      live = false;
    };
  }, [repo, listVersion]);

  const all = records ?? [];
  const count = (f: Filter) => all.filter((r) => f === "all" || r.status === f).length;
  const types = [...new Set(all.map((r) => r.type))].sort((a, b) => a.localeCompare(b, "fi"));
  const shown = all.filter((r) => (filter === "all" || r.status === filter) && (type === "all" || r.type === type));
  const open = (id: string) => (location.hash = href({ view: "kertomus", id }));

  /** Tallentaa tuotavat kertomukset ja palauttaa varmuuskopion asetukset, jos laitteella ei vielä ole omia. */
  const runImport = async (plan: ImportPlan, resolution: Resolution) => {
    try {
      const r = await applyImport(repo, plan, resolution);
      let restored = false;
      if (plan.settings && !settings.name) {
        await updateSettings(plan.settings);
        restored = true;
      }
      bumpList();
      const parts = [r.imported && tr("home.uutta", { imported: r.imported }), r.replaced && tr("home.korvattu", { replaced: r.replaced }), r.copied && tr("home.kopiona", { copied: r.copied })].filter(Boolean);
      toast({ msg: tr(restored ? "home.tuotuAsetuksetPalautettiin" : "home.tuotu", { summary: parts.join(", ") || tr("home.eiMitaan") }) });
    } catch (e) {
      toast({ msg: tr("home.tuontiEpaonnistui", { message: e instanceof Error ? e.message : String(e) }), ms: 8000 });
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const plan = await readImport(repo, file);
      if (plan.conflicts.length) setDlg({ kind: "import", plan });
      else await runImport(plan, "copy");
    } catch (e) {
      toast({ msg: e instanceof ImportError ? e.message : tr("home.tuontiEpaonnistui", { message: e instanceof Error ? e.message : String(e) }), ms: 8000 });
    }
  };

  const rowMenu = (r: RecordSummary) => [
    { label: tr("home.avaa"), onSelect: () => open(r.id) },
    {
      label: tr("home.kopioi"),
      onSelect: async () => {
        await repo.duplicate(r.id);
        bumpList();
        toast({ msg: tr("home.kopioLuotu") });
      },
    },
    {
      label: tr("home.vieJsonTiedostona"),
      onSelect: async () => {
        try {
          toast({ msg: tr("home.viety", { name: await exportToFile(repo, settings, [r.id]) }) });
        } catch (e) {
          toast({ msg: tr("home.vientiEpaonnistui", { message: e instanceof Error ? e.message : String(e) }), ms: 6000 });
        }
      },
    },
    { label: tr("home.poista"), onSelect: () => setDlg({ kind: "delete", rec: r }), danger: true },
  ];

  return (
    <div className="page">
      <header className="nav">
        <div className="nav-brand">{tr("home.kandikertomus")}</div>
        <button className="btn btn-secondary" onClick={() => fileInput.current?.click()} aria-label={tr("home.tuoKertomus")}>
          <Upload size={16} aria-hidden />
          {wide && <span>{tr("home.tuoKertomus")}</span>}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label={tr("home.valitseTuotavaTiedosto")}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = ""; // sama tiedosto voidaan valita uudelleen
            void onFile(f);
          }}
        />
        <button className="btn btn-secondary btn-icon" aria-label={tr("home.asetukset")} onClick={() => setDlg({ kind: "settings" })}>
          <SettingsIcon size={18} aria-hidden />
        </button>
      </header>

      <main className="home">
        <div className="home-head">
          <h1>{tr("home.kertomukset")}</h1>
          <button className="btn btn-primary btn-new" onClick={() => setDlg({ kind: "new" })}>
            <Plus size={18} aria-hidden />{tr("home.uusiKertomus")}</button>
        </div>
        {libraryNote && <p className="hint">{libraryNote}</p>}
        <InstallBanner />

        <div className="filters">
          <div className="seg" role="radiogroup" aria-label={tr("home.tila")}>
            {([["all", tr("home.kaikki")], ["draft", tr("home.keskeneraiset")], ["done", tr("home.valmiit")]] as [Filter, string][]).map(([f, label]) => (
              <label className="seg-opt" key={f}>
                <input type="radio" name="tila" checked={filter === f} onChange={() => setFilter(f)} />
                <span>{label}</span>
                <span className="count">{count(f)}</span>
              </label>
            ))}
          </div>
          <select className="input select" aria-label={tr("home.kertomustyyppi")} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">{tr("home.kaikkiTyypit")}</option>
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>

        <div className="list">
          {!mobile && (
            <div className="list-row list-head" aria-hidden>
              <div>{tr("home.nimi")}</div>
              <div>{tr("home.tyyppi")}</div>
              <div>{tr("home.tila")}</div>
              <div>{tr("home.muokattu")}</div>
              <div />
            </div>
          )}
          {records && shown.length === 0 && <p className="empty">{all.length ? tr("home.eiKertomuksiaTallaSuodatuksella") : tr("home.eiVielaKertomuksiaAloita")}</p>}
          {shown.map((r) => (
            <div className="list-row" key={r.id}>
              <button className="list-main" onClick={() => open(r.id)}>
                <span className="list-name">{r.name}</span>
                <span className="hint">{mobile ? [r.tag, r.status === "done" ? tr("home.valmis") : tr("home.keskenerainen"), formatModified(r.updatedAt)].filter(Boolean).join(" · ") : r.tag || "—"}</span>
              </button>
              {!mobile && (
                <>
                  <div>{r.type}</div>
                  <div>
                    <span className={"tag " + (r.status === "done" ? "tag-neutral" : "tag-outline")}>{r.status === "done" ? tr("home.valmis") : tr("home.keskenerainen")}</span>
                  </div>
                  <div className="hint">{formatModified(r.updatedAt)}</div>
                </>
              )}
              <Menu items={rowMenu(r)} label={tr("home.toiminnot", { name: r.name })} />
            </div>
          ))}
        </div>

        <p className="hint footer-note">
          {persistence?.persisted ? tr("home.pysyvaTallennustilaKaytossa") : persistence ? tr("home.pysyvaaTallennustilaaEiOle") : tr("home.tarkistetaanTallennustilaa")} · {all.length}{tr("home.kertomustaLaitteella")}</p>
      </main>

      {dlg?.kind === "new" && (
        <NewRecordDialog
          onClose={() => setDlg(null)}
          onCreated={(id) => {
            setDlg(null);
            bumpList();
            open(id);
          }}
        />
      )}
      {dlg?.kind === "delete" && (
        <DeleteDialog
          name={dlg.rec.name}
          onClose={() => setDlg(null)}
          onConfirm={async () => {
            await repo.delete(dlg.rec.id);
            setDlg(null);
            bumpList();
            toast({ msg: tr("home.kertomusPoistettu") });
          }}
        />
      )}
      {dlg?.kind === "settings" && <SettingsDialog onClose={() => setDlg(null)} />}
      {dlg?.kind === "import" && (
        <ImportDialog
          plan={dlg.plan}
          onClose={() => setDlg(null)}
          onConfirm={(resolution) => {
            const plan = dlg.plan;
            setDlg(null);
            void runImport(plan, resolution);
          }}
        />
      )}
    </div>
  );
}
