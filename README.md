# Kandikertomus

Offline-toimiva sovellus lääketieteen kandidaatin kandikertomuksen kirjoittamiseen ja viemiseen A4-PDF:ksi. Lomake kootaan JSON-pohjista, ja kertomukset pysyvät käyttäjän omalla laitteella.

Julkaistu sovellus: <https://muukkto.github.io/kandikertomus/>

## Mitä sovellus tekee

- **Rakenteinen lomake:** kertomus koostuu osioista (anamneesi, nykytila statusosioineen, suunnitelma, lääkelista, lisätiedot). Kyselyt, painikkeet ja lausepohjat tuottavat tekstin vastauksista, ja tekstiä voi aina muokata vapaasti. Normaali-painike täyttää löydöksen, ja puuttuvat lohkot näkyvät merkittyinä.
- **Laajuudet:** statusosioille voi valita suppean tai laajan laajuuden. Tulosyy korostaa siihen liittyvät statusosiot ja voi vaihtaa laajuuden.
- **Kaksi näkymää:** tekstinäkymä kertomuksen muokkaukseen ja viimeistelyyn sekä haastattelunäkymä potilaan vierelle, jossa kyselyt ovat vaiheittain yhtenä listana. Pikahaku (Ctrl+K), kumoa ja tee uudelleen sekä pikanäppäimet nopeuttavat työtä.
- **Apuvälineet:** BMI-laskuri, ICD-10-haku työdiagnooseille, lääkehaku lääkelistaan sekä piirrettävät rintakehän ja vatsan kuvat.
- **PDF:** esikatselu ja A4-PDF luodaan laitteella ilman verkkoa. Anamneesi tulostuu yhtenäisenä tekstinä ja statusosiot palstoina.
- **Offline ja yksityisyys:** sovellus toimii ilman verkkoa ja asentuu kotinäytölle. Kertomukset tallentuvat laitteen IndexedDB-tietokantaan, eikä niitä lähetetä minnekään. Käännöksessä ei ole ulkoisia yhteyksiä, analytiikkaa eikä ulkoisia fontteja. Kertomukset voi viedä ja tuoda JSON-tiedostona, ja asetuksista voi poistaa kaikki sovelluksen tiedot.

Pohjissa ei ole nimen, henkilötunnuksen, syntymäajan, osoitteen eikä potilasnumeron kenttiä. Älä kirjoita sovellukseen tunnistetietoja; sovellus varoittaa henkilötunnuksen kaltaisesta tekstistä.

## Kehitys

Tarvitset Node.js:n version 22.12 tai uudemman (`.nvmrc`: 24).

| Komento | Tehtävä |
| --- | --- |
| `npm ci` | Asentaa riippuvuudet lukitustiedoston mukaan |
| `npm run dev` | Kehityspalvelin (<http://localhost:5173>) |
| `npm run check` | Skeemavalidoinnit, virhetestit ja yksikkötestit |
| `npm run build` | Tuotantokäännös (`dist/`) |
| `npm run check:build` | Tarkistaa käännöksen: CSP, ei ulkoisia osoitteita, polut ja manifesti |
| `npm run index` | Päivittää `public/pohjat/index.json`:n pohjien muutoksen jälkeen |
| `npm run check:versions` | Tarkistaa, ettei julkaistuja pohjan versioita ole muutettu |

Aja `npm run check` ennen jokaista committia. Käyttöliittymä on Vite + React + TypeScript, tallennus `idb`, PDF `pdfmake` ja offline-tuki `vite-plugin-pwa`. JSON-tiedostot validoidaan valmiiksi käännetyillä Ajv-validaattoreilla, joten sovellus ei tarvitse `eval`-kutsua.

### Rakenne

| Kansio | Sisältö |
| --- | --- |
| `src/engine/` | Pohjamoottori: kokoaminen, lausepohjat, ehdot ja säännöt, tilat, laskurit, haastattelu |
| `src/storage/` | IndexedDB, kertomukset, asetukset, vienti ja tuonti |
| `src/ui/` | Näkymät: koti, editori, haastattelu, esikatselu, dialogit |
| `src/pdf/`, `src/figures/` | Tulostusmalli ja pdfmake-dokumentti sekä piirrettävät kuvat |
| `src/i18n/` | Käyttöliittymän tekstit (suomi) |
| `public/pohjat/` | Pohjat, komponentit, laskurit, koodistolähteet, haastattelumääritys ja teema |
| `public/schema/` | JSON-skeemat |
| `tests/`, `tools/` | Testit ja työkalut (validointi, luettelo, tarkistukset) |
| `docs/` | Dokumentaatio |

## Pohjat

Lomakkeet määritellään tiedostoissa `public/pohjat/`: pohja (esim. `yleiskertomus`) kokoaa komponentteja, ja komponentit sisältävät lohkot, kyselyt ja lausepohjat. Tiedostot viittaavat skeemaan (`$schema`), joten VS Code tarkistaa ja täydentää kentät. Asetuksista voi esikatsella paikallisen pohjatiedoston ennen sen lisäämistä.

Muutoksen jälkeen aja `npm run index` ja `npm run check`. Julkaistu versiotiedosto (`<tunnus>-<versio>.json`) on muuttumaton, koska laitteet tallentavat tiedostot versioittain ja kertomus säilyttää kootun pohjan kopion. Sisällön muutos tehdään uutena versiona, esimerkiksi `nykytila-1.0.1.json`, ja `index.json` päivitetään. Pull requestin tarkistus hylkää muutetun versiotiedoston, liian pienen version sekä tiedoston, jonka `id` tai `version` ei vastaa nimeä.

## Muutokset ja julkaisu

`main`-haara on suojattu: muutokset tehdään pull requestilla, ja sen yhdistäminen vaatii, että työnkulun tarkistus (`build`) menee läpi. Tarkistus ajaa validoinnit, pohjien versiotarkistuksen, testit, käännöksen ja käännöksen tarkistuksen. Yhdistäminen `main`-haaraan julkaisee sovelluksen automaattisesti GitHub Pagesiin, ja sovellus tarjoaa käyttäjälle päivitystä.

Julkaisun toimintaperiaate ja repositorion asetukset on kuvattu tiedostossa [docs/julkaisu.md](docs/julkaisu.md).

## Dokumentaatio

| Tiedosto | Sisältö |
| --- | --- |
| [docs/vaatimusmaarittely.md](docs/vaatimusmaarittely.md) | Vaatimukset ja priorisointi |
| [docs/vaatimusseuranta.md](docs/vaatimusseuranta.md) | Vaatimusten toteutuminen ja todisteet |
| [docs/tietomalli.md](docs/tietomalli.md) | JSON-tietomalli kenttä kentältä |
| [docs/skeemat.md](docs/skeemat.md) | Skeemat ja validointi |
| [docs/HANDOFF.md](docs/HANDOFF.md) | Käyttöliittymä, design tokenit ja toteutusratkaisut |
| [docs/julkaisu.md](docs/julkaisu.md) | Julkaisu ja repositorion asetukset |
| [CLAUDE.md](CLAUDE.md) | Kehitysohjeet ja pysyvät rajoitteet |

## Lähteet ja lisenssit

- Fontti: Archivo, SIL Open Font License 1.1 (`public/fonts/OFL.txt`).
- Koodistot: ICD-10 (THL, Kanta-koodistopalvelu) ja lääkevalmisteet (Kanta, Lääketietokanta). Ne on muunnettu julkisista XML-julkaisuista komennoilla `node tools/convert-icd10.mjs` ja `node tools/convert-laaketietokanta.mjs`, ja lähteen alkuperä on tiedostojen `origin`-kentässä. Lähde-XML:iä ei ole repositoriossa. Koodistojen käyttöehdot ovat niiden julkaisijoiden.
- Sovellukselle ei ole määritelty lisenssiä.
