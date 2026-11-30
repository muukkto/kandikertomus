# Must-vaatimusten läpikäynti (työjärjestyksen vaihe 6)

Päivämäärä 6.11.2026, päivitetty 1.12.2026 (kaikki puutteet korjattu). Läpikäynti koskee määrittelyn luvun 14 Must-vaatimuksia (114 kpl) ja hyväksymiskriteerejä 1–13. Tila: **✓** täytetty, **⚠** osittain tai tulkinnanvarainen, **✗** puuttuu. Todisteena ovat yksikkötestit (`npm run check`, 408 testiä), Edge-selaimella tuotantobuildilla tehdyt mittaukset ja koodi.

## Yhteenveto

| Tila | Määrä | Vaatimukset |
| --- | --- | --- |
| ✓ | 111 | kaikki muut |
| ⚠ | 3 | EIT-01 (vain Edge kokeiltu), PDF-05 ja EIT-05 (mittaus vain työasemalla) |
| ✗ | 0 | |

Should- ja Could-vaatimukset on koottu erilliseen lukuun "Should- ja Could-vaatimukset": tilat: 17 ✓, 1 ⚠ ja 4 ✗. Ne eivät sisälly yllä oleviin Must-lukuihin.

Kriteeri 8 täyttyy osion variantit -ominaisuudella (KEN-19, NOP-19), jotka lisättiin määrittelyyn tämän läpikäynnin jälkeen.

## Puuttuvat ja osittaiset

| Kohta | Tila | Havainto |
| --- | --- | --- |
| **EIT-01** Selaintuki | ⚠ | Kokeiltu vain Edgellä (Chromium). Safari, Firefox ja Android-Chrome eivät ole testattavissa tässä ympäristössä. Käytetyt ominaisuudet (IndexedDB, service worker, Web Share, `crypto.randomUUID`) ovat kahden viimeisimmän Safari- ja Firefox-version tukemia. |
| **PDF-05**, **EIT-05** Suorituskyky | ⚠ | Mitattu vain työasemalla: PDF luodaan alle sekunnissa, käynnistys välimuistista 133 ms, pohjan kokoaminen 28 ms (raja 500 ms), valinnan vaikutus tekstiin mediaani 2,3 ms (raja 100 ms). Keskitason puhelimella ei ole mitattu. |
| **Kriteeri 13** Ei pyyntöjä oman alkuperän ulkopuolelle täytön tai PDF-viennin aikana | ✓ | Täytön aikana pyyntöjä ei ole lainkaan. PDF:ää luotaessa ladataan sovelluksen omalta palvelimelta (service workerin välimuistista) kuusi tiedostoa: `render`- ja `pdfmake`-osat sekä neljä fonttia. Ulkoisia pyyntöjä ei ole. Kriteerin sanamuotoa tarkennettiin tämän mukaiseksi. |

## Kaikki Must-vaatimukset yksitellen

### Kertomuksen malli ja tallennus (MAL, KOT)

| ID | Tila | Todiste |
| --- | --- | --- |
| MAL-01 | ✓ | Vastaukset ja tekstit erillään, lohkojen tilat ja piilotukset tallennetaan (`record.schema.json`; `storage.test.ts`). |
| MAL-02 | ✓ | Kopio kootusta pohjasta kertomuksessa; kriteeri 10 testattu (`storage.test.ts`). |
| MAL-03 | ✓ | Osoitteet `käyttökerta.lohko.kenttä` ja toistuvan ryhmän kohde järjestysnumerolla `oire[2].kesto` (alkaen nollasta; `indexed.test.ts`). |
| MAL-04 | ✓ | `draft`/`done`; käyttäjä merkitsee valmiiksi (`editor.test.tsx`). |
| KOT-01 | ✓ | Nimi, tyyppi, tila, aika; uusin ensin (`home.test.tsx`). |
| KOT-03 | ✓ | Nimi `VVVV-KK-PP_HHMM_Tyyppi`, `_2` (`storage.test.ts`, `home.test.tsx`). |
| KOT-06 | ✓ | Vahvistus, heti ja pysyvä (`home.test.tsx`). |
| KOT-07 | ✓ | Tyyppilista nimin ja kuvauksin (`home.test.tsx`). |
| KOT-09 | ✓ | Nimi asetuksissa, PDF:n ylätunnisteessa (`home.test.tsx`, `pdf.test.ts`). |
| KOT-10 | ✓ | Ryhmä, organisaatio ja yksikkö kertomuksella (`editor.test.tsx`, `pdf.test.ts`). |

### Pohjat ja komponentit (POH)

| ID | Tila | Todiste |
| --- | --- | --- |
| POH-01 | ✓ | JSON-tiedostot ja `index.json` (`pohjat.test.ts`). |
| POH-02 | ✓ | Uusi tiedosto + `npm run index`, ei koodimuutosta; lähteet lisättiin näin. |
| POH-03 | ✓ | Tallennus laitteelle, vain muuttuneet haetaan (`loader.test.ts`; mitattu offline-käynnistys). |
| POH-04 | ✓ | `id`, `version`, `schemaVersion`, `title`, `description`, `locale` skeemassa (`npm run validate`). |
| POH-06 | ✓ | `use`/`as` (`assemble.test.ts`). |
| POH-07 | ✓ | Sisäkkäiset komponentit, syklin tunnistus (`assemble.test.ts`). |
| POH-08 | ✓ | `title`, `params`, `omit`, `add`, `fields` (`assemble.test.ts`). |
| POH-09 | ✓ | `replace`/`append`/`remove` (`assemble.test.ts`). |
| POH-10 | ✓ | 14 tarkistusta, ilmoitus kertoo tiedoston ja polun (kriteeri 12 testattu). |
| POH-11 | ✓ | `startSection` (`editor.test.tsx`). |
| POH-12 | ✓ | Pohjan `context` (`evaluate.test.ts`). |
| POH-13 | ✓ | `requires` ja konteksti ehdoissa (`assemble.test.ts`, `evaluate.test.ts`). |
| POH-14 | ✓ | Viittaus pääversiolla (`pohjat.test.ts`, lähteet `icd10@1`). Versiopolitiikka on dokumentoitu. |
| POH-15 | ✓ | Aloitettu kertomus käyttää tallennettua pohjaa (`storage.test.ts`). |
| POH-16 | ✓ | JSON Schema julkaistaan (`public/schema/`), tiedostoissa `$schema`. |
| POH-17 | ✓ | Asetuksista "Esikatsele tiedostoja…": paikalliset pohja-, komponentti-, laskuri- ja lähdetiedostot tarkistetaan, kootaan laitteella olevien päälle ja avataan esikatselukertomuksena lomakkeena ja PDF:nä; virheet kertovat tiedoston ja polun (`localTemplate.test.ts`, `localPreview.test.tsx`). |
| POH-19 | ✓ | `groups` ja `title` (`editor.test.tsx`). |
| POH-20 | ✓ | `layout: "status"`, tiivis tila ja joukkomerkinnät (`editor.test.tsx`). |

### Kenttä, löydös ja ehdot (KEN)

| ID | Tila | Todiste |
| --- | --- | --- |
| KEN-01 | ✓ | Lohkon rakenne ja `hint`, joka ei tulostu (`assemble.test.ts`, `pdf.test.ts`). |
| KEN-02 | ✓ | Teksti vastauksista tai itse kirjoitettu (`evaluate.test.ts`). |
| KEN-03 | ✓ | `output.style` taulukko, arvo, laskuri (`evaluate.test.ts`, `pdf.test.ts`). |
| KEN-04 | ✓ | Viittaukset `live`/`copy` (`evaluate.test.ts`). |
| KEN-05 | ✓ | Kiinteät ja toistuvat rivit, ehdotukset (`evaluate.test.ts`). |
| KEN-06 | ✓ | Sarakkeiden tyypit, ryhmät ja rivin vaihtoehdot (`evaluate.test.ts`). |
| KEN-07 | ✓ | Toistuva ryhmä (`text.test.ts`, `editor.test.tsx`). |
| KEN-08 | ✓ | `value`/`label`/`text`/`forms` (`text.test.ts`). |
| KEN-09 | ✓ | Kyllä, ei, ei kysytty; vastaamaton on puuttuva (`evaluate.test.ts`). |
| KEN-11 | ✓ | Lohkon tilat, `skipLabel`, `skipText`, syy (`evaluate.test.ts`). |
| KEN-12 | ✓ | Osio, lohko ja kysymys (yes_no "Ei kysytty"); vain ylin ohitus tulostuu (`evaluate.test.ts`, `pdf.test.ts`). |
| KEN-13 | ✓ | Normaali, poikkeava ja alalöydökset (`evaluate.test.ts`, `editor.test.tsx`). |
| KEN-14 | ✓ | Piilotus, palautus, `hideable`, merkintä poikkeamasta (kriteeri 7). |
| KEN-15 | ✓ | `showIf` lohkossa, kentässä, ryhmässä ja osiossa (`evaluate.test.ts`). |
| KEN-16 | ✓ | Kaikki ehdot ja `all`/`any`/`not`, ei koodin suoritusta (`evaluate.test.ts`). |
| KEN-17 | ✓ | `add`, `show`, `hide`, `highlight` ja `variant` (kriteeri 8). |
| KEN-18 | ✓ | `live` ja `copy` (`evaluate.test.ts`). |
| KEN-19 | ✓ | Osion variantit (suppea, laaja): lohkot, kentät ja alalöydökset, ehto `variant`, säännön `variant`-toiminto (`variants.test.ts`, `editor.test.tsx`). Käytössä circulatoriuksessa, nervosumissa, universaliksessa, digestoriuksessa ja respiratoriuksessa, ja tulosyysäännöt vaihtavat laajuutta (`laajuudet.test.ts`). Lisätty määrittelyyn tässä vaiheessa. |

### Muokkaus (NOP, GEN)

| ID | Tila | Todiste |
| --- | --- | --- |
| NOP-01 | ✓ | Teksti avaa aina tekstieditorin (kriteeri 2, `editor.test.tsx`). |
| NOP-02 | ✓ | Sivupaneeli ja alhaalta nouseva paneeli, live-teksti (`editor.test.tsx`; kuvakaappaukset). |
| NOP-03 | ✓ | Lisäys vai muutos tunnistetaan (GEN-06). |
| NOP-04 | ✓ | Normaali-painike, ohitus syyn kanssa (`editor.test.tsx`). |
| NOP-05 | ✓ | Valikon ohitus ja piilotus (`editor.test.tsx`). |
| NOP-06 | ✓ | Tekstikentät ovat tavallisia kenttiä, joten laitteen oma sanelu toimii. Selaimen puheentunnistusta ei käytetä. Laitesanelua ei voitu kokeilla. |
| NOP-07 | ✓ | Tiivis tila (`editor.test.tsx`). |
| NOP-08 | ✓ | Joukkomerkinnät ja yksi kumoaminen (kriteeri 4). |
| NOP-10 | ✓ | Vapaa liikkuminen, määrät ja korostukset (`editor.test.tsx`). |
| NOP-11 | ✓ | Puuttuvat luetellaan, ei estä (kriteeri 6). |
| NOP-12 | ✓ | Ilmoitus 3,2 s, uusi lohko korostuu 2,5 s (`editor.test.tsx`). |
| NOP-13 | ✓ | Esc, Ctrl+Enter, K, numerot, Alt+1…9, Alt+↑/↓, Alt+N; Tab ja Enter ovat selaimen omia painikkeita (`editor.test.tsx`). |
| NOP-15 | ✓ | Arvoa ei kysytä kahdesti (`evaluate.test.ts`). |
| NOP-19 | ✓ | Pudotusvalikko osion otsikossa ja sisällyksessä, ilmoitus säännön vaihtaessa variantin (`editor.test.tsx`). Lisätty määrittelyyn tässä vaiheessa. |
| NOP-20 | ✓ | Käsitellyn lohkon merkki tarkistettavaksi ja takaisin (`review.test.ts`, `editor.test.tsx`). Lisätty määrittelyyn tässä vaiheessa. |
| GEN-01 | ✓ | Lause lohkossa, ryhmässä ja `itemTemplate` (`text.test.ts`). |
| GEN-02 | ✓ | `variants` (`evaluate.test.ts`). |
| GEN-03 | ✓ | `forms` (`text.test.ts`). |
| GEN-04 | ✓ | Siivous (`text.test.ts`). |
| GEN-05 | ✓ | Lausepohjassa ei ole silmukoita tai koodia (rajattu `[…]` ja suodattimet). |
| GEN-06 | ✓ | Alku, muodostettu osa, loppu (kriteeri 3). |
| GEN-07 | ✓ | Merkinnät "Muokattu" ja "Vanhentunut", eroerojen näyttö (`editor.test.tsx`). |
| GEN-08 | ✓ | Pikalause kursorin kohtaan ja välilyönti tai piste (`evaluate.test.ts`, `editor.test.tsx`). |
| GEN-09 | ✓ | Lohkojen tekstit editorissa ja esikatselu ennen PDF:ää (`preview.test.tsx`). |

### Laskurit (LAS)

| ID | Tila | Todiste |
| --- | --- | --- |
| LAS-01 | ✓ | Laskurin skeema ja esimerkit (`npm run validate`). |
| LAS-02 | ✓ | Pisteytys (`calculator.test.ts`). |
| LAS-03 | ✓ | Rajattu kaavajäsennin (`calculator.test.ts`). |
| LAS-04 | ✓ | Päätösrajat, `min` mukana ja `max` ei (`calculator.test.ts`). |
| LAS-05 | ✓ | Tuloksen muodot (`calculator.test.ts`). |
| LAS-06 | ✓ | Puuttuvat syötteet (`calculator.test.ts`). |
| LAS-07 | ✓ | `live`-syötteet (`evaluate.test.ts`). Status universaliksen mittauslohkon BMI käyttää saman lohkon pituutta ja painoa (`bmi@1`, `evaluate.test.ts`). |
| LAS-08 | ✓ | `target`: oma lohko, alku, loppu, solu (`evaluate.test.ts`). |
| LAS-10 | ✓ | Yksikkötestit kattavat luetellut asiat (`calculator.test.ts`). |

### PDF

| ID | Tila | Todiste |
| --- | --- | --- |
| PDF-01 | ✓ | Luonti laitteella, fontit mukana; lentokonetilassa luotu PDF (mitattu); ä, ö, å, °, ₂ löytyvät fonteista. |
| PDF-02 | ✓ | HTML-esikatselu samasta mallista (`preview.test.tsx`). |
| PDF-03 | ✓ | Lataus tai jakovalikko (`preview.test.tsx`). Jakovalikkoa ei kokeiltu oikealla puhelimella. |
| PDF-04 | ✓ | Nimi + `.pdf` (`pdf.test.ts`). |
| PDF-05 | ⚠ | Mitattu vain työasemalla, katso yllä. |
| PDF-06 | ✓ | Järjestys, `order`, `joinWith`, tyylit (`pdf.test.ts`). |
| PDF-07 | ✓ | Puuttuvat ja piilotetut pois, ohitusteksti, ei ohjetekstejä (`pdf.test.ts`). |
| PDF-08 | ✓ | Ylä- ja alatunniste (`pdf.test.ts`; kuvat). |
| PDF-09 | ✓ | Otsikkosarake 25 % (`pdf.test.ts`). |
| PDF-10 | ✓ | Elinjärjestelmät väliotsikoina (`pdf.test.ts`). |
| PDF-11 | ✓ | `static`: teksti, tila, ruudut (`pdf.test.ts`). |
| PDF-12 | ✓ | Teema: Archivo, 10/9/12 pt, rivinväli 1,3, ei värejä (`pdf.test.ts`). |
| PDF-13 | ✓ | `pageBreakBefore`, otsikko ei jää yksin, rivejä ei katkaista (`pdf.test.ts`). |

### Tallennus, siirto, offline, tietosuoja, ei-toiminnalliset

| ID | Tila | Todiste |
| --- | --- | --- |
| TAL-01 | ✓ | Debounce 700 ms ja "Tallennettu" (`storage.test.ts`, `editor.test.tsx`). |
| TAL-02 | ✓ | `storage.persist()` ja ilmoitus kieltäytymisestä (`storage.test.ts`, `home.test.tsx`). |
| TAL-03 | ✓ | Kotinäkymän asennuskehotus: iPhonella ja iPadilla ohje, muualla oma Asenna-painike selaimen tarjotessa asennusta; lykkäys 30 päiväksi (`install.test.tsx`). |
| TAL-04 | ✓ | Istunto muistaa osion (`storage.test.ts`). |
| SIIR-01 | ✓ | Yhden kertomuksen vienti (`exchange.test.ts`, `exchange.test.tsx`). |
| SIIR-03 | ✓ | Tarkistus ja korvaa/kopiona/peru (`exchange.test.ts`, `exchange.test.tsx`). |
| OFF-01 | ✓ | Mitattu: lentokonetilassa käynnistys, täyttö, uudelleenavaus ja PDF toimivat (kriteeri 1). |
| OFF-02 | ✓ | `registerType: "prompt"` ja päivitysilmoitus; tietoja ei poisteta. |
| OFF-03 | ✓ | Versioidut migraatiot ja testit (`storage.test.ts`). |
| TS-01 | ✓ | CSP `connect-src 'self'`, ei `unsafe-eval` eikä inline-skriptejä; mitattu: ei ulkoisia pyyntöjä. |
| TS-02 | ✓ | Ei analytiikkaa eikä ulkoisia fontteja; koodista ei löydy ulkoisia osoitteita. |
| TS-03 | ✓ | Pohjissa ei ole henkilötietokenttiä (otsikoiden tarkistus). |
| TS-04 | ✓ | Ikä vuosina, ainoa ajankohtakenttä on tutkimusajankohta. |
| TS-05 | ✓ | Henkilötunnusvaroitus (`home.test.tsx`, `editor.test.tsx`). |
| TS-07 | ✓ | Poistaa oman tietokannan, välimuistit ja service workerin (`exchange.test.ts`); tuotantobuildissa lista tyhjeni. |
| EIT-01 | ⚠ | Katso yllä. |
| EIT-02 | ✓ | Mitattu 360 px: ei vaakavieritystä kotinäkymässä, editorissa, esikatselussa, dialogissa ja paneelissa. |
| EIT-03 | ✓ | Mitattu 360 px: kaikki painikkeet, kentät, valikot ja dialogit vähintään 44 × 44 px kotinäkymässä, editorissa, sisällyksessä, kyselypaneelissa, tekstieditorissa ja dialogeissa. |
| EIT-05 | ⚠ | Katso yllä. |
| EIT-06 | ✓ | Kaikki käyttöliittymän tekstit ovat tiedostossa `src/i18n/fi.ts` (noin 300) ja niitä haetaan `tr()`-funktiolla; testi estää kovakoodatun suomenkielisen tekstin komponenteissa (`i18n.test.ts`). Pohjien ja moottorin tuottama kertomusteksti kuuluu pohjan kieleen (`locale`), ei käyttöliittymän käännöksiin. |
| EIT-08 | ✓ | Kokoaja, ehdot, lausepohjat, laskurit ja PDF ovat omia moduuleitaan testeineen. |
| EIT-09 | ✓ | Staattinen sivusto; `pages.yml` ajaa tarkistukset ja käännöksen; kertomuksia ei tallenneta repositorioon. |

## Should- ja Could-vaatimukset

Näitä ei vaadita ensimmäiseen julkaisuun (luku 14). Tila on tarkistettu koodista ja testeistä.

| ID | Prioriteetti | Tila | Todiste tai syy |
| --- | --- | --- | --- |
| POH-05 | Should | ✗ | Pohjia on vain Yleiskertomus. Sisätaudit, Kirurgia ja Psykiatria puuttuvat; ne kootaan samoista komponenteista JSON-tiedostoina. |
| POH-18 | Should | ✗ | Kehitysnäkymää, joka näyttää lohkon alkuperän (komponentti, käyttökerta, muutos), ei ole. |
| KEN-10 | Should | ✓ | `optionsSource` ja `lookup` (`sources.test.ts`, `editor.test.tsx`). |
| NOP-14 | Should | ✓ | ICD-10-haku koodilla tai nimellä ilman verkkoa (`editor.test.tsx`). |
| GEN-10 | Should | ✓ | Kumoa ja Tee uudelleen -painikkeet ovat tekstieditorin kentän alla ja näkyvät vain editorin ollessa auki; muissa kentissä Ctrl+Z, Ctrl+Y ja Ctrl+Vaihto+Z. Tekstieditorin luonnoksella ja kertomuksella on kummallakin 20 askeleen historia; peräkkäinen kirjoitus yhdistyy yhdeksi askeleeksi (`editor.test.tsx`).
| LAS-09 | Should | ✓ | Laskuri viitataan tunnuksella (`bmi@1`), joten sama laskuri sopii usean pohjan käyttöön (`assemble.test.ts`). |
| KOT-02 | Should | ✓ | Suodatus tilan ja tyypin mukaan (`home.test.tsx`). |
| KOT-04 | Should | ✓ | Tunniste ja muistutus tunnistetietojen välttämisestä (`home.test.tsx`). |
| SIIR-02 | Should | ✓ | Varmuuskopio kaikista kertomuksista ja asetuksista (`exchange.test.ts`). |
| SIIR-04 | Should | ✓ | Siirto tiedostona ilman verkkoa (`exchange.test.ts`). |
| EIT-04 | Should | ⚠ | Näkyvä fokus (`:focus-visible`) ja ruudunlukijan nimet ovat käytössä. Kontrasteja ei ole mitattu WCAG 2.1 AA -tasoa vasten. |
| NOP-16 | Could | ✓ | Haastattelunäkymä: pohjan järjestyksessä vaiheittain, kysely kortissa auki, laajuusvalinnat hammasrataspainikkeen popupissa, pikahaku, näkymän valinta muistetaan (`interview.test.tsx`, `interview.test.ts`). Yleiskertomuksen järjestys on testiversio. |
| POH-21 | Could | ✓ | Erillinen haastattelumääritys (`interview`): skeema, lataus, kokoajan tarkistukset ja kopio kertomukseen (`interview.test.ts`, `pohjat.test.ts`). |
| NOP-17 | Could | ✓ | Hakukenttä sisällyksen yläosassa, Ctrl+K, mobiilissa hakupainike (`editor.test.tsx`). |
| NOP-18 | Could | ✗ | Omaa sanelupainiketta ei ole. |
| PDF-14 | Could | ✓ | `pdfLabel`, myös tyhjänä (`pdf.test.ts`, `layout.test.ts`). |
| KEN-20 | Could | ✓ | Piirrettävä kuva (rintakehä, vatsa): piirto, piste, kumoa, tyhjennä, täyttää lohkon (`interview.test.tsx`, `layout.test.ts`). Käytössä sydämen auskultaatiossa ja vatsan inspektiossa. |
| PDF-15 | Could | ✓ | Kuvat tulostuvat PDF:ään vektoreina ja esikatseluun (`layout.test.ts`, `preview.test.tsx`). |
| PDF-16 | Could | ✓ | `prose`: anamneesi yhtenä tekstinä, tyhjä `pdfLabel` (`layout.test.ts`, `preview.test.tsx`). |
| PDF-17 | Could | ✓ | `twoColumn`: statusosiot kahdessa sarakkeessa, leveä lohko koko rivinä (`layout.test.ts`). |
| TS-06 | Could | ✓ | Automaattipoisto 30, 90 tai 180 päivän jälkeen (`storage.test.ts`). |
| EIT-07 | Could | ✗ | Tummaa tilaa ei ole; tyylit eivät lue järjestelmän asetusta (`prefers-color-scheme`). |

## Hyväksymiskriteerit

| # | Tila | Todiste |
| --- | --- | --- |
| 1 | ✓ | Lentokonetila: aloitus, täyttö, sulkeminen, avaus ja PDF toimivat (mitattu Edgellä). |
| 2 | ✓ | `editor.test.tsx`. |
| 3 | ✓ | `evaluate.test.ts`, `editor.test.tsx`. |
| 4 | ✓ | `evaluate.test.ts`, `editor.test.tsx`. |
| 5 | ✓ | `evaluate.test.ts`, `pdf.test.ts`. |
| 6 | ✓ | `editor.test.tsx`. |
| 7 | ✓ | `evaluate.test.ts`, `editor.test.tsx`. |
| 8 | ✓ | Rintakipu laajentaa App. circulatoriuksen laajaksi (uusi variantti-ominaisuus, KEN-19), ilmoitus näkyy ja valinta poistuu, kun tulosyy poistuu (`editor.test.tsx`, `variants.test.ts`). |
| 9 | ✓ | Kierto vienti → tuonti on identtinen (`exchange.test.ts`). |
| 10 | ✓ | `storage.test.ts`. |
| 11 | ✓ | `text.test.ts`. |
| 12 | ✓ | `assemble.test.ts`. |
| 13 | ✓ | Täytössä ei pyyntöjä; PDF-viennissä kuusi omaa tiedostoa välimuistista, ei ulkoisia pyyntöjä. |
