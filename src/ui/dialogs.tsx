import { useEffect, useRef, useState } from "react";
import type { BlockView, Evaluation } from "../engine/evaluate";
import type { RecordData, Settings } from "../engine/types";
import { HETU_WARNING, looksLikeHetu, PRIVACY_NOTE } from "../lib/hetu";
import { href } from "../lib/router";
import { deleteKandiDb } from "../storage/db";
import type { ImportPlan, Resolution } from "../storage/exchange";
import { buildLocalPreview, type LocalValidators } from "../storage/localTemplate";
import { recordName } from "../storage/records";
import { wipeAllData } from "../storage/wipe";
import { useApp } from "./AppContext";
import { Dialog } from "./Dialog";
import { exportToFile } from "./exchange";
import { tr } from "../i18n";

// ---- Uusi kertomus (HANDOFF: 2) ----

export function NewRecordDialog({ onClose, onCreated }: { onClose(): void; onCreated(id: string): void }) {
  const { library, libraryNote, repo, toast } = useApp();
  const templates = library?.templates() ?? [];
  const [selected, setSelected] = useState<string>("");
  const [info, setInfo] = useState<MetaValues>({ tag: "", group: "", organisation: "", unit: "" });
  const [names, setNames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => new Date());

  useEffect(() => {
    void repo.names().then(setNames);
  }, [repo]);

  const current = templates.find((t) => t.id === selected) ?? templates.find((t) => t.id === "yleiskertomus") ?? templates[0];

  const create = async () => {
    if (!current) return;
    setBusy(true);
    try {
      const rec = await repo.create(library!, current.id, info);
      onCreated(rec.id);
    } catch (e) {
      toast({ msg: tr("dialogs.kertomuksenLuontiEpaonnistui", { message: e instanceof Error ? e.message.split("\n")[0] : String(e) }), ms: 6000 });
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={tr("dialogs.uusiKertomus")}
      onClose={onClose}
      actions={
        <>
          <button className="btn btn-secondary" onClick={onClose}>{tr("dialogs.peru")}</button>
          <button className="btn btn-primary" onClick={create} disabled={!current || busy}>{tr("dialogs.aloitaTaytto")}</button>
        </>
      }
    >
      {!templates.length ? (
        <p>{libraryNote ?? tr("dialogs.ladataanPohjia")}</p>
      ) : (
        <>
          <fieldset className="radio-list" aria-label={tr("dialogs.kertomustyyppi")}>
            {templates.map((t) => (
              <label className={"radio-card" + (current?.id === t.id ? " selected" : "")} key={t.id}>
                <span className="radio">
                  <input type="radio" name="tyyppi" checked={current?.id === t.id} onChange={() => setSelected(t.id)} />
                  <span className="dot" />
                </span>
                <span>
                  <strong>{t.title ?? t.id}</strong>
                  {t.description && <span className="hint block">{t.description}</span>}
                </span>
              </label>
            ))}
          </fieldset>
          <MetaFields value={info} onChange={setInfo} />
          <p className="hint">{tr("dialogs.tiedostonimi")}<code>{recordName(now, current?.title ?? current?.id ?? "", names)}</code>
          </p>
        </>
      )}
    </Dialog>
  );
}

/** Kertomuksen tiedot (KOT-04, KOT-10): tunniste sekä ylätunnisteen ryhmä, organisaatio ja yksikkö. */
export interface MetaValues {
  tag: string;
  group: string;
  organisation: string;
  unit: string;
}

export function MetaFields({ value, onChange }: { value: MetaValues; onChange(v: MetaValues): void }) {
  return (
    <>
      <TagField value={value.tag} onChange={(tag) => onChange({ ...value, tag })} />
      <div className="field">
        <label htmlFor="m-group">{tr("dialogs.ryhmaTaiKurssiValinnainen")}</label>
        <input id="m-group" className="input" value={value.group} onChange={(e) => onChange({ ...value, group: e.target.value })} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="m-org">{tr("dialogs.sairaalaTaiOrganisaatioValinnainen")}</label>
        <input id="m-org" className="input" value={value.organisation} onChange={(e) => onChange({ ...value, organisation: e.target.value })} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="m-unit">{tr("dialogs.yksikkoTaiOsastoValinnainen")}</label>
        <input id="m-unit" className="input" value={value.unit} onChange={(e) => onChange({ ...value, unit: e.target.value })} autoComplete="off" />
      </div>
    </>
  );
}

/** Tunnistekenttä, jonka alla yksityisyysohje ja henkilötunnusvaroitus (KOT-04, TS-05). */
export function TagField({ value, onChange }: { value: string; onChange(v: string): void }) {
  return (
    <div className="field">
      <label htmlFor="tag">{tr("dialogs.tunnisteValinnainen")}</label>
      <input id="tag" className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={tr("dialogs.esimOsasto4Potilas")} autoComplete="off" />
      <p className="hint accent">{PRIVACY_NOTE}</p>
      {looksLikeHetu(value) && (
        <p className="warn-box" role="alert">
          {HETU_WARNING}
        </p>
      )}
    </div>
  );
}

// ---- Poisto (HANDOFF: 6) ----

export function DeleteDialog({ name, onClose, onConfirm }: { name: string; onClose(): void; onConfirm(): void }) {
  return (
    <Dialog
      title={tr("dialogs.poistaKertomus")}
      onClose={onClose}
      actions={
        <>
          <button className="btn btn-secondary" onClick={onClose}>{tr("dialogs.peru")}</button>
          <button className="btn btn-primary" onClick={onConfirm}>{tr("dialogs.poista")}</button>
        </>
      }
    >
      <p>
        <strong>{name}</strong>{tr("dialogs.poistetaanPysyvastiTaltaLaitteelta")}</p>
    </Dialog>
  );
}

// ---- Asetukset (HANDOFF: 6) ----

const AUTODELETE: [Settings["autoDeleteDays"], string][] = [
  [null, tr("dialogs.eiKoskaan")],
  [30, tr("dialogs.30Pv")],
  [90, tr("dialogs.90Pv")],
  [180, tr("dialogs.180Pv")],
];

export function SettingsDialog({ onClose }: { onClose(): void }) {
  const { settings, updateSettings, persistence, repo, toast } = useApp();
  const [wipe, setWipe] = useState(false);
  const [local, setLocal] = useState(false);
  const [draft, setDraft] = useState<Settings>(settings);
  const [usage, setUsage] = useState<string | null>(null);
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    void repo.list().then((l) => setCount(l.length));
    const s = typeof navigator !== "undefined" ? navigator.storage : undefined;
    void s?.estimate?.().then((e) => e.usage !== undefined && setUsage(tr("dialogs.mtKaytossa", { mb: (e.usage / 1024 / 1024).toFixed(1) })));
  }, [repo]);

  const save = async () => {
    await updateSettings({ ...draft, name: draft.name.trim() });
    toast({ msg: tr("dialogs.asetuksetTallennettu") });
    onClose();
  };

  const exportAll = async () => {
    try {
      toast({ msg: tr("dialogs.viety", { name: await exportToFile(repo, settings) }) });
    } catch (e) {
      toast({ msg: e instanceof Error ? e.message : String(e), ms: 6000 });
    }
  };

  if (wipe) return <WipeDialog onClose={() => setWipe(false)} />;
  if (local) return <LocalTemplateDialog onClose={() => setLocal(false)} />;

  return (
    <Dialog
      title={tr("dialogs.asetukset")}
      onClose={onClose}
      actions={
        <>
          <button className="btn btn-secondary" onClick={onClose}>{tr("dialogs.peru")}</button>
          <button className="btn btn-primary" onClick={save}>{tr("dialogs.tallenna")}</button>
        </>
      }
    >
      <div className="stack">
        <div className="field">
          <label htmlFor="s-name">{tr("dialogs.nimiPdfNYlatunnisteeseen")}</label>
          <input id="s-name" className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoComplete="name" />
        </div>
        <div className="field">
          <label id="s-auto">{tr("dialogs.valmiidenKertomustenAutomaattipoisto")}</label>
          <div className="seg" role="radiogroup" aria-labelledby="s-auto">
            {AUTODELETE.map(([v, label]) => (
              <label className="seg-opt" key={label}>
                <input type="radio" name="autodelete" checked={draft.autoDeleteDays === v} onChange={() => setDraft({ ...draft, autoDeleteDays: v })} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="field">
          <label>{tr("dialogs.tallennustila")}</label>
          <p className="hint" style={{ margin: 0 }}>
            {persistence?.persisted ? tr("dialogs.pysyvaTallennustilaKaytossa") : persistence?.supported === false ? tr("dialogs.selainEiTuePysyvaa") : tr("dialogs.selainEiOleMyontanyt")}{" "}
            {count !== null && tr("dialogs.kertomustaLaitteella", { count: count })} {usage}
          </p>
          <p className="hint" style={{ margin: 0 }}>{tr("dialogs.lisaaSovellusKotiValikkoon")}</p>
        </div>
        <div className="field">
          <label>{tr("dialogs.varmuuskopio")}</label>
          <p className="hint" style={{ margin: 0 }}>{tr("dialogs.vieKaikkiKertomuksetJa")}</p>
          <div>
            <button className="btn btn-secondary" onClick={exportAll} disabled={!count}>{tr("dialogs.vieKaikkiKertomukset")}</button>
          </div>
        </div>
        <div className="field">
          <label>{tr("dialogs.pohjanEsikatselu")}</label>
          <p className="hint" style={{ margin: 0 }}>{tr("dialogs.pohjanEsikatseluOhje")}</p>
          <div>
            <button className="btn btn-secondary" onClick={() => setLocal(true)}>{tr("dialogs.esikatseleTiedostoja")}</button>
          </div>
        </div>
        <div className="field">
          <button className="btn btn-secondary" onClick={() => setWipe(true)}>{tr("dialogs.poistaKaikkiTiedot")}</button>
        </div>
      </div>
    </Dialog>
  );
}

// ---- Kertomuksen tiedot (HANDOFF: 6, KOT-10) ----

export function MetaDialog({ rec, initial, onClose, onSave }: { rec: RecordData; initial: MetaValues; onClose(): void; onSave(v: MetaValues): void }) {
  const { settings } = useApp();
  const [v, setV] = useState(initial);

  return (
    <Dialog
      title={tr("dialogs.kertomuksenTiedot")}
      onClose={onClose}
      actions={
        <>
          <button className="btn btn-secondary" onClick={onClose}>{tr("dialogs.peru")}</button>
          <button className="btn btn-primary" onClick={() => onSave(v)}>{tr("dialogs.tallenna")}</button>
        </>
      }
    >
      <div className="stack">
        <MetaFields value={v} onChange={setV} />
        <dl className="info">
          <dt>{tr("dialogs.kertomustyyppi")}</dt>
          <dd>
            {rec.resolvedTemplate.title} ({rec.template.id} {rec.template.version})
          </dd>
          <dt>{tr("dialogs.tiedostonimi2")}</dt>
          <dd>{rec.name}</dd>
          <dt>{tr("dialogs.kandidaatti")}</dt>
          <dd>{settings.name || tr("dialogs.eiAsetettu")}{tr("dialogs.muutaAsetuksissa")}</dd>
        </dl>
      </div>
    </Dialog>
  );
}

// ---- Merkitse valmiiksi (HANDOFF: 6, NOP-11) ----

export function FinalizeDialog({ ev, onClose, onConfirm, onGo }: { ev: Evaluation; onClose(): void; onConfirm(): void; onGo(b: BlockView): void }) {
  const missing = ev.missing.filter((b) => ev.section(b.sectionPath));
  return (
    <Dialog
      title={tr("dialogs.merkitseValmiiksi")}
      onClose={onClose}
      wide
      actions={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            {missing.length ? tr("dialogs.jatkaTayttoa") : tr("dialogs.peru")}
          </button>
          <button className="btn btn-primary" onClick={onConfirm}>{tr("dialogs.merkitseValmiiksi")}</button>
        </>
      }
    >
      {missing.length === 0 ? (
        <p>{tr("dialogs.kaikkiLohkotOnKasitelty")}</p>
      ) : (
        <>
          <p>
            {missing.length} {missing.length === 1 ? tr("dialogs.lohkoOn") : tr("dialogs.lohkoaOn")}{tr("dialogs.vielaKasittelemattaPuuttuvatLohkot")}</p>
          <ul className="missing-list">
            {missing.map((b) => (
              <li key={b.path}>
                <button className="btn btn-ghost" onClick={() => onGo(b)}>
                  <span className="hint">{ev.section(b.sectionPath)?.section.title}</span> <span>{b.block.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}


// ---- Tuonti: nimiristiriita (SIIR-03) ----

export function ImportDialog({ plan, onClose, onConfirm }: { plan: ImportPlan; onClose(): void; onConfirm(r: Resolution): void }) {
  const n = plan.conflicts.length;
  return (
    <Dialog
      title={tr("dialogs.tuoKertomus")}
      onClose={onClose}
      actions={
        <>
          <button className="btn btn-secondary" onClick={onClose}>{tr("dialogs.peru")}</button>
          <button className="btn btn-secondary" onClick={() => onConfirm("copy")}>{tr("dialogs.tuoKopiona")}</button>
          <button className="btn btn-primary" onClick={() => onConfirm("replace")}>{tr("dialogs.korvaa")}</button>
        </>
      }
    >
      <p>
        {n === 1 ? tr("dialogs.laitteellaOnJoKertomus") : tr("dialogs.laitteellaOnJoKertomusta", { n: n })}
      </p>
      <ul className="missing-list">
        {plan.conflicts.map((c) => (
          <li key={c.incoming.id}>
            <strong>{c.incoming.name}</strong>
          </li>
        ))}
      </ul>
      <p className="hint">{tr("dialogs.korvaaPoistaaLaitteellaOlevan")}{plan.fresh.length > 0 && tr("dialogs.lisaksiTuodaanUuttaKertomusta", { length: plan.fresh.length })}{tr("dialogs.peruEiTuoMitaan")}</p>
    </Dialog>
  );
}

// ---- Poista kaikki tiedot (TS-07) ----

export function WipeDialog({ onClose }: { onClose(): void }) {
  const { db } = useApp();
  const [state, setState] = useState<"idle" | "busy" | "blocked" | "error">("idle");
  const [error, setError] = useState("");

  const wipe = async () => {
    setState("busy");
    try {
      await wipeAllData({
        closeDb: () => db.close(),
        deleteDb: (onBlocked) => deleteKandiDb(undefined, onBlocked),
        caches: typeof caches === "undefined" ? undefined : caches,
        serviceWorker: typeof navigator === "undefined" ? undefined : navigator.serviceWorker,
        scope: new URL(import.meta.env.BASE_URL, location.origin).href,
        onBlocked: () => setState("blocked"),
      });
      location.replace(import.meta.env.BASE_URL);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  };

  return (
    <Dialog
      title={tr("dialogs.poistaKaikkiTiedot2")}
      onClose={onClose}
      actions={
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={state === "busy"}>{tr("dialogs.peru")}</button>
          <button className="btn btn-primary" onClick={wipe} disabled={state === "busy"}>{tr("dialogs.poistaKaikki")}</button>
        </>
      }
    >
      <p>{tr("dialogs.kaikkiKertomuksetAsetuksetTallennetut")}</p>
      <p className="hint">{tr("dialogs.vieKertomuksetEnsinVarmuuskopioksi")}</p>
      {state === "blocked" && <p className="warn-box" role="alert">{tr("dialogs.toinenValilehtiPitaaSovellusta")}</p>}
      {state === "error" && <p className="warn-box" role="alert">{tr("dialogs.poistoEpaonnistui")}{error}</p>}
    </Dialog>
  );
}

// ---- Esikatselu paikallisesta pohja- tai komponenttitiedostosta (POH-17) ----

export function LocalTemplateDialog({ onClose }: { onClose(): void }) {
  const { library, repo, toast, bumpList } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const run = async (list: FileList | null) => {
    if (!list?.length) return;
    setErrors([]);
    if (!library) return setErrors([tr("dialogs.pohjatLadataan")]);
    setBusy(true);
    try {
      const files = await Promise.all([...list].map(async (f) => ({ name: f.name, text: await f.text() })));
      const validators = (await import("../generated/validators.js")) as unknown as LocalValidators;
      const res = buildLocalPreview(files, library, validators);
      if (!res.ok) return setErrors(res.errors);
      const rec = await repo.createFromResolved(res.resolved, { tag: tr("localTemplate.tagi") });
      bumpList();
      toast({ msg: tr("dialogs.esikatselukertomusLuotu", { name: rec.name }), ms: 6000 });
      onClose();
      location.hash = href({ view: "kertomus", id: rec.id });
    } catch (e) {
      setErrors([tr("dialogs.esikatseluEpaonnistui", { message: e instanceof Error ? e.message : String(e) })]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={tr("dialogs.esikatseleTiedostojaOtsikko")}
      onClose={onClose}
      wide
      actions={
        <>
          <button className="btn btn-secondary" onClick={onClose}>{tr("dialogs.sulje")}</button>
          <button className="btn btn-primary" onClick={() => input.current?.click()} disabled={busy}>{tr("dialogs.valitseTiedostot")}</button>
        </>
      }
    >
      <p>{tr("dialogs.esikatseluOhje")}</p>
      <input
        ref={input}
        type="file"
        multiple
        accept=".json,application/json"
        hidden
        aria-label={tr("dialogs.valitseEsikatseltavatTiedostot")}
        onChange={(e) => {
          const files = e.target.files;
          void run(files).finally(() => {
            e.target.value = "";
          });
        }}
      />
      {errors.length > 0 && (
        <div className="warn-box" role="alert">
          <strong>{tr("dialogs.esikatseluVirheet")}</strong>
          <ul className="missing-list">
            {errors.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
