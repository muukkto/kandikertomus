# Kandikertomus

Offline-toimiva PWA kandikertomusten kirjoittamiseen ja PDF-vientiin. Lomakkeet kootaan JSON-komponenteista, ja kertomukset pysyvät laitteella.

## Aloitus

Tarvitset Node.js:n version 22.12 tai uudemman (suositus 24 LTS) ja Gitin.

```sh
npm ci
npm run dev        # http://localhost:5173
npm run check      # validoinnit ja testit
```

Kehitys jatkuu Claude Codella: avaa kansio ja pyydä "Lue CLAUDE.md ja docs/vaatimusseuranta.md." Työjärjestyksen vaiheet 1–6 on tehty.

## Julkaisu GitHub Pagesiin

1. Luo GitHubiin uusi **julkinen** repositorio, esimerkiksi `kandikertomus`.
2. Vie tämä kansio sinne:
   ```sh
   git init -b main
   git add .
   git commit -m "Aloitusrunko"
   git remote add origin https://github.com/<käyttäjä>/kandikertomus.git
   git push -u origin main
   ```
3. Valitse repositorion asetuksista **Settings → Pages → Source: GitHub Actions**.
4. Työnkulku `.github/workflows/pages.yml` validoi pohjat, ajaa testit ja julkaisee sovelluksen osoitteeseen `https://<käyttäjä>.github.io/kandikertomus/`. Jokainen push `main`-haaraan julkaisee uuden version, ja sovellus tarjoaa päivitystä käyttäjälle.

Puhelimessa avaa osoite ja lisää sovellus Koti-valikkoon. iPhonessa tämä myös estää Safaria poistamasta tallennettuja kertomuksia.

## Repositorion suojaus

Kun ensimmäinen push on tehty ja Pages toimii, ota käyttöön alla olevat suojaukset. Ne ovat repositorion asetuksia, joten ne eivät aktivoidu pelkällä tiedostojen pushaamisella; tiedostot `.github/rulesets/main.json` ja `.github/security-settings.json` sisältävät asetukset valmiina.

**Secret scanning ja push protection.** GitHub etsii repositoriosta avaimia ja salasanoja ja estää pushin, jos commit sisältää sellaisen. Ne ovat ilmaisia julkiselle repositoriolle. Avaa **Settings → Advanced Security** ja ota käyttöön *Secret scanning* ja *Push protection*, tai aja komento `gh api repos/<käyttäjä>/kandikertomus --method PATCH --input .github/security-settings.json`.

**Main-haaran suojaus**, jotta siihen ei pääse ilman läpimenevää tarkistusta:

1. Avaa repositoriossa **Settings → Rules → Rulesets → New ruleset → Import a ruleset** ja valitse tiedosto `.github/rulesets/main.json`. Komentoriviltä sama onnistuu komennolla `gh api repos/<käyttäjä>/kandikertomus/rulesets --method POST --input .github/rulesets/main.json`.
2. Sääntö estää suoran pushin ja haaran poiston sekä pakottaa muutokset pull requestin kautta. Pull requestin yhdistäminen vaatii, että työnkulun `build`-tehtävä menee läpi (validoinnit, versiotarkistus, testit ja käännös) ja haara on ajan tasalla. Hyväksyntöjä ei vaadita, joten yksin työskentelevä voi yhdistää oman pull requestinsa.
3. Ensimmäinen push tehdään ennen sääntöä. Sääntö ei ohita ketään (`bypass_actors` on tyhjä), joten myös omistaja tekee muutokset pull requestilla.

Tarkistus (`build`) ajaa validoinnit, pohjien versiotarkistuksen, testit, käännöksen ja käännöksen tarkistuksen (`tools/check-build.mjs`: CSP ilman eval-kutsua ja inline-skriptejä, ei ulkoisia osoitteita eikä palveluita, polut ja manifesti julkaisun alipolun alla). Paikallisesti käännöksen tarkistuksen voi ajaa komennolla `npm run build && npm run check:build`.

Päivittäinen työ: `git switch -c muutos`, commit, `git push -u origin muutos`, pull request GitHubissa ja yhdistäminen, kun tarkistus on vihreä. Yhdistäminen `main`-haaraan julkaisee uuden version.

## Pohjien versiot

Julkaistu pohjan tai komponentin versiotiedosto (`public/pohjat/<tunnus>-<versio>.json`) on muuttumaton, koska laitteet tallentavat tiedostot versioittain ja kertomus säilyttää kootun pohjan kopion. Sisällön muutos tehdään uutena versiona: kopioi tiedosto nimelle `<tunnus>-1.0.1.json`, muuta sitä, korjaa tiedoston `version`-kenttä ja aja `npm run index`. Pull requestin tarkistus (`tools/check-versions.mjs`) hylkää muutetun versiotiedoston, liian pienen version sekä tiedoston, jonka `id` tai `version` ei vastaa nimeä. Vanhan version voi poistaa, kun uudempi on jäljellä. Paikallisesti saman voi ajaa komennolla `npm run check:versions`. Tarkistus ohitetaan, kun perushaaraa ei vielä ole (ensimmäinen julkaisu).

## Pohjien muokkaus

Pohjat, komponentit ja teema ovat kansiossa `public/pohjat/`. Muutoksen jälkeen:

```sh
npm run index      # päivittää index.json:n tiivisteet ja uudet tiedostot
npm run check
```

VS Code tarkistaa ja täydentää kentät tiedostojen `$schema`-viittauksen avulla.

## Dokumentaatio

| Tiedosto | Sisältö |
| --- | --- |
| `docs/vaatimusmaarittely.md` | Vaatimukset ja priorisointi |
| `docs/tietomalli.md` | JSON-tietomalli kenttä kentältä |
| `docs/HANDOFF.md` | Käyttöliittymä, design tokenit ja toteutusratkaisut |
| `docs/skeemat.md` | Skeemat ja validointi |
| `CLAUDE.md` | Työjärjestys ja rajoitteet kehitykselle |

Fontti: Archivo, SIL Open Font License 1.1 (`public/fonts/OFL.txt`).
