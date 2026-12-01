// Pohjamoottorin tyypit. Vastaavat docs/tietomalli.md:tä ja public/schema/*.schema.json -skeemoja.
// Moottorissa ei ole React- eikä DOM-riippuvuuksia.

export type Scalar = string | number | boolean;

// ---- Ehdot ja säännöt ----

export type BlockStateName = "missing" | "filled" | "normal" | "abnormal" | "skipped";

export interface Condition {
  field?: string;
  context?: string;
  block?: string;
  equals?: Scalar;
  includes?: Scalar;
  /** Valitulla vaihtoehdolla (`field`) on tämä tunniste (`tags`). */
  tag?: string;
  gt?: number;
  lt?: number;
  empty?: boolean;
  state?: BlockStateName;
  columnsEqual?: [string, string];
  /** Osion aktiivinen variantti on jokin annetuista (vain lohkon, kentän tai alalöydöksen yhteydessä). */
  variant?: string | string[];
  all?: Condition[];
  any?: Condition[];
  not?: Condition;
}

export type Action =
  | { add: string; as: string; after?: string; before?: string }
  | { addBlock: Block; after?: string; before?: string }
  | { show: string[] }
  | { hide: string[] }
  | { highlight: string[] }
  | { variant: { section: string; to: string } };

export interface Rule {
  id?: string;
  when: Condition;
  then: Action[];
}

// ---- Kentät ----

export interface OptionObject {
  value: string;
  label: string;
  text?: string;
  forms?: Record<string, string>;
  /** Vaihtoehdon tunnisteet, joihin ehto `tag` viittaa (esim. oiretyyppi). */
  tags?: string[];
}
export type Option = string | OptionObject;

export type NumberRange = [number, number] | [[number, number], [number, number]];

export interface Cell {
  disabled?: true;
  default?: Scalar;
  options?: Option[];
  optionsSource?: string;
  unit?: string;
  range?: NumberRange;
  decimals?: number;
}

export interface Column {
  id: string;
  label: string;
  answer: "text" | "choice" | "number" | "yes_no";
  options?: Option[];
  optionsSource?: string;
  unit?: string;
  range?: NumberRange;
  decimals?: number;
}

export interface Row {
  id: string;
  label: string;
  options?: Option[];
  cells?: Record<string, Cell>;
}

export type Binding = { live: string } | { copy: string };

export interface Target {
  block?: string;
  mode: "self" | "prepend" | "append" | "cell";
  cell?: { row: string; column: string };
}

export type FieldType = "text" | "choice" | "number" | "yes_no" | "datetime" | "table" | "calculator" | "group" | "static" | "figure";

/** Piirrettävä kuva (KEN-20). */
export type FigureId = "thorax" | "abdomen";
/** Yksi piirretty viiva: pisteparit [x0, y0, x1, y1, …] kuvan koordinaatistossa. Yhden pisteen viiva on piste. */
export type Stroke = number[];

export interface Lookup {
  source: string;
  label?: string;
  /** Sarakkeen tunniste → kohteen tieto: `code`, `label` tai `data.<avain>`. */
  fill: Record<string, string>;
}

export interface Field {
  id: string;
  variants?: string[];
  type: FieldType;
  label?: string;
  hint?: string;
  showIf?: Condition;
  from?: Binding;
  ui?: { widget?: string };
  // text
  snippets?: string[];
  multiline?: boolean;
  maxLength?: number;
  // choice
  options?: Option[];
  optionsSource?: string;
  multiple?: boolean;
  allowOther?: boolean;
  // number
  unit?: string;
  range?: NumberRange;
  decimals?: number;
  pair?: boolean;
  // yes_no
  forms?: Record<string, string>;
  textYes?: string;
  textNo?: string;
  /** Saman kyselyn tekstikentän tunniste: tarkenne kyllä-vastauksen perään sulkuihin. */
  detail?: string;
  // datetime
  precision?: "date" | "minute";
  defaultNow?: boolean;
  // table
  columns?: Column[];
  columnGroups?: { label: string; columns: string[] }[];
  rows?: Row[];
  repeat?: boolean;
  suggestions?: Row[];
  /** Haku vaihtoehtolähteestä toistuvan taulukon riviksi. */
  lookup?: Lookup;
  // calculator
  calculator?: string;
  inputs?: Record<string, Binding>;
  target?: Target;
  output?: CalcOutput;
  // figure
  figure?: FigureId;
  // group
  fields?: Field[];
  addLabel?: string;
  minItems?: number;
  maxItems?: number;
  template?: string;
  itemTemplate?: string;
  // static
  content?: "text" | "blank" | "checkboxes";
  text?: string;
  height?: number;
}

// ---- Lohkot ----

export type OutputStyle = "text" | "table" | "value";

export interface Output {
  style?: OutputStyle;
  variants?: { when?: Condition; template?: string; style?: OutputStyle }[];
}

/** Osion laajuus (esim. suppea, laaja). */
export interface Variant {
  id: string;
  label: string;
}

export interface Subfinding {
  id: string;
  variants?: string[];
  label: string;
  normalText: string;
  snippets?: string[];
  hint?: string;
}

export interface Finding {
  normalText?: string;
  subfindings?: Subfinding[];
  normalAnswers?: Record<string, unknown>;
}

export interface Block {
  id: string;
  /** Variantit, joissa lohko näkyy; ilman tätä kaikissa. */
  variants?: string[];
  label: string;
  pdfLabel?: string;
  hint?: string;
  query?: Field[];
  template?: string;
  output?: Output;
  snippets?: string[];
  finding?: Finding;
  skipLabel?: string;
  skipText?: string;
  showIf?: Condition;
  hideable?: boolean;
  pdf?: { joinWith?: string; column?: "left" | "right" | "full" };
}

// ---- Osiot ja pohjat ----

export interface SectionPdf {
  pageBreakBefore?: boolean;
  order?: number;
  style?: "labelColumn" | "twoColumn" | "table" | "prose";
  heading?: string;
}

export interface ResolvedSection {
  as: string;
  title: string;
  description?: string;
  origin?: { id: string; version: string };
  requires?: string[];
  params?: Record<string, Scalar>;
  skipLabel?: string;
  layout?: "default" | "status";
  variants?: Variant[];
  defaultVariant?: string;
  showIf?: Condition;
  hideable?: boolean;
  pdf?: SectionPdf;
  addedByRule?: string;
  blocks?: Block[];
  sections?: ResolvedSection[];
}

export interface CalcInput {
  id: string;
  label: string;
  type: "number" | "choice";
  unit?: string;
  range?: NumberRange;
  options?: { label: string; points: number; value?: string }[];
  optional?: boolean;
}

export interface Threshold {
  min?: number;
  max?: number;
  text: string;
}

export interface CalcOutput {
  mode?: "value" | "valueWithInterpretation" | "template";
  template?: string;
}

export interface Calculator {
  schemaVersion: 1;
  id: string;
  version: string;
  title: string;
  description?: string;
  method: "score" | "formula";
  inputs: CalcInput[];
  formula?: string;
  decimals?: number;
  unit?: string;
  thresholds?: Threshold[];
  output?: CalcOutput;
  reference?: { title: string; url?: string };
}

export interface ResolvedTemplate {
  schemaVersion: 1;
  id: string;
  version: string;
  title: string;
  description?: string;
  locale?: string;
  startSection?: string;
  skipLabel?: string;
  context?: Record<string, string>;
  sections: ResolvedSection[];
  groups?: { title: string; sections: string[] }[];
  rules?: Rule[];
  pdf?: { pageSize?: string; margins?: number[] };
  calculators?: Record<string, Calculator>;
  /** Haastattelunäkymän järjestys kopiona (NOP-16, MAL-02). */
  interview?: Interview;
}

// ---- Kertomus ----

export interface TextRecord {
  generated: string;
  prefix?: string;
  suffix?: string;
  edited?: string;
  textState: "synced" | "edited" | "stale";
}

export interface BlockRecord {
  state: "missing" | "filled" | "skipped";
  finding?: "normal" | "abnormal";
  subfindings?: Record<string, { state: "normal" | "abnormal"; text?: string }>;
  skipReason?: string;
  skipText?: string;
  prevState?: "missing" | "filled" | "normal" | "abnormal";
  hidden?: boolean;
  /** Käyttäjä on merkinnyt käsitellyn lohkon tarkistettavaksi: se lasketaan puuttuvaksi, kunnes se merkitään tarkistetuksi. */
  review?: boolean;
  text?: TextRecord;
}

export interface SectionRecord {
  /** Käyttäjän valitsema variantti; voittaa säännön ja oletuksen. */
  variant?: string;
  skipped?: boolean;
  skipReason?: string;
  hidden?: boolean;
}

/** Kertomuksen muuttuva sisältö: tämän varassa moottori laskee näkymän. */
export interface RecordState {
  answers: Record<string, unknown>;
  blocks: Record<string, BlockRecord>;
  sections?: Record<string, SectionRecord>;
  ruleOverrides?: Record<string, "show" | "hide">;
}

/** Tallennettu kertomus (record.schema.json). */
export interface RecordData extends RecordState {
  recordFormatVersion: number;
  id: string;
  name: string;
  tag?: string;
  /** Ylätunnisteen tiedot (KOT-10): eivät ole pohjan vastauksia. */
  group?: string;
  organisation?: string;
  unit?: string;
  status: "draft" | "done";
  createdAt: string;
  updatedAt: string;
  template: { id: string; version: string };
  resolvedTemplate: ResolvedTemplate;
}

// ---- Teema (theme.schema.json, PDF-12) ----

export interface ThemeBand {
  left?: string;
  center?: string;
  right?: string;
}

export interface Theme {
  schemaVersion: 1;
  id: "theme";
  version: string;
  fonts: { family: string; files: { regular: string; bold: string; italic: string; boldItalic: string } };
  sizes: { body: number; label: number; heading: number; header: number };
  lineHeight: number;
  labelColumnWidth: number;
  colors: { text: string; muted: string; rule: string };
  table: { lineWidth: number; cellPadding: number };
  page: { size: "A4" | "A5" | "Letter"; margins: [number, number, number, number] };
  header?: ThemeBand;
  footer?: ThemeBand;
}

export interface Settings {
  name: string;
  /** Valmiiden kertomusten automaattipoisto päivinä (TS-06); null = pois. */
  autoDeleteDays: null | 30 | 90 | 180;
}

// ---- Tiedostot ----

export type FileKind = "template" | "component" | "calculator" | "source" | "theme" | "interview";

/** Haastattelunäkymän järjestys (NOP-16): lohkot koottavan pohjan poluilla, vaiheittain. */
export interface InterviewStep {
  id: string;
  title: string;
  hint?: string;
  blocks: string[];
}
export interface Interview {
  schemaVersion: 1;
  id: string;
  version: string;
  title: string;
  description?: string;
  steps: InterviewStep[];
}

export interface IndexEntry {
  kind: FileKind;
  id: string;
  version: string;
  path: string;
  sha256: string;
  title?: string;
  description?: string;
}

export interface Index {
  schemaVersion: 1;
  generated: string;
  minAppVersion?: string;
  files: IndexEntry[];
}

export interface Component {
  schemaVersion: 1;
  id: string;
  version: string;
  title: string;
  description?: string;
  requires?: string[];
  params?: Record<string, { type: "string" | "number" | "boolean"; default?: Scalar; description?: string }>;
  skipLabel?: string;
  layout?: "default" | "status";
  variants?: Variant[];
  defaultVariant?: string;
  blocks?: Block[];
  sections?: SectionEntry[];
  showIf?: Condition;
  hideable?: boolean;
  pdf?: SectionPdf;
}

export interface AddEntry {
  after?: string;
  before?: string;
  block?: Block;
  field?: Field;
  use?: string;
  as?: string;
}

export interface ComponentUse {
  use: string;
  as: string;
  /** Oletusvariantti tässä käyttökerrassa. */
  variant?: string;
  title?: string;
  params?: Record<string, Scalar>;
  omit?: string[];
  add?: AddEntry[];
  fields?: Record<string, Record<string, unknown>>;
  showIf?: Condition;
  hideable?: boolean;
  pdf?: SectionPdf;
}

export interface InlineSection {
  as: string;
  title: string;
  blocks?: Block[];
  sections?: SectionEntry[];
  skipLabel?: string;
  showIf?: Condition;
  hideable?: boolean;
  pdf?: SectionPdf;
}

export type SectionEntry = ComponentUse | InlineSection;

export interface Template {
  schemaVersion: 1;
  id: string;
  version: string;
  title: string;
  description?: string;
  locale?: string;
  startSection?: string;
  /** Viittaus haastattelunäkymän järjestykseen, esim. haastattelu.yleiskertomus@1 (NOP-16). */
  interview?: string;
  skipLabel?: string;
  context?: Record<string, string>;
  sections: SectionEntry[];
  groups?: { title: string; sections: string[] }[];
  rules?: Rule[];
  pdf?: { pageSize?: string; margins?: number[] };
}
