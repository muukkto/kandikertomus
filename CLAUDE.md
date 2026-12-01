# Kandikertomussovellus – ohjeet Claude Codelle

Offline-toimiva PWA, jolla lääketieteen kandidaatti kirjoittaa kandikertomuksen rakenteisesti ja vie sen A4-PDF:ksi. Lomake kootaan JSON-komponenteista. Sovellus on tekijän omaan käyttöön ja julkaistaan GitHub Pagesissa.

## Lähteet ja niiden järjestys
1. `docs/vaatimusmaarittely.md`: mitä sovellus tekee. Vaatimukset tunnuksin (esim. NOP-04) ja priorisointi (luku 14).
2. `docs/tietomalli.md` ja `public/schema/`: tiedostojen ja kertomuksen tallennusmuoto. Kokoajan 14 tarkistusta.
3. `docs/HANDOFF.md`: käyttöliittymä, vuorovaikutus, design tokenit, tallennusmuoto sekä GitHub Pages -ratkaisut.

**Ristiriidat:** jos lähteet ovat ristiriidassa tai jokin jää auki, kysy käyttäjältä. Älä valitse itse. Kun päätös on tehty, ehdota määrittelyn päivitystä.

## Komennot
```sh
npm ci                    # Node >= 22.12 (.nvmrc: 24)
npm run dev               # kehityspalvelin
npm run check             # skeemavalidoinnit + virhetestit + yksikkötestit
npm run build             # tuotantokäännös (BASE_PATH=/<repo>/ julkaisussa)
npm run index             # päivitä public/pohjat/index.json pohjien muutoksen jälkeen
```
Aja `npm run check` ennen jokaista committia. Jos muutat pohjia tai komponentteja, aja ensin `npm run index`.

## Pysyvät rajoitteet
- **Ei ulkoisia yhteyksiä** (TS-01, TS-02): ei CDN:iä, analytiikkaa, virheraportointia eikä ulkoisia fontteja. Kaikki paketoidaan mukaan. `tools/check-build.mjs` (`npm run build && npm run check:build`, ajetaan myös julkaisun työnkulussa) hylkää käännöksen, jossa on ulkoinen osoite, heikennetty CSP tai alipolun ulkopuolinen polku.
- **CSP meta-tagina** (`vite.config.ts`, vain tuotannossa): ei inline-skriptejä, ei `eval`ia eikä `new Function`ia. JSON-validointi tehdään vain valmiiksi käännetyillä validaattoreilla (`src/generated/validators.js`, `tools/build-validators.mjs`), ei Ajv:n ajonaikaisella kääntäjällä.
- **GitHub Pages:** kaikki polut basen suhteen (`import.meta.env.BASE_URL`), näkymät hash-osoitteina (`src/lib/router.ts`), ei `BrowserRouter`ia.
- **Tietosuoja:** pohjissa ei ole nimen, henkilötunnuksen, syntymäajan, osoitteen tai potilasnumeron kenttiä (TS-03). Kertomuksia ei koskaan tallenneta repositorioon tai lähetetä minnekään.
- **Alkuperä on yhteinen** muiden `<käyttäjä>.github.io`-sivujen kanssa: IndexedDB-tietokannan nimi `kandikertomus`. "Poista kaikki tiedot" (TS-07) poistaa vain sovelluksen omat tiedot ja välimuistit (`cacheId: kandikertomus`).
- **Pohjien versiot:** julkaistu versiotiedosto (`public/pohjat/<tunnus>-<versio>.json`) on muuttumaton. Sisällön muutos tehdään uutena versiona (esim. `-1.0.1`) ja `npm run index` päivittää luettelon. Pull requestin tarkistus `tools/check-versions.mjs` hylkää muutetun versiotiedoston; paikallisesti `npm run check:versions`. `main` suojataan säännöllä `.github/rulesets/main.json` (`docs/julkaisu.md`), eli muutokset tehdään pull requestilla, jonka `build`-tarkistus menee läpi.
- **Kieli:** käyttöliittymän tekstit suomeksi, koodi ja tunnisteet englanniksi (camelCase), kuten skeemoissa. Käyttöliittymän tekstit ovat tiedostossa `src/i18n/fi.ts` ja niitä haetaan `tr("avain", { parametri })`-funktiolla (EIT-06). Älä kirjoita suomenkielistä tekstiä komponentteihin: `tests/unit/i18n.test.ts` estää sen.

## Nykytila
Työjärjestyksen vaiheet 1–6 on tehty, ja sovellus on käyttökelpoinen kokonaisuus: pohjamoottori (`src/engine/`), tallennus (`src/storage/`), kotinäkymä, editori (teksti- ja haastattelunäkymä, kyselypaneeli, pikahaku, kumoa ja tee uudelleen), esikatselu ja PDF (`src/pdf/`, `src/ui/Preview.tsx`), vienti ja tuonti sekä asetukset. Perustana ovat Vite + React + TypeScript, vite-plugin-pwa (päivitys luvalla), CSP, hash-navigointi, design tokenit (`src/styles/tokens.css`), Archivo-fontit, Vitest-testit ja julkaisutyönkulku. Vaatimusten tilanne on tiedostossa `docs/vaatimusseuranta.md`: kaikki Must-vaatimukset täyttyvät, ja Should- ja Could-vaatimuksista puuttuvat vain POH-05, POH-18, NOP-18 ja EIT-07 (EIT-04 osittain).

`public/pohjat/` sisältää komponentit (anamneesi, nykytila, seitsemän statusosiota, suunnitelma, lääkelista, opettajan palaute), pohjan `yleiskertomus-1.0.3.json`, haastattelumäärityksen `haastattelu.yleiskertomus-1.0.2.json` (anamneesin osiot 1.0.1, `anamneesi.nykysairaus` 1.0.2 ja `status.app-digestorius` 1.0.1, vanhat tiedostot pysyvät muuttumattomina), BMI-laskurin `bmi-1.0.0.json`, koodistolähteet (`icd10`, `laakkeet`), teeman `theme-1.0.0.json` ja luettelon. `tests/fixtures/export.esimerkki-rintakipu.json` on esimerkkipotilas tallennusmuodossa.

## Työjärjestys
Vaiheet 1–6 on tehty; lista kuvaa, miten sovellus on rakennettu, ja ohjaa mahdollista jatkotyötä. Tee vaiheet järjestyksessä. Jokaisen vaiheen lopuksi `npm run check` ja lyhyt yhteenveto käyttäjälle.

1. **Pohjamoottori** (`src/engine/`, ei React-riippuvuuksia), yksikkötestit kattavasti:
   - Pohjien lataus (POH-01–03): `index.json` → IndexedDB, vain muuttuneet tiedostot (`sha256`), offline-käyttö tallennetuilla.
   - Kokoaminen: `use`, `as`, `params`, `omit`, `add`, `fields`/Patch, `requires`, `groups`, `title`. Tuottaa `ResolvedTemplate`-rakenteen. Kokoajan 14 tarkistusta virheilmoituksineen (tiedosto + polku).
   - Lausepohjat (luku 7 / GEN): paikkamerkit, suodattimet, valinnaiset osat, `variants`, siivous.
   - Ehdot ja säännöt (KEN-16, KEN-17): `add`, `addBlock`, `show`, `hide`, `highlight`; peruminen ja `ruleOverrides`.
   - Lohkojen tilat (missing/filled/skipped, normal/abnormal, piilotettu) ja tekstitila (synced/edited/stale, prefix + generated + suffix).
   - Laskurit (LAS): rajattu kaavajäsennin, päätösrajat.
   - Testaa esimerkkipotilaalla: koottu pohja ja tuotetut tekstit.
2. **Tallennus:** IndexedDB (`idb`), `record.schema.json`-muoto, versioidut migraatiot testeineen (OFF-03), `navigator.storage.persist()`.
3. **Näkymät** HANDOFF.md:n mukaan: kotinäkymä, editori, yhtenäinen lohkorivi, kyselypaneeli (bottom sheet mobiilissa), dialogit, toastit, pikanäppäimet.
4. **Esikatselu ja PDF:** pdfmake (dynaaminen `import()`), teema `theme-1.0.0.json`, fontit `public/fonts/` → pdfmaken `vfs`. PDF-01–13.
5. **Vienti, tuonti ja asetukset:** `export.schema.json`, nimiristiriidan käsittely, TS-05–07.
6. **Viimeistely:** käy määrittelyn luvun 14 Must-vaatimukset läpi yksi kerrallaan ja raportoi puuttuvat.

## Avoimet kysymykset (kysy käyttäjältä, kun vaihe tulee vastaan)
Ei avoimia kysymyksiä.

## Haastattelunäkymä
Pohja voi viitata haastattelumääritykseen (`interview: "id@major"`, tiedosto `public/pohjat/haastattelu.*.json`, skeema `interview.schema.json`). Määritys vain järjestää pohjan lohkot vaiheittain (NOP-16, POH-21); sisältö tulee pohjasta. Moottori: `src/engine/interview.ts`, käyttöliittymä `src/ui/editor/Interview.tsx` ja `QueryBody.tsx` (kenttien yhteinen toteutus paneelille ja kortille).

## Piirrettävät kuvat ja PDF-esitystavat
Kyselyn kenttätyyppi `figure` (KEN-20) piirtää viivoja rintakehän tai vatsan kuvaan. Ääriviivat ovat vektoridataa tiedostossa `src/figures/figures.ts`, ja sama data piirretään SVG:nä (`src/ui/FigureSvg.tsx`, `FigureField.tsx`) ja pdfmaken canvasina (`src/pdf/docDefinition.ts`). Osion `pdf.style` voi olla `labelColumn`, `twoColumn` (palstat lohkon `pdf.column`-asetuksella, muuten `bandsOf` ja `isWide` tiedostossa `src/pdf/model.ts`), `table` tai `prose` (yhtenäinen teksti; tyhjä `pdfLabel` jättää otsikon pois).

## Koodistot
XML-lähteet (`icd10_thl.xml`, `2022_kanta_laaketietokanta_*.xml`) ovat projektin juuressa mutta eivät repositoriossa (`.gitignore`). Uusi julkaisu: `node tools/convert-icd10.mjs` tai `node tools/convert-laaketietokanta.mjs` (lisää `--version=1.1.0`), sitten `npm run index`. Lähteitä käytetään taulukoiden `lookup`-haulla: `suunnitelma` (työdiagnoosit, `icd10@1`) ja `laakelista` (`laakkeet@1`).
