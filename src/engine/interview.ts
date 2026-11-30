// Haastattelunäkymän malli (NOP-16): pohjan `interview`-järjestys sovellettuna kertomuksen arviointiin.
// Sisältö ja tilat tulevat samoista lohkoista kuin tekstinäkymässä; tämä vain järjestää ne vaiheittain.

import type { BlockView, Evaluation, SectionView } from "./evaluate";
import type { ResolvedTemplate } from "./types";

export interface InterviewStepView {
  id: string;
  title: string;
  hint?: string;
  /** Näkyvät lohkot vaiheen järjestyksessä: ehdon, säännön, laajuuden tai käsin piilotetut ja staattiset jäävät pois. */
  blocks: BlockView[];
  /** Vaiheen lohkojen osiot, joilla on laajuusvalinta (suppea, laaja…). */
  variantSections: SectionView[];
  /** Käsittelemättömät (puuttuvat tai tarkistettavaksi merkityt) ja kaikki lohkot. */
  counts: { total: number; missing: number };
}

/** Haastattelun vaiheet, tai undefined, jos pohjalla ei ole haastattelunäkymää. */
export function interviewView(ev: Evaluation, tpl: ResolvedTemplate): InterviewStepView[] | undefined {
  if (!tpl.interview) return undefined;
  return tpl.interview.steps.map((step) => {
    const all = step.blocks.map((p) => ev.block(p)).filter((b): b is BlockView => !!b);
    const blocks = all.filter((b) => !b.hidden && b.state !== "static");
    const sectionPaths = [...new Set(all.map((b) => b.sectionPath))];
    const variantSections = sectionPaths.map((p) => ev.section(p)).filter((s): s is SectionView => !!s && !s.hidden && (s.variants?.length ?? 0) > 1);
    return {
      id: step.id,
      title: step.title,
      ...(step.hint ? { hint: step.hint } : {}),
      blocks,
      variantSections,
      counts: { total: blocks.length, missing: blocks.filter((b) => b.state === "missing" || b.review).length },
    };
  });
}
