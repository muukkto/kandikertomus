# Vaatimusmäärittely: Kandikertomussovellus (PWA)

Nov 5, 2026 · @Topias

## Keskeiset ratkaisut

Sovellus on omaan käyttöön tehty selainsovellus (PWA), jolla kandikertomus kirjoitetaan rakenteisesti ja viedään PDF:ksi. Kertomukset pysyvät laitteella, ja pohjat haetaan omalta palvelimelta.

- **Lomake koostuu tekstilohkoista.** Lohko on otsikko ja leipäteksti samassa muodossa kuin PDF:ssä. Tekstiä muokataan suoraan lohkossa, ja lohkon kysely avataan sen omasta painikkeesta. Vastauksista muodostuu teksti (luvut 5 ja 6).
- **Pohjat kootaan komponenteista.** Yhteiset osiot, kuten App. circulatorius, määritellään kerran, ja pohja kirjaa vain omat muutoksensa (luku 4).
- **Lomake mukautuu vastauksiin.** Pohjan säännöt voivat esimerkiksi lisätä laajennetun statuksen tulosyyn perusteella (luku 5).
- **Puuttuva, ohitettu ja piilotettu ovat eri asioita.** Ohitettu ("Ei tutkittu" tai "Ei kysytty") on aina käyttäjän tietoinen valinta ja näkyy PDF:ssä, puuttuva ei tulostu, ja piilotettu lohko ei kuulu kertomukseen (luku 5).
- **Nopeus tulee normaalimerkinnöistä.** Status merkitään ensin normaaliksi, ja sen jälkeen muutetaan vain poikkeavat löydökset (luku 6).
- **Teksti muodostetaan lausepohjilla, ja käsin muokattu teksti säilyy.** Sovellus ei koskaan ylikirjoita muokattua tekstiä kysymättä (luku 7).
- **Laskurit ja PDF-ulkoasu määritellään tiedostoina.** Laskurin päätösrajat ovat sen määrittelyssä (luku 8), ja PDF käyttää yhteistä teemaa (luku 9).
- **Kertomus tallentaa kopion kootusta pohjasta.** Vanha kertomus aukeaa samanlaisena, vaikka pohja muuttuisi (luku 2).

Vaatimukset on numeroitu (esim. POH-06) ja priorisoitu luvussa 14. Tehdyt päätökset ovat luvussa 15.

## 1 Tarkoitus, käyttäjä ja rajaus

Sovellus on lääketieteen opiskelijan työkalu potilaskertomuksen (anamneesi ja status) kirjaamiseen rakenteisesti ja viemiseen PDF:ksi. Se toimii laitteella ilman verkkoyhteyttä eikä lähetä kertomuksia minnekään.

**Käyttäjä**

Sovelluksen tekijä itse, kliinisen vaiheen lääketieteen opiskelija, joka kirjoittaa kandikertomuksia osastojaksoilla. Sama henkilö laatii ja ylläpitää pohjat JSON-tiedostoina.

**Käyttötilanteet**

- Haastattelu potilaan vierellä puhelimella: nopeat valinnat, vähän kirjoittamista.
- Kertomuksen viimeistely läppärillä: pitkä vapaa teksti ja näppäimistön pikavalinnat.
- Valmiin kertomuksen palautus ohjaajalle PDF:nä.

**Rajaukset (eivät kuulu versioon 1)**

- Ei pilvisynkronointia, käyttäjätilejä eikä muita käyttäjiä.
- Ei integraatiota sairaalan potilastietojärjestelmiin.
- Ei potilaan tunnistetietoja: nimeä, henkilötunnusta, syntymäaikaa, osoitetta tai kotipaikkakuntaa.
- Ei graafista pohjaeditoria. Pohjat kirjoitetaan JSON-tiedostoina, ja niitä varten on skeema ja esikatselu (luku 4).
- Ei sovelluksen omaa salasanaa eikä salausta. Suojana on laitteen näytön lukitus.
- Ei omia pikalauseita laitteella. Pikalauseet määritellään pohjissa.
- Ei kliinistä päätöksentukea. Laskurien tulokset ja tulkinnat ovat opetuskäyttöön.

## 2 Käsitteet ja tietomalli

Pohjat, komponentit, laskurit, vaihtoehtolähteet ja teema ovat palvelimella olevia JSON-tiedostoja. Sovellus kokoaa niistä laitteella kootun pohjan, ja kertomus tallentaa vastaukset ja kopion kootusta pohjasta.

| Käsite | Mitä se sisältää | Sijainti |
| --- | --- | --- |
| Komponentti | Uudelleenkäytettävä osio tai joukko lohkoja, esim. App. nervosum tai opettajan palaute | `components/` |
| Tekstilohko | Lomakkeen perusyksikkö: otsikko ja leipäteksti sekä niihin liittyvä kysely, pikalauseet tai löydöspainikkeet | Komponentin tai pohjan sisällä |
| Kysely | Lohkon kysymykset eli kentät, joiden vastauksista lohkon teksti muodostuu | Lohkon sisällä |
| Pohja | Komponenttien käyttökerrat ja niihin tehtävät muutokset, omat lohkot, konteksti, säännöt ja sisällysluettelon ryhmät | `templates/` |
| Käyttökerta | Komponentin yksi käyttö pohjassa omalla nimellään (`as`), esim. `nervosum` | Pohjan sisällä |
| Konteksti | Pohjan jaetut arvot, kuten `potilas.sukupuoli` ja `potilas.ika`, ja kentät, joista ne tulevat | Pohjan sisällä |
| Laskuri | Syötteet, laskentatapa ja päätösrajat | `calculators/` |
| Vaihtoehtolähde | Pitkä vaihtoehtolista, esim. ICD-10-koodit | `sources/` |
| Teema | PDF:n fontit, koot, välit ja viivat | `theme.json` |
| Koottu pohja | Pohja, jossa viittaukset on korvattu komponenttien sisällöllä ja muutokset tehty | Muodostetaan laitteella |
| Kertomus | Kopio kootusta pohjasta, vastaukset, lohkojen tilat, käsin tehdyt piilotukset, tuotetut tekstit ja tieto käsin muokkauksesta, tila ja aikaleimat | IndexedDB |
| Vientitiedosto | Kertomus JSON-muodossa koottu pohja mukaan lukien | Käyttäjän tiedostot |

- **MAL-01** Kertomus tallentaa vastaukset erikseen tuotetusta tekstistä, jotta tekstin voi muodostaa uudelleen. Lisäksi se tallentaa jokaisen lohkon tilan (KEN-11) ja käsin tehdyt piilotukset (KEN-14).
- **MAL-02** Kertomus tallentaa pohjan tunnisteen ja version sekä kopion kootusta pohjasta. Kertomus aukeaa samanlaisena, vaikka pohja tai sen komponentit muuttuisivat tai poistuisivat palvelimelta.
- **MAL-03** Vastaukset tallennetaan osoitteella `käyttökerta.lohko.kenttä`, esim. `nykytila.nervosum.refleksit.taulukko`. Toistuvan ryhmän kohteilla on järjestysnumero (alkaen nollasta: `[0]` on ensimmäinen), esim. `anamneesi.nykysairaus.oireet.oire[2].kesto`. Ehdot, viittaukset ja lausepohjat voivat viitata yksittäiseen kohteeseen. Tyhjä hakasulkupari (`oire[].nimi`) tarkoittaa kaikkien kohteiden arvoja taulukkona, jolloin ehto `includes` kysyy, onko arvo jollakin kohteella (esim. oire on jo kuvattu pääoireena).
- **MAL-04** Kertomuksen tila on joko *keskeneräinen* tai *valmis*. Käyttäjä merkitsee kertomuksen valmiiksi itse.

## 3 Kotinäkymä ja kertomusten hallinta

Kotinäkymä listaa laitteelle tallennetut kertomukset. Siitä voi aloittaa uuden kertomuksen sekä avata, kopioida, poistaa ja tuoda kertomuksia.

- **KOT-01** Lista näyttää kustakin kertomuksesta nimen, kertomustyypin, tilan ja viimeisen muokkausajan. Oletusjärjestys on uusin muokkaus ensin.
- **KOT-02** Listan voi suodattaa tilan ja kertomustyypin mukaan.
- **KOT-03** Uusi kertomus nimetään automaattisesti muodossa `VVVV-KK-PP_HHMM_Tyyppi` laitteen paikallisessa ajassa, esim. `2026-11-05_1230_Yleiskertomus`. Jos nimi on jo käytössä, perään lisätään juokseva numero (`_2`).
- **KOT-04** Käyttäjä voi lisätä nimeen lyhyen tunnisteen, kuten "osasto 4, potilas B". Kentän yhteydessä muistutetaan, ettei siihen kirjoiteta tunnistetietoja.
- **KOT-06** Poisto vaatii vahvistuksen, ja kertomus poistetaan heti ja pysyvästi. Roskakoria ei ole.
- **KOT-07** Uutta kertomusta aloitettaessa käyttäjä valitsee kertomustyypin listasta, jossa näkyvät pohjan nimi ja lyhyt kuvaus.
- **KOT-09** Asetuksiin tallennetaan käyttäjän nimi, joka tulostuu PDF:n ylätunnisteeseen (PDF-08).
- **KOT-10** Jokaisella kertomuksella on pohjasta riippumattomat tiedot: tunniste (KOT-04), ryhmä tai kurssi, sairaala tai organisaatio ja yksikkö tai osasto. Ne kysytään Uusi kertomus -dialogissa (valinnaisina, ei esitäytettyinä) ja niitä voi muuttaa Kertomuksen tiedot -dialogissa. Arvot tallentuvat kertomukselle (`group`, `organisation`, `unit`), eivät vastauksiksi, ja ne tulostuvat PDF:n ylätunnisteeseen (PDF-08). Pohjissa ei ole ylätunnisteen osiota.

## 4 Pohjat ja komponentit

Pohja kootaan yhteisistä komponenteista. Esimerkiksi App. circulatorius määritellään kerran, ja kaikki pohjat käyttävät sitä. Pohjaan kirjoitetaan vain se, mikä poikkeaa yhteisestä mallista, ja pohjan voi rakentaa myös kokonaan omista lohkoista.

**Tiedostot**

- **POH-01** Pohjat, komponentit, laskurit, vaihtoehtolähteet ja teema ovat JSON-tiedostoja samalla palvelimella kuin sovellus (GitHub Pages). Luettelotiedosto `index.json` kertoo tiedostojen tunnisteet, versiot ja polut.
- **POH-02** Uusi pohja tai komponentti otetaan käyttöön lisäämällä tiedosto ja luettelorivi. Sovelluskoodia ei tarvitse muuttaa.
- **POH-03** Kaikki luettelon tiedostot tallennetaan laitteelle, joten ne ovat käytettävissä myös ilman verkkoa. Luettelo tarkistetaan sovelluksen käynnistyessä, kun verkko on käytettävissä, ja muuttuneet tiedostot haetaan taustalla.
- **POH-04** Jokaisella tiedostolla on `id`, `version` (semanttinen versio) ja `schemaVersion`. Pohjalla on lisäksi `title`, `description` ja `locale` (oletus `fi`).
- **POH-05** Palvelimella on aluksi Yleiskertomus (esimerkkilomakkeen sisältö) sekä Sisätaudit, Kirurgia ja Psykiatria, jotka kootaan pääosin samoista komponenteista.

**Kokoaminen**

- **POH-06** Pohja viittaa komponenttiin muodossa `{ "use": "status.app-nervosum@1", "as": "nervosum" }`. Käyttökerran nimi (`as`) on pakollinen ja yksikäsitteinen samalla tasolla, joten samaa komponenttia voi käyttää useasti.
- **POH-07** Komponentti voi koostua toisista komponenteista. Esimerkiksi Nykytila kokoaa Status universaliksen ja elinjärjestelmät, ja lohkon osoite on silloin `nykytila.nervosum.refleksit`. Syklinen viittaus on virhe.
- **POH-08** Pohja voi muuttaa käyttämäänsä komponenttia seuraavilla avaimilla:
  - `params` – komponentin asetukset, esim. ylätunnisteen yksikön nimi
  - `omit` – poistettavat lohkot tai kyselyn kentät
  - `add` – lisättävät lohkot, kentät tai komponentit ja niiden paikka (`after` tai `before`)
  - `fields` – lohkojen ja kenttien ominaisuuksien muutokset osoitteen perusteella, esim. otsikko, ohjeteksti tai normaaliteksti
- **POH-09** Listoja (vaihtoehdot, pikalauseet, taulukon rivit) muutetaan avaimilla `replace` (korvaa koko listan), `append` (lisää loppuun) ja `remove` (poistaa tunnisteen perusteella).
- **POH-10** Sovellus kokoaa pohjan latauksen yhteydessä. Kokoaminen epäonnistuu, jos viittaus ei ratkea, muutos kohdistuu olemattomaan lohkoon tai kenttään, poistettuun lohkoon tai kenttään viitataan muualta (ehto, laskuri tai lausepohja) tai komponentin tarvitsema konteksti puuttuu. Virheilmoitus kertoo tiedoston ja polun.
- **POH-11** Pohja voi määrittää täytön aloitusosion (`startSection`). Esimerkkilomakkeen ohjeen mukaan haastattelu aloitetaan nykysairaudesta, vaikka PDF:ssä tulosyy ja esitiedot tulevat ensin.
- **POH-19** Pohja jakaa osiot sisällysluettelon ryhmiin (`groups`), esim. Anamneesi, Nykytila sekä Suunnitelma ja liitteet. Käyttökerralle voi antaa oman otsikon (`title`), joka näkyy sisällysluettelossa ja editorissa. PDF:n pääotsikkona käytetään komponentin omaa otsikkoa.
- **POH-21** Pohja voi viitata erilliseen haastattelumääritykseen (`interview`, tiedosto `interview.schema.json`), joka järjestää pohjan lohkoja vaiheittain haastattelunäkymää varten (NOP-16). Määrityksessä lohkoihin viitataan kootun pohjan poluilla, eikä siinä ole omaa sisältöä. Lohko voi olla vain yhdessä vaiheessa; listaamattomat lohkot jäävät pois haastattelusta ja täytetään tekstinäkymässä. Kokoaja tarkistaa viittaukset (tarkistukset 1, 3, 4 ja 5), ja kertomus tallentaa määrityksestä kopion (MAL-02).
- **POH-20** Komponentti voi merkitä itsensä statusosioksi (`layout: "status"`). Statusosiossa ovat käytössä tiivis tila ja joukkomerkinnät (NOP-07, NOP-08), joten ne toimivat kaikissa pohjissa osion polusta riippumatta.

**Konteksti**

- **POH-12** Pohja määrittelee kontekstinsa: arvon nimen ja kentän, josta arvo tulee, esim. `"potilas.sukupuoli": "anamneesi.esitiedot.perustiedot.sukupuoli"`. Jokainen pohja voi määritellä omia kontekstiarvojaan.
- **POH-13** Komponentti ilmoittaa tarvitsemansa kontekstin (`requires`) ja voi käyttää sitä ehdoissa, lausepohjissa ja laskureissa. Esimerkiksi App. urogenitalis näyttää prostatan lohkon vain, kun `potilas.sukupuoli` on mies.

**Versiot**

- **POH-14** Viittaus `@1` käyttää uusinta 1.x-versiota. Lohkon tai kentän poisto tai tunnisteen muutos vaatii aina uuden pääversion, kun taas uudet lohkot, uudet kentät ja tekstimuutokset ovat sivuversioita.
- **POH-15** Komponentin päivitys näkyy sitä käyttävissä pohjissa seuraavassa latauksessa. Aloitetut kertomukset käyttävät tallennettua koottua pohjaa (MAL-02).

**Pohjien laatiminen**

- **POH-16** Sovellukselle julkaistaan JSON Schema, johon tiedostot viittaavat (`$schema`). Editori, esim. VS Code, täydentää ja tarkistaa kentät kirjoitettaessa.
- **POH-17** Esikatselu avaa paikallisen pohja- tai komponenttitiedoston lomakkeena ja PDF:nä ennen julkaisua. Asetuksista valitaan yksi tai useampi tiedosto (pohja tai komponentti sekä tarvittaessa sen laskurit ja lähteet). Ne tarkistetaan skeemoilla, korvaavat laitteella olevat samantunnuksiset tiedostot vain esikatselussa ja kootaan; virheet kertovat tiedoston ja polun. Onnistunut esikatselu luo kertomuslistaan kertomuksen (tunniste "pohjan esikatselu"), jota voi täyttää ja josta voi luoda PDF:n, ja jonka voi poistaa.
- **POH-18** Kehitysnäkymä näyttää kootun pohjan rakenteen ja kunkin lohkon alkuperän: komponentin, käyttökerran ja pohjan muutoksen.

**Yleiskertomuksen komponentit**

HUS:n Sydän- ja keuhkokeskuksen kandikertomuslomake on Yleiskertomuksen sisällön malli, ei ulkoasun malli. Sen aiheet ja järjestys säilyvät, mutta potilaan tunnistetiedot, toistuvat ohjetekstit ja tyhjät kirjoitusalueet jäävät pois.

| Komponentti | Sisältö | PDF-esitys |
| --- | --- | --- |
| `anamneesi` | Kokoaa alla olevat viisi osiota | Pääotsikko ANAMNEESI |
| `anamneesi.tulosyy` | Tilanne (oire, suunniteltu tutkimus tai toimenpide, kontrolli, jatkohoito), tulosyyt (43 yleistä, tekstiin ja sääntöihin; samat tunnisteet kuin nykysairauden pääoireissa ja oirekyselyssä), alkoi (määrä ja yksikkö: minuutti, tunti, päivä, viikko, kuukausi, vuosi; yksikkö taipuu määrän mukaan) ja lähettävä taho. Oireen yksityiskohdat kirjataan pääoireisiin, joten tulosyyllä ei ole vapaata lisätietoa | Yhtenäinen teksti ilman lohkon otsikkoa |
| `anamneesi.esitiedot` | Sukupuoli ja ikä (konteksti), tietolähde ja luotettavuus, herediteetti (kysely: sukulaisen sairaus ja kyllä/ei-lista), päivittäiset toiminnot (kysely), sosiaalinen tilanne (asuminen, lapset, tukiverkosto, työ, harrastukset), aiemmat sairaudet ja leikkaukset, lääkitys (taulukko, aloitusajankohta), yliherkkyydet, elintavat (tupakointi, muut nikotiinituotteet, alkoholi, kertajuominen, muut päihteet), sukupuolielämä, kuukautiset, raskaudet, synnytykset, keskenmenot ja raskauden mahdollisuus (sukupuolen mukaan), ulkomaanmatkat | Yhtenäinen teksti, lohkon otsikko lihavoituna tekstin edessä (sukupuoli ja ikä sekä tietolähde ilman otsikkoa); lääkitys taulukkona |
| `anamneesi.nykysairaus` | Pääoireet (toistuva oireryhmä: oire valitaan luettelosta tai kirjoitetaan; perusosa kaikille oireille: alkamistapa ja tilanne, kesto ja kehitys, itsehoito ja vaste, aiempi vastaava; lisäkysymykset mukautuvat oireen tyyppiin (`tags`): kipu (sijainti, laatu, voimakkuus 1–10, tekijät), hengenahdistus (rasituksen määrä, pahenee makuulla, vinkuna), yskä (laatu, ysköksen väri, yöllinen), kuume (mitattu lämpö, kuumeen kulku), ruoansulatus (kertoja, laatu, yhteys ruokaan), huimaus ja pyörtyminen (luonne, asentoriippuvuus, ennakko-oireet); muille oireille kuvaus; alkamisajankohta tulee tulosyystä; liitännäisoireet kysytään oirekyselyssä), taudinkulku (kertomus: aiemmat käynnit, tutkimukset, miksi hoitoon nyt), yleisoireet (B-oireet, väsymys, ruokahalu, painon muutos tarkenteena), oirekysely elinjärjestelmittäin (sydän ja verisuonet, keuhkot ja hengitys, maha ja suolisto, virtsa- ja sukuelimet seksuaalitoimintoineen, tuki- ja liikuntaelimet, hermosto, iho, silmät ja korvat, psyyke; kyllä/ei-kysymykset tarkenteella) ja vaikutus toimintoihin (vaikutus arkeen sekä potilaan huolet ja odotukset). Oire kysytään vain kerran: tulosyyksi (konteksti `potilas.tulosyyt`) tai pääoireeksi (`oireet.oire[].nimi`) valittu oire ei näy oirekyselyssä. Pääoire tai kyllä-vastaus korostaa elinjärjestelmän statusosion | Yhtenäinen teksti (pääoireet ilman otsikkoa, oirekyselyn lohkoilla oma otsikkonsa) |
| `anamneesi.tutkimustulokset` | EKG, laboratoriotulokset (taulukko), kuvantaminen | Yhtenäinen teksti; laboratoriotulokset taulukkona |
| `anamneesi.sairaalassa` | Aloitetut hoidot ja hoitomuutokset, hoitovaste | Yhtenäinen teksti |
| `nykytila` | Tutkimusajankohta (osa Nykytilaa, ei oma osionsa) ja seitsemän statusosiota | Pääotsikko NYKYTILA uudelta sivulta; tutkimusajankohta ensimmäisenä, statusosiot omilla väliotsikoillaan |
| `status.universalis` | Yleistila, psyykkinen tila, rakenne, mittaukset (pituus, paino, BMI laskurilla, vyötärönympärys, lämpö), iho, karvoitus, kynnet, limakalvot, silmät, kilpirauhanen, imusolmukkeet, rintarauhaset, turvotukset, jalat. Suppeassa karvoitus, kynnet, silmät, kilpirauhanen ja rintarauhaset eivät ole mukana (laaja laajuus lisää ne) | Kaksi palstaa: vasemmalla yleistila, psyykkinen tila, rakenne, mittaukset, iho, karvoitus, kynnet ja limakalvot, oikealla silmät, kilpirauhanen, imusolmukkeet, rintarauhaset, turvotukset ja jalat |
| `status.app-nervosum` | Tajunta ja orientaatio, puhe, muisti, aivohermot, silmänpohjat, motoriikka ja lihasvoima, vapina ja pakkoliikkeet, koordinaatio, refleksit (taulukko), niskajäykkyys ja ärsytyskokeet, tuntoaisti, kävely. Suppeassa ei ole silmänpohjia, vapinaa, niskajäykkyyttä eikä aivohermojen kuulo- ja nielu-alalöydöksiä (laaja laajuus lisää ne) | Kaksi palstaa: vasemmalla tajunta, puhe, muisti, aivohermot, silmänpohjat, niskajäykkyys ja kävely, oikealla motoriikka, vapina, koordinaatio, refleksitaulukko ja tunto |
| `status.app-locomotorius` | Toiminnallinen tutkimus, selkäranka, luusto, lihakset, jänteet ja limapussit, nivelet | Yksi leveä sarake (otsikko vasemmalla) |
| `status.app-circulatorius` | Pulssi, verenpaine, sydämen auskultaatio kuvineen; laajassa laajuudessa lisäksi kaulavaltimon pulssiaalto, kaulalaskimot, sydämen palpaatio, valtimot (palpaatio ja suhina, taulukko), laskimot, perifeerinen verenkierto ja ääreisturvotus (KEN-19) | Kaksi palstaa: oikealla sydämen palpaatio ja auskultaatio (piirrettävä rintakehän kuva), muut vasemmalla |
| `status.app-respiratorius` | Hengitystiheys ja saturaatio, hengenahdistus, rintakehä, ääni, yskä ja ysköset, hengitysilman haju, perkussio, auskultaatio. Suppea: hengitystiheys ja saturaatio, hengenahdistus ja auskultaatio; laaja lisää rintakehän, äänen, yskän, hajun ja perkussion | Yksi leveä sarake |
| `status.app-digestorius` | Suu ja nielu (alalöydökset: huulet ja suun limakalvot, kieli, ikenet, hampaat ja proteesit, nielu, nielurisat), vatsan inspektio (vatsan muoto, arvet, striat, tyrät, laajentuneet laskimot, peristaltiikka, ihomuutokset ja piirrettävä vatsan kuva), suoliäänet (laatu, metallinsointisuus, sivuäänet), koputusääni ja askites (kylkien vaimentuma, siirtyvä vaimentuma, nesteaalto), palpaatio (vatsanpeitteet, painoarkuuden voimakkuus ja sijainti, resistenssi), akuutin vatsan merkit (défence, takaisinponnahdusarkuus, kipu yskiessä, McBurneyn piste, Rovsingin ja psoas-merkki), maksa (reunan etäisyys ja laatu, Murphyn merkki, sappirakko), perna ja per rectum (tonus, peräaukon seutu, resistenssi, uloste sormikkaassa). Kaikki vatsan lohkot ovat kyselyjä, joiden Normaali-painike täyttää normaalivastaukset ja tuottaa tutkitut asiat kuvaavan tekstin. Suppea: suu ja nielu, inspektio, suoliäänet ja palpaatio; laaja lisää koputusäänen ja askiteksen, akuutin vatsan merkit, maksan, pernan ja per rectumin | Yksi leveä sarake |
| `status.app-urogenitalis` | Munuaiset, virtsarakko, tyräportit; prostata, kivekset ja penis sukupuolen mukaan | Yksi leveä sarake |
| `suunnitelma` | Yhteenveto 3–7 virkkeellä, ongelma 1–5 sanalla, työdiagnoosit ICD-koodeineen (taulukko, haku ICD-10-lähteestä), suunnitelma (tutkimukset, hoito, seuranta), jatkohoitosuunnitelma | Otsikkosarake ja teksti; työdiagnoosit taulukkona (diagnoosi, ICD-10) |
| `laakelista` | Per os -lääkkeet (haku lääkelähteestä), esitäyttö esitietojen lääkityksestä | Taulukko: kauppanimi, vaikuttava aine, vahvuus, annostus, käyttöaihe, muutos |
| `opettajan-palaute` | Osio "Lisätiedot": kysymyksiä opettajalle | Otsikkosarake ja teksti |

Erikoisalan pohja käyttää samoja komponentteja ja muuttaa vain tarvittavan. Psykiatria-pohja voi esimerkiksi lisätä psyykkisen statuksen komponentin ja jättää somaattisesta statuksesta pois osan lohkoista.

## 5 Tekstilohkot, kyselyt ja ehdot

Lomakkeen perusyksikkö on tekstilohko: otsikko ja leipäteksti, jotka tulostuvat PDF:ään samana parina (otsikkosarake ja teksti). Lohkoon voi liittyä kysely, pikalauseet, löydöspainikkeet, laskuri tai taulukko. Jokainen kysymys kuuluu yhteen lohkoon, joten on aina selvää, mihin tekstiin vastaus päätyy.

**Tekstilohko**

- **KEN-01** Osio koostuu tekstilohkoista (`blocks`). Lohkolla on `id` ja `label`, joka on myös PDF:n otsikko. Valinnaisia ovat `hint` (ohjeteksti, joka näkyy lomakkeella mutta ei PDF:ssä), `query` (kyselyn kentät), `template` (luku 7), `snippets`, `finding` (löydöslohkon asetukset), `output`, `showIf` ja `hideable`.
- **KEN-02** Lohkon teksti muodostuu sen kyselyn vastauksista lausepohjalla. Jos lohkossa ei ole kyselyä, teksti kirjoitetaan itse ja pikalauseilla.
- **KEN-03** Lohko voi näyttää tekstin sijaan taulukon tai laskurin tuloksen (`output.style`).
- **KEN-04** Jokainen kysymys kuuluu täsmälleen yhteen lohkoon, eikä samaa kysymystä näytetä kahdessa paikassa. Muut lohkot käyttävät vastausta viittauksella (KEN-18).

**Kyselyn kentät**

| Tyyppi | Vastaus | Esimerkki | Tyypillinen `ui` |
| --- | --- | --- | --- |
| `text` | Vapaa teksti | Oireen kesto | Tekstikenttä |
| `choice` | Yksi tai useampi vaihtoehto (`multiple`) | Kivun luonne, tulosyy | Painikkeet, kun vaihtoehtoja on enintään 12, muuten pudotusvalikko, jossa on haku. `allowOther` antaa kirjoittaa oman vaihtoehdon ("Muu…" tai haussa "Lisää …"), joka tallentuu tekstinä ja tulee lauseeseen sellaisenaan |
| `number` | Numero tai numeropari, yksikkö, vaihteluväli ja desimaalit | Syke, verenpaine 120/80 | Numeronäppäimistö |
| `yes_no` | Kyllä, ei tai ei kysytty | Rintakipu | Kolme painiketta. Valinnainen tarkenne (`detail`) on saman kyselyn tekstikenttä, joka näkyy vain kyllä-vastauksella ja tulee luettelossa vastauksen perään sulkuihin: "Ripulia (5 kertaa päivässä)" |
| `datetime` | Päivämäärä ja kellonaika | Nykytilan tutkimusajankohta | Valitsin, oletuksena nykyhetki |
| `table` | Rivit ja sarakkeet; soveltumaton solu (`disabled`) tulostuu viivana — | Refleksit, valtimot, lääkelista | Ruudukko |
| `calculator` | Laskurin tulos (luku 8) | BMI, GCS | Syötteet ja tulos |
| `group` | Kysymysten ryhmä, voi toistua | Yksi oire | Kortti |
| `static` | Kiinteä teksti tai PDF-elementti | Tyhjä kirjoitustila, valintaruudut | – |
| `figure` | Viivat ja pisteet piirrettynä kuvaan (`figure`: `thorax` tai `abdomen`) | Sydänäänten alueet rintakehän kuvaan, vatsan arvet | Piirtoalue |

- **KEN-05** Taulukon rivit ovat kiinteät (`rows`) tai käyttäjän lisäämiä (`repeat: true`). Lisättäville riveille voi antaa valmiit ehdotukset, esim. yleisimmät laboratoriokokeet.
- **KEN-06** Taulukon sarakkeilla on omat vastaustyyppinsä, ja sarakkeita voi ryhmitellä kaksitasoisen otsikon alle, esim. Palpaatio (Oikea, Vasen) ja Suhina (Oikea, Vasen). Rivi voi korvata sarakkeen vaihtoehdot, kuten Babinskin rivi refleksitaulukossa.
- **KEN-07** Ryhmä voi toistua (`repeat`). Käyttäjä lisää kohteita painikkeella, esim. "Lisää oire", ja jokaisella kohteella on samat kysymykset.
- **KEN-08** Vaihtoehdolla on `value`, `label` ja lauseessa käytettävä `text`. Sille voi antaa myös taivutusmuotoja (`forms`, luku 7) ja tunnisteita (`tags`), joihin ehto `tag` (KEN-16) viittaa. Näin ryhmän kentät voivat mukautua valitun vaihtoehdon mukaan, esim. pääoireen lisäkysymykset oiretyypin mukaan. Ryhmän kentän `showIf` arvioidaan kohteen omilla vastauksilla sekä lomakkeella että tekstissä.
- **KEN-09** Kyllä/ei-kysymyksessä vaihtoehdot ovat *kyllä*, *ei* ja *ohitettu* ("Ei kysytty"). Vastaamaton kysymys on puuttuva, mikä on eri asia kuin ohitettu.
- **KEN-10** Pitkät vaihtoehtolistat haetaan vaihtoehtolähteestä (`optionsSource`). Lähde on sovelluksen palvelimella oleva JSON-tiedosto, jolla on oma versio ja tieto alkuperästä. Se tallennetaan laitteelle, ja vaihtoehto löytyy kirjoittamalla koodia tai nimeä. ICD-10-lähde muodostetaan näin:
  - Alkuperä on THL:n Tautiluokitus ICD-10 Kanta-koodistopalvelussa (OID 1.2.246.537.6.1).
  - Luokitus ladataan koodistopalvelun julkaisuna XML-muodossa, ja skripti (`tools/convert-icd10.mjs`) muuntaa sen tiedostoksi `public/pohjat/icd10-<versio>.json`, jossa on kunkin käytettävän koodin koodi, nimi ja englanninkielinen nimi hakusanana. Mukaan otetaan vain lehtisolmut: luvut, koodivälit, alakoodilliset kategoriat ja yhdistelmäkoodit (esim. `A01.0+G01`) jätetään pois, ja vanhentuneet koodit merkitään `deprecated`.
  - Lähteen tiedostoversio on 1.x.y, koska pohjat viittaavat siihen pääversiolla (`icd10@1`). Julkaisun versio on `origin.version`-kentässä.
  - Lähteen kohteella voi olla `data`-kenttä (merkkijonopareja). Toistuvan taulukon `lookup` hakee lähteestä, ja valittu kohde lisätään rivinä: `lookup.fill` kertoo, mihin sarakkeeseen kohteen `code`, `label` tai `data.<avain>` menee. Työdiagnoosit täyttävät sarakkeet diagnoosi ja koodi, lääkelista kauppanimen, vaikuttavan aineen ja vahvuuden. Rivin voi lisätä myös käsin, ja täytetyt solut ovat muokattavissa.
  - Lääkelista käyttää samalla tavalla lähdettä `laakkeet` (`tools/convert-laaketietokanta.mjs`), joka muodostetaan Kanta-palveluiden Lääketietokannan XML-julkaisusta. Pakkaukset yhdistetään valmisteiksi (kauppanimi, vahvuus, lääkemuoto), hakusanoina ovat vaikuttavat aineet ja ATC-koodi, eikä hintoja oteta mukaan.
  - Sovellus ei hae koodistopalvelusta suoraan, koska koodistopalvelun rajapinnat toimivat vain Suomesta eikä sovellus ota yhteyttä muihin palvelimiin (TS-01).
  - Kun THL julkaisee uuden version, muunnos ajetaan uudelleen ja tiedosto julkaistaan uutena versiona.

**Lohkon tilat**

| Tila | Miten syntyy | Lomakkeella | PDF | Valmiiksi merkitseminen |
| --- | --- | --- | --- | --- |
| Puuttuva | Oletus: lohkoa ei ole vielä käsitelty | Haalea lohko | Ei tulostu | Sovellus luettelee puuttuvat |
| Täytetty | Kysely tai teksti on täytetty. Löydöslohkossa tila on *normaali* tai *poikkeava* | Muodostunut teksti | Tulostuu | Käsitelty |
| Ohitettu | Käyttäjän tietoinen valinta. Nimi on komponentin mukaan esim. *Ei tutkittu* (status) tai *Ei kysytty* (anamneesi) | Merkintä ja mahdollinen syy | Tulostuu, esim. "Per rectum ei tutkittu." | Käsitelty |
| Piilotettu | Ehto, sääntö tai konteksti, tai käyttäjä piilottaa lohkon käsin | Ei näy; käsin piilotetut osion piilotettujen listassa | Ei tulostu | Ei lasketa mukaan |

- **KEN-11** Jokaisella lohkolla on tila, ja uuden lohkon tila on *puuttuva*. *Ohitettu* syntyy vain käyttäjän valinnasta, ja siihen voi lisätä syyn, esim. "potilas kieltäytyi". Komponentti määrittää ohitetun tilan nimen (`skipLabel`, esim. "Ei tutkittu" tai "Ei kysytty"), ja lohko voi muuttaa sitä. Lohkon tulosteteksti määritellään lohkossa (`skipText`).
- **KEN-12** Ohituksen voi tehdä kolmella tasolla: osio, lohko ja yksittäinen kysymys. Ylemmän tason ohitus piilottaa alemmat: ohitetun lohkon kysely ei näy, eikä sen kysymyksiä lasketa puuttuviksi. PDF:ään tulostuu vain ylimmän ohitetun tason merkintä, esim. "Gynekologisia tietoja ei kysytty." Vastaukset säilyvät, kun ohitus perutaan.
- **KEN-13** Löydöslohkolla (`finding`) on normaaliteksti (`normalText`). Löydös on *normaali*, kun käyttäjä valitsee Normaali-painikkeen tai lohkon teksti on sama kuin normaaliteksti, ja *poikkeava*, kun lohkoon kirjoitetaan muu teksti tai alalöydös merkitään kyselyssä poikkeavaksi. Erillistä Poikkeava-painiketta ei ole. Lohkossa voi olla alalöydöksiä (`subfindings`), esim. ihon väri, kosteus, ihottumat ja arvet, joilla kullakin on oma normaalitekstinsä. Kysely avautuu alalöydökset valmiiksi normaaleina, ja käyttäjä muuttaa vain poikkeavat. Teksti muodostuu alalöydösten normaali- tai poikkeavista teksteistä niiden järjestyksessä. Lohkolle voi lisäksi määritellä kyselyn normaalivastaukset (`normalAnswers`), esim. refleksit, mutta mitattavia arvoja, kuten verenpainetta, normaalimerkintä ei täytä.
- **KEN-14** Piilotettu lohko ei kuulu tähän kertomukseen: se ei näy, ei tulostu eikä ole puuttuva. Sen vastaukset säilyvät siksi aikaa, että lohko palautetaan. Käyttäjä voi piilottaa lohkon tai koko osion valikosta ("Piilota tästä kertomuksesta") ja palauttaa sen osion piilotettujen listasta. Käsin tehty valinta ohittaa ehdon ja säännön, ja lohkossa näkyy merkintä poikkeamasta. Pohja voi estää lohkon piilottamisen (`hideable: false`), esim. Tulosyyn ja Yhteenvedon kohdalla.

**Ehdot ja säännöt**

- **KEN-15** Lohkolla, kyselyn kentällä, ryhmällä ja osiolla voi olla näkyvyysehto (`showIf`). Ehto voi viitata mihin tahansa pohjan kenttään sen osoitteella, lohkon tilaan tai kontekstiin.
- **KEN-16** Ehdot ovat deklaratiivisia rakenteita (`equals`, `includes`, `tag`, `gt`, `lt`, `empty`, `state`, `columnsEqual`), joita yhdistetään avaimilla `all`, `any` ja `not`. Merkkijonokoodia ei suoriteta.
- **KEN-17** Pohjan säännöt (`rules`) muuttavat lomaketta vastausten perusteella. Jos kaksi voimassa olevaa sääntöä asettaa saman asian eri tavoin (osion variantti tai kohteen näyttäminen ja piilottaminen), myöhempi sääntö voittaa, ja käyttäjän oma valinta voittaa aina säännön. `add` lisää komponentin tai lohkon, `show` ja `hide` näyttävät tai piilottavat, ja `highlight` merkitsee osion suositelluksi. Esimerkiksi tulosyy "rintakipu" lisää laajennetun sydänstatuksen ja korostaa verenkierto- ja hengityselimistön osioita. Statusta laajennetaan ja korostetaan mieluummin kuin piilotetaan, koska kandikertomukseen kuuluu kattava status.

**Viittaukset**

- **KEN-19** Osiolla voi olla variantteja eli eri laajuisia näkymiä (`variants`, esim. suppea ja laaja). Lohko, kyselyn kenttä tai alalöydös näkyy vain niissä varianteissa, jotka siihen on merkitty (`variants`), ja ehto `variant` valitsee lausepohjan tai näkyvyyden variantin mukaan. Muiden varianttien lohkot eivät ole puuttuvia, eivät tulostu eivätkä näy piilotettujen listassa, ja niiden vastaukset säilyvät. Oletusvariantin määrää komponentti tai pohjan käyttökerta, ja sääntö voi vaihtaa variantin (`variant`-toiminto, esim. rintakipu → laaja sydänstatus). Käyttäjän oma valinta voittaa säännön.
- **KEN-20** Kyselyssä voi olla piirrettävä kuva (`figure`-kenttä): rintakehä (`thorax`) tai vatsa (`abdomen`). Käyttäjä piirtää kuvaan sormella, kynällä tai hiirellä; yksi napautus tekee pisteen. Kumoa-painike poistaa viimeisen viivan ja Tyhjennä-painike kaikki viivat, ja jokainen piirto on oma kumoamisaskel (GEN-10). Viivat tallentuvat vastauksena kuvan koordinaatistossa, joten ne ovat osa kertomusta, vientiä ja tuontia. Piirros täyttää lohkon, ja lohko tulostuu PDF:ään (PDF-15). Kuvat ovat sovelluksen mukana (vektoriviivoina), eikä niitä ladata mistään.
- **KEN-18** Kenttä voi saada arvonsa toisesta kentästä kahdella tavalla. `live` seuraa lähdettä koko ajan (laskurin syötteet, konteksti, lausepohjat). `copy` kopioi arvon kerran, minkä jälkeen kenttä on itsenäinen, esim. lääkelista esitietojen lääkityksestä.

## 6 Käyttöliittymä ja nopea täyttö

Näkymä näyttää osion lohkot otsikkoineen ja teksteineen samassa järjestyksessä kuin PDF:ssä, joten täyttäjä näkee koko ajan lopputuloksen. Tekstiä muokataan suoraan, ja kysely avataan lohkon omasta painikkeesta. Suurin ajansäästö tulee statuksesta: se merkitään ensin normaaliksi, ja sen jälkeen muutetaan vain poikkeavat löydökset.

**Lohkon käyttö**

- **NOP-01** Lohkon tekstin napauttaminen avaa aina tekstieditorin, myös tyhjässä, ohitetussa ja kyselyn tuottamassa lohkossa. Kysely avataan vain lohkon *Kysely*- tai *Taulukko*-painikkeesta, joka näkyy aina, kun lohkolla on kysely, alalöydöksiä tai taulukko.
- **NOP-02** Kysely avautuu puhelimella alhaalta nousevana paneelina ja läppärillä sivupaneelina. Paneelin yläreunassa näkyy lohkon teksti, joka päivittyy vastattaessa. Aiemmat vastaukset ovat tallessa, kun kysely avataan uudelleen.
- **NOP-03** Sovellus tunnistaa, onko muokkaus lisäys vai muodostetun tekstin muutos, eikä käyttäjän tarvitse valita tilaa itse (GEN-06).
- **NOP-04** Löydöslohkossa on *Normaali*-painike, ja uusi napautus poistaa valinnan. Poikkeava löydös syntyy kirjoittamalla tekstiä tai alalöydöksistä (KEN-13). Ohitus komponentin nimellä, esim. *Ei tutkittu* tai *Ei kysytty*, on lohkon valikossa ja tarjoaa syyn lisäämisen.
- **NOP-05** Lohkon ja osion valikossa ovat ohitus ja "Piilota tästä kertomuksesta" (KEN-12, KEN-14).
- **NOP-06** Tekstikentät tukevat puhelimen ja tietokoneen omaa saneluvalintaa näppäimistöstä. Selaimen puheentunnistusta (Web Speech API) ei käytetä, koska se lähettää äänen ulkoiselle palvelimelle (TS-01). Huom.: puhelimen oma sanelu voi laitteesta ja kielestä riippuen käsitellä puhetta Applen tai Googlen palvelimilla.

**Status ja joukkomerkinnät**

- **NOP-07** Statusosioissa (POH-20) on tiivis tila, jossa lohko on yksi rivi: otsikko, tilamerkki, *Normaali*-painike, kyselypainike ja valikko. Tekstistä näkyy enintään kaksi riviä, kun lohkoa ei muokata.
- **NOP-08** Statusosion otsikossa ovat toiminnot "Merkitse muut normaaleiksi" ja "Merkitse muut ohitetuiksi", joka näkyy komponentin nimellä, esim. "Merkitse muut ei tutkituiksi". Ne koskevat vain puuttuvia lohkoja, joten tietoisia valintoja, poikkeavia löydöksiä, käsin muokattuja tekstejä ja piilotettuja lohkoja ne eivät muuta. Yksi kumoaminen peruu koko joukkomerkinnän.

**Yleiskuva ja eteneminen**

- **NOP-10** Osioiden välillä liikutaan vapaasti sisällysluettelon kautta, eikä etenemisjärjestystä ole pakotettu. Sisällysluettelo näyttää kunkin osion puuttuvien ja piilotettujen lohkojen määrän sekä säännön korostamat osiot.
- **NOP-11** Kun kertomus merkitään valmiiksi, sovellus luettelee puuttuvat lohkot. Luettelo ei estä valmiiksi merkitsemistä.
- **NOP-12** Kun sääntö lisää tai piilottaa lohkon kesken täytön, näytön alareunassa näkyy noin 3 sekunnin ilmoitus ilman ääntä, esim. "Lisätty: laajennettu sydänstatus", ja uusi lohko korostuu hetken. Ilmoitus sulkeutuu itsestään eikä vaadi kuittausta.

**Näppäimistö ja haku**

- **NOP-13** Tab siirtää valinnan seuraavaan lohkoon tai kenttään, Enter aloittaa tekstin muokkauksen, pikanäppäin avaa lohkon kyselyn ja Esc sulkee kyselyn tai lopettaa muokkauksen. Kyselyssä numeronäppäimet valitsevat vaihtoehdon. Pikanäppäimillä vaihdetaan osiota, merkitään osio normaaliksi ja lisätään pikalause. Pitkissä vaihtoehtolistoissa on haku.
- **NOP-14** ICD-10-diagnoosin voi hakea koodilla tai nimellä ilman verkkoyhteyttä (KEN-10).
- **NOP-20** Käsitellyn lohkon tilamerkin (valintamerkin) napautus merkitsee lohkon tarkistettavaksi: merkki muuttuu käsittelemättömän lohkon huutomerkiksi (erillistä tekstimerkintää tai laatikkoa ei näytetä). Tarkistettava lohko lasketaan puuttuvaksi (sisällys, edistyminen ja valmiiksi merkitsemisen luettelo) eikä tulostu PDF:ään, mutta sen sisältö (esim. normaaliteksti) ja vastaukset säilyvät rivillä näkyvissä. Huutomerkin napautus merkitsee lohkon taas tarkistetuksi, ja merkinnän voi toistaa. Joukkomerkinnät eivät koske tarkistettavaksi merkittyä lohkoa. Merkintä poistuu, kun lohko tyhjennetään käsittelemättömäksi.
- **NOP-19** Osion laajuuden valitsee pudotusvalikosta, joka näkyy osion otsikon vieressä, kun osiolla on vähintään kaksi varianttia. Kun sääntö vaihtaa variantin, näytön alareunassa näkyy lyhyt ilmoitus (NOP-12) ja osion otsikossa merkintä säännön vaikutuksesta.
- **NOP-15** Samaa arvoa ei kysytä kahdesti. Esimerkiksi ikä, sukupuoli, pituus ja paino kysytään kerran ja välitetään tekstiin ja laskureihin viittauksilla (KEN-04, KEN-18).

**Myöhemmät laajennukset**

Nämä toteutetaan, jos niille osoittautuu tarvetta. Malli ei estä niitä, koska ne esittävät saman datan eri tavalla.

- **NOP-16** Haastattelunäkymä: toinen näkymä samaan kertomukseen, tarkoitettu täytettäväksi potilaan vierellä. Se näyttää samat lohkot ja kyselykentät kuin tekstinäkymä (vastaukset tallentuvat samoihin paikkoihin), mutta pohjan haastattelumäärityksen (POH-21) järjestyksessä yhtenä vieritettävänä listana, jota vaiheiden otsikot jakavat (esim. "Istuen", "Makuulla"). Jokainen lohko on kortti, jossa ovat otsikko, tilamerkki, Normaali- ja Ohita-toiminnot, teksti ja kysely suoraan auki. Haastattelunäkymän yläreunan hammasrataspainike avaa popupin, jossa jokaisen osion laajuus (KEN-19) valitaan kerran; vaiheissa ei ole omia laajuusvalintoja. Vaihtonavigaatiosta pääsee vaiheeseen. Pikahaku (NOP-17) hakee haastattelun lohkoista. Säännöt, variantit ja piilotukset vaikuttavat samoin kuin tekstinäkymässä. Näkymän vaihtaa editorin kytkimellä (Teksti / Haastattelu), joka näkyy vain, jos pohjalla on haastattelumääritys; valinta muistetaan laitteella.
- **NOP-17** Pikahaku, jolla pääsee mihin tahansa kysymykseen kirjoittamalla, esim. "tupakointi". Hakukenttä on sisällyksen yläosassa (mobiilissa osionvalitsimen vieressä oleva hakupainike avaa sisällyksen hakukenttä kohdistettuna), ja Ctrl+K kohdistaa sen. Haku käy läpi näkyvien lohkojen otsikot sekä niiden kenttien, vaihtoehtojen, sarakkeiden ja alalöydösten nimet; kaikkien hakusanojen on löydyttävä. Tulokset korvaavat osioluettelon hakua kirjoitettaessa, ja valinta avaa osion, vierittää lohkon näkyviin ja avaa lohkon kyselyn, jos sellainen on. Piilotettuja lohkoja ja osioita ei haeta.
- **NOP-18** Oma sanelupainike paikallisella puhemallilla (esim. Whisper selaimessa), jolloin ääni ei poistu laitteesta.

## 7 Tekstin muodostaminen ja käsin muokkaus

Teksti muodostetaan vastauksista lausepohjilla. Käyttäjän omat lisäykset tekstin alkuun tai loppuun säilyvät, kun teksti päivittyy. Jos käyttäjä on muuttanut muodostettua osaa, sovellus ei koskaan ylikirjoita tekstiä kysymättä.

**Lausepohjat**

Ilman lausepohjaa lohkon teksti koostuu valittujen vaihtoehtojen teksteistä peräkkäin. Lausepohja (`template`) yhdistää kyselyn vastaukset virkkeiksi.

| Merkintä | Tuottaa | Esimerkki → tulos |
| --- | --- | --- |
| `{kenttä}` | Vastauksen tekstin; numeroissa desimaalipilkku | `{ika}-vuotias {sukupuoli}.` → "62-vuotias mies." |
| `{kenttä\|yksikkö}` | Arvon ja yksikön | `{lampo\|yksikkö}` → "37,2 °C" |
| `{kenttä\|ja}`, `{kenttä\|eikä}` | Luettelon oikeilla sidesanoilla | `{sairaudet\|ja}` → "verenpainetauti, diabetes ja astma" |
| `{kenttä\|part}` | Vaihtoehdon nimetyn taivutusmuodon | `Ei {oire\|part}.` → "Ei rintakipua." |
| `{kenttä\|luku:yksikkö:monikko}` | Luvun mukaisen muodon | `{askivuodet\|luku:askivuosi:askivuotta}` → "1 askivuosi" tai "20 askivuotta" |
| `[ … ]` | Osan, joka jää pois, jos jokin sen paikkamerkeistä on tyhjä | `Tupakoi[, {askivuodet} askivuotta].` |
| `{kyllä}`, `{ei}`, `{ohitetut}` | Kyselyn kyllä/ei-kysymykset vastauksen mukaan | `[{kyllä\|part\|ja}.] [Ei {ei\|part\|eikä}.]` → "Hengenahdistusta. Ei rintakipua eikä turvotuksia." |
| `{normaalit}`, `{poikkeavat}` | Löydöslohkon alalöydökset tilan mukaan | `{poikkeavat}` → "Vanha leikkausarpi oikeassa alavatsassa." |
| `{konteksti.arvo}`, `{käyttökerta.lohko.kenttä}` | Arvon muualta pohjasta | `{potilas.ika}` |

- **GEN-01** Lausepohja voi olla lohkossa, kyselyn ryhmässä ja toistuvan ryhmän kohteessa (`itemTemplate`, jolloin kohteiden virkkeet tulevat peräkkäin). Löydöslohkon oletusteksti muodostuu alalöydösten teksteistä ilman lausepohjaa (KEN-13).
- **GEN-02** Vaihtoehtoiset lausepohjat (`variants`) valitaan ehdon mukaan, ja ensimmäinen täyttyvä valitaan. Ehdot kirjoitetaan kuten luvussa 5. Esimerkiksi syke yli 100 tuottaa "Syke 118/min, takykardinen.", ja refleksitaulukko, jossa oikea ja vasen ovat samat, tuottaa "Refleksit symmetriset."
- **GEN-03** Taivutusta ei arvata. Pohjan tekijä antaa vaihtoehdoille tarvittavat muodot (`forms`), ja lausepohja valitsee niistä.
- **GEN-04** Lopuksi teksti siistitään: tuplavälilyönnit ja peräkkäiset välimerkit poistetaan, ja virkkeet alkavat isolla kirjaimella.
- **GEN-05** Lausepohja ei ole ohjelmointikieli, eli siinä ei ole silmukoita eikä suoritettavaa koodia. Harvinaiset tapaukset hoidetaan muokkaamalla tekstiä käsin.

**Käsin muokkaus**

| Tekstin tila | Milloin | Mitä sovellus tekee |
| --- | --- | --- |
| Synkronoitu | Teksti on muodostettu vastauksista. Käyttäjä on voinut kirjoittaa sen eteen tai perään. | Päivittää muodostetun osan heti, kun vastaukset muuttuvat, ja säilyttää omat lisäykset |
| Muokattu | Käyttäjä on muuttanut muodostetun osan sisältä | Säilyttää tekstin sellaisenaan. Lohkossa näkyy merkintä ja toiminto "Palauta muodostettu teksti" |
| Vanhentunut | Muokatun lohkon vastauksia muutetaan | Näyttää ilmoituksen ja vaihtoehdot: *säilytä oma teksti*, *korvaa uudella* tai *näytä erot* |

- **GEN-06** Sovellus erottaa lohkon tekstistä kolme osaa: oman alun, muodostetun osan ja oman lopun. Jos muodostettu osa on tekstissä muuttumattomana, muokkaus on lisäys, ja lohko pysyy synkronoituna. Jos muodostettu osa on muuttunut, lohko siirtyy tilaan *muokattu*. Välilyönnit ja rivinvaihdot muodostetun osan reunoilla eivät vaikuta tunnistukseen.
- **GEN-07** Tekstin tila näkyy lohkon yhteydessä pienenä merkintänä. Muokkaustilassa muodostetun osan voi näyttää hienovaraisella taustavärillä.
- **GEN-08** Pikalauseen valinta lisää lauseen kursorin kohtaan tai tekstin loppuun ja lisää tarvittaessa välilyönnin tai pisteen. Muodostetun osan ulkopuolelle lisätty pikalause on lisäys.
- **GEN-09** Osion lopullinen teksti näkyy esikatseluna ennen PDF-vientiä.
- **GEN-10** Kumoa ja tee uudelleen toimivat tekstikentissä ja valinnoissa vähintään 20 askeleen verran. Painikkeet ovat tekstieditorin toimintorivillä tekstikentän alla oikeassa reunassa ja näkyvät vain, kun tekstikenttä on aktiivinen; pikanäppäimet (Ctrl+Z, Ctrl+Y tai Ctrl+Vaihto+Z) kerrotaan painikkeen vihjeessä. Muissa kentissä historiaa käytetään pikanäppäimillä.

## 8 Laskurit

Sovelluksessa on laskurimoottori. Yksittäiset laskurit määritellään JSON-tiedostoina kansiossa `calculators/`, ja pohjat viittaavat niihin tunnisteella. Ensimmäiseen versioon ei tarvita valmiita laskureita.

Laskuri on joko pisteytys (vaihtoehtojen pisteiden summa, esim. GCS) tai kaava (aritmeettinen lauseke syötteistä, esim. BMI). Kaavat tulkitaan rajatulla lausekejäsentimellä, joka tuntee vain luvut, syötteiden nimet, laskutoimitukset ja muutaman funktion. JavaScriptin `eval`-kutsua ei käytetä.

- **LAS-01** Laskurin määrittely sisältää tunnisteen, nimen, syötteet (tyyppi, yksikkö, sallittu vaihteluväli), laskentatavan (`score` tai `formula`), pyöristyksen ja valinnaisen lähdeviitteen.
- **LAS-02** Pisteytyksessä jokaisella syötteen vaihtoehdolla on pistearvo, ja tulos on pisteiden summa.
- **LAS-03** Kaavan lausekkeessa sallitaan peruslaskutoimitukset, potenssi, sulut, vertailut ja funktiot `min`, `max`, `round`, `ln`, `exp` ja `if(ehto, a, b)`. Muu sisältö hylätään pohjan kokoamisessa.
- **LAS-04** Päätösrajat ovat valinnaisia. Ne annetaan laskurin määrittelyssä vaihteluväleinä, joilla kullakin on tulkintateksti, esim. BMI 25,0–29,9 → "ylipaino". Alaraja (`min`) kuuluu väliin ja yläraja (`max`) ei kuulu.
- **LAS-05** Tuloksen muoto valitaan: pelkkä numeroarvo (`value`), arvo ja tulkinta (`valueWithInterpretation`) tai lausepohja (luku 7), esim. `GCS {value} (E{E} V{V} M{M}).` Ilman päätösrajoja laskuri tuottaa aina pelkän arvon.
- **LAS-06** Laskuri näyttää tuloksen vasta, kun kaikki pakolliset syötteet on annettu. Puuttuvat syötteet luetellaan.
- **LAS-07** Syöte voi tulla toisesta kentästä tai kontekstista `live`-viittauksella (KEN-18). Esimerkiksi BMI käyttää statuksen pituutta ja painoa, eikä niitä kysytä uudelleen.
- **LAS-08** Tulos sijoitetaan pohjan määräämään kohteeseen (`target`): oman lohkon tekstiin, toisen lohkon alkuun tai loppuun tai taulukon soluun.
- **LAS-09** Samaa laskuria voi käyttää useassa pohjassa.
- **LAS-10** Laskurimoottorilla on yksikkötestit, jotka kattavat pisteytyksen, lausekejäsentimen, pyöristyksen, päätösrajojen rajakohdat ja virheellisten lausekkeiden hylkäämisen.

## 9 PDF-vienti

PDF muodostuu kootun pohjan rakenteesta yhteisellä teemalla. Kukin komponentti määrittää oman tulostustapansa, ja pohjaan kirjoitetaan vain poikkeukset. PDF luodaan pdfmake-kirjastolla, joka tuottaa valittavaa ja haettavaa tekstiä ja hallitsee taulukot ja sivunvaihdot.

**Luonti ja tallennus**

- **PDF-01** PDF luodaan kokonaan laitteella ilman verkkoyhteyttä. Fontit ovat sovelluksen mukana, ja ä, ö, å, ° ja ₂ näkyvät oikein.
- **PDF-02** Käyttäjä näkee esikatselun ennen tallennusta.
- **PDF-03** Tiedosto annetaan alustan omalla tavalla: tietokoneella latauksena, puhelimella jakovalikon kautta (Web Share API), josta sen voi tallentaa tai lähettää. Suora kirjoitus valittuun kansioon onnistuu vain osassa selaimia, joten siihen ei luoteta.
- **PDF-04** Tiedostonimi on kertomuksen nimi ja `.pdf`.
- **PDF-05** Viisisivuinen kertomus valmistuu keskitason puhelimella alle 3 sekunnissa.

**Rakenne**

- **PDF-06** Osiot tulostuvat kootun pohjan järjestyksessä. Pohjan `pdf`-asetuksilla voi muuttaa järjestystä, yhdistää lohkoja saman otsikon alle, vaihtaa esitystapaa (otsikkosarake, kaksi saraketta, taulukko tai yhtenäinen teksti) ja lisätä sivunvaihtoja.
- **PDF-07** Puuttuvat ja piilotetut lohkot jätetään pois. Ohitetuista tulostuu ylimmän ohitetun tason teksti, esim. "Per rectum ei tutkittu." (KEN-11, KEN-12). Ohjetekstit (`hint`) eivät tulostu.
- **PDF-08** Ylätunnisteessa ovat organisaatio ja yksikkö, kertomustyyppi ja tunniste (KOT-04, KOT-10) sekä käyttäjän nimi (KOT-09) ja ryhmä (KOT-10). Tyhjät tiedot jäävät pois erottimineen. Alatunnisteessa ovat sivunumero muodossa "2 / 5" ja luontipäivä.

**Asettelu ja teema**

- **PDF-09** Lohko tulostuu kahteen sarakkeeseen: vasemmalla lohkon otsikko (noin 25 % tekstialueen leveydestä), oikealla sisältö. Pitkä teksti jatkuu ilman tyhjiä välejä.
- **PDF-10** Elinjärjestelmien nimet (Status universalis, App. nervosum jne.) ovat vaakasuoria väliotsikoita.
- **PDF-11** `static`-kentällä lohko voi tulostaa kiinteän tekstin, tietyn korkuisen tyhjän kirjoitustilan tai valintaruudut, esim. allekirjoitustila tai valintaruudut.
- **PDF-12** Ulkoasu määritellään yhteisessä teematiedostossa (`theme.json`), jota kaikki pohjat käyttävät. Teemassa on yksi sovelluksen mukana tuleva fonttiperhe (Archivo, sama kuin sovelluksessa), leipäteksti 10 pt, kenttäotsikot 9 pt lihavoituna ja pääotsikot 12 pt lihavoituna. Rivinväli on 1,3, värikorostuksia ei käytetä, ja taulukoissa on ohuet harmaat viivat. Pohja voi muuttaa vain sivukokoa ja marginaaleja.
- **PDF-13** Pääosio voi alkaa uudelta sivulta (`pageBreakBefore`). Lohkon otsikko ei jää sivun alalaitaan erilleen sisällöstään, eikä taulukon riviä katkaista sivunvaihdossa.
- **PDF-14** Lohkolle voi antaa erillisen PDF-otsikon (`pdfLabel`), kun lomakkeen otsikko on otsikkosarakkeeseen liian pitkä.
- **PDF-15** Piirretyt kuvat (KEN-20) tulostuvat lohkon tekstin jälkeen: ohut ääriviiva ja käyttäjän viivat vektoreina teeman väreillä, noin 46 mm leveänä. Kuva tulostuu myös esikatseluun.
- **PDF-16** Esitystapa `prose` tulostaa osion lohkot yhtenä tekstinä: lohkojen tekstit jatkuvat samassa kappaleessa ja lohkon otsikko on lihavoituna tekstin edessä ("Herediteetti: …"). Otsikon voi jättää pois antamalla `pdfLabel`ksi tyhjän merkkijonon, jolloin teksti jatkuu ilman otsikkoa (esim. sukupuoli ja ikä). Taulukko tai kuva katkaisee kappaleen. Anamneesin osiot (tulosyy, esitiedot, nykysairaus, tutkimustulokset, sairaalassa) käyttävät tätä.
- **PDF-17** Esitystapa `twoColumn` asettaa osion lohkot kahteen palstaan (otsikko sisällön yläpuolella), kuten kandikertomuslomakkeen statusosiot. Lohkon `pdf.column` valitsee vasemman palstan (`left`), oikean palstan (`right`) tai koko rivin (`full`); palstat kasvavat erikseen, joten viereinen pitkä teksti ei jätä tyhjää väliä. Ilman asetusta leveä lohko (taulukko, kuva, tyhjä tila tai yli 240 merkin teksti) vie koko rivin ja kapea menee kevyemmälle palstalle. Koko rivin lohko katkaisee kaksipalstaisen jakson. Yleiskertomuksessa kaksipalstaisia ovat status universalis, App. nervosum ja App. circulatorius (esim. refleksitaulukko ja sydämen kuva oikealla palstalla), ja muut statusosiot ovat yhtenä leveänä sarakkeena (`labelColumn`).

## 10 Tallennus, tiedonsiirto ja offline

Selaimen tallennustila ei ole pysyvä varmuuskopio. Selain voi tyhjentää sen tilan loppuessa, ja Safari poistaa sivuston tiedot, jos sivustoa ei ole käytetty 7 päivään eikä sitä ole asennettu kotinäyttöön. Siksi automaattitallennuksen rinnalla on helppo JSON-vienti.

**Tallennus**

- **TAL-01** Muutokset tallentuvat IndexedDB:hen automaattisesti viimeistään 1 sekunti muokkauksen jälkeen, ja tallennuksen tila näkyy ("Tallennettu").
- **TAL-02** Sovellus pyytää pysyvää tallennustilaa (`navigator.storage.persist()`) ja näyttää, jos selain kieltäytyy.
- **TAL-03** Sovellus kehottaa asentamaan itsensä kotinäyttöön, erityisesti iPhonella.
- **TAL-04** Keskeytyneen istunnon jälkeen (sovellus suljettu, akku loppui) kertomus aukeaa siitä, mihin jäätiin.

**Vienti ja tuonti**

- **SIIR-01** Kertomuksen voi viedä JSON-tiedostona. Tiedosto sisältää `exportFormatVersion`-tunnisteen, sovelluksen version, kootun pohjan, vastaukset ja tekstit.
- **SIIR-02** Kaikki kertomukset voi viedä yhtenä varmuuskopiotiedostona.
- **SIIR-03** Tuonti tarkistaa tiedoston rakenteen. Jos samanniminen kertomus on jo olemassa, käyttäjä valitsee: korvaa, tuo kopiona tai peru.
- **SIIR-04** Laitteiden välinen siirto ei vaadi verkkoyhteyttä, vaan tiedoston voi siirtää esim. AirDropilla tai USB:llä.

**Offline ja päivitykset**

- **OFF-01** Sovelluksen tiedostot ja fontit tallennetaan välimuistiin ensimmäisellä latauskerralla, ja sen jälkeen sovellus toimii kokonaan ilman verkkoa. Pohjat ja komponentit tallennetaan POH-03:n mukaisesti.
- **OFF-02** Kun sovelluksesta on saatavilla uusi versio, sovellus ilmoittaa siitä ja päivittyy vasta käyttäjän luvalla. Päivitys ei koskaan hävitä tallennettuja kertomuksia.
- **OFF-03** IndexedDB-rakenteen muutokset tehdään versioiduilla migraatioilla, joilla on testit.

## 11 Tietosuoja ja tietoturva

Nimien ja henkilötunnusten puuttuminen ei yksin tee kertomuksesta anonyymiä, koska harvinainen diagnoosi, ikä, osasto ja päivämäärä voivat yhdessä tunnistaa potilaan. Omassa käytössä suojaksi riittävät verkkoliikenteen rajaaminen, tunnistetietojen välttäminen ja laitteen näytön lukitus.

- **TS-01** Sovellus hakee verkosta vain omat tiedostonsa omalta palvelimeltaan, eikä kertomuksia lähetetä minnekään. Tämä varmistetaan sisältöturvakäytännöllä (CSP), joka estää yhteydet muihin osoitteisiin (`connect-src 'self'`). GitHub Pages ei salli omia HTTP-otsakkeita, joten käytäntö annetaan `index.html`:n meta-tagina, eikä sovellus tarvitse `unsafe-eval`- tai inline-skriptioikeuksia.
- **TS-02** Sovelluksessa ei ole analytiikkaa, virheraportointia eikä ulkoisia fontteja tai CDN-kirjastoja. Kaikki riippuvuudet ovat paketoituina mukana.
- **TS-03** Pohjissa ei ole kenttiä nimelle, henkilötunnukselle, syntymäajalle, osoitteelle, kotipaikkakunnalle tai sairaalan potilasnumerolle, eikä niitä tulosteta PDF:ään.
- **TS-04** Ikä kirjataan vuosina ja ajankohdat suhteellisina ("kaksi päivää sitten"). Poikkeuksena on nykytilan tutkimusajankohta.
- **TS-05** Sovellus varoittaa, jos vapaaseen tekstiin kirjoitetaan henkilötunnuksen näköinen merkkijono (muoto `PPKKVV-XXXX` tai `PPKKVVAXXXX`).
- **TS-06** Valmiit kertomukset voi poistaa automaattisesti asetettavan ajan jälkeen (oletuksena pois päältä, vaihtoehdot 30, 90 ja 180 päivää).
- **TS-07** Asetuksissa on "Poista kaikki tiedot" -toiminto, joka tyhjentää sovelluksen IndexedDB-tietokannan ja välimuistit. Saman GitHub Pages -osoitteen muiden sivujen tietoihin se ei koske.

## 12 Ei-toiminnalliset vaatimukset

| Tunnus | Alue | Vaatimus |
| --- | --- | --- |
| EIT-01 | Selaintuki | Kahden viimeisimmän pääversion Safari (iOS ja macOS), Chrome, Edge ja Firefox sekä Android-puhelimet Chromella |
| EIT-02 | Responsiivisuus | Käytettävä 360 px leveällä puhelimella ja 1280 px leveällä näytöllä ilman vaakavieritysä |
| EIT-03 | Kosketus | Kosketuskohteet vähintään 44 × 44 px |
| EIT-04 | Saavutettavuus | WCAG 2.1 AA: kontrastit, näkyvä fokus ja ruudunlukijan nimet kentille |
| EIT-05 | Suorituskyky | Käynnistys välimuistista alle 2 s, pohjan kokoaminen alle 0,5 s ja valinnan vaikutus tekstiin alle 100 ms |
| EIT-06 | Kieli | Käyttöliittymä suomeksi, tekstit erillisessä käännöstiedostossa |
| EIT-07 | Teema | Vaalea ja tumma tila järjestelmän asetuksen mukaan |
| EIT-08 | Ylläpidettävyys | Kokoaja, ehdot ja säännöt, lausepohjat, laskurit ja PDF ovat erillisiä moduuleita, joilla on yksikkötestit |
| EIT-09 | Jakelu | Staattinen sivusto GitHub Pagesissa (HTTPS). Sovellus ja JSON-tiedostot julkaistaan samasta repositoriosta, eikä kertomuksia tallenneta repositorioon. |

## 13 JSON-esimerkit

Esimerkit noudattavat lukujen 4–8 mallia ja havainnollistavat sitä. Lopullinen muoto määritellään JSON Schemassa (POH-16).

Tiedostojen tarkka tietomalli kenttä kentältä on välilehdellä JSON-tietomalli.

**Komponentti: Status universalis (ote).** Löydöslohko alalöydöksineen sekä mittauslohko, jonka BMI lasketaan saman kyselyn arvoista.

```json
{
  "$schema": "../schema/component.schema.json",
  "schemaVersion": 1,
  "id": "status.universalis",
  "version": "1.0.0",
  "title": "Status universalis",
  "layout": "status",
  "skipLabel": "Ei tutkittu",
  "blocks": [
    { "id": "iho", "label": "Iho",
      "hint": "väri, kosteus, kimmoisuus, pigmentaatiot, ihottumat, arvet, verenpurkaumat",
      "skipText": "Ihoa ei tutkittu.",
      "finding": {
        "normalText": "Iho normaalin värinen, kostea ja kimmoisa. Ei ihottumia, arpia eikä verenpurkaumia.",
        "subfindings": [
          { "id": "vari", "label": "Väri", "normalText": "Ihon väri normaali.",
            "snippets": ["Iho kalpea.", "Iho ikterinen."] },
          { "id": "kosteus", "label": "Kosteus ja kimmoisuus", "normalText": "Iho kostea ja kimmoisa.",
            "snippets": ["Iho kuiva."] },
          { "id": "ihottumat", "label": "Ihottumat", "normalText": "Ei ihottumia." },
          { "id": "arvet", "label": "Arvet", "normalText": "Ei arpia.",
            "snippets": ["Vanha leikkausarpi oikeassa alavatsassa."] }
        ] } },
    { "id": "mittaukset", "label": "Mittaukset",
      "query": [
        { "id": "pituus", "label": "Pituus", "type": "number", "unit": "cm", "range": [40, 230] },
        { "id": "paino", "label": "Paino", "type": "number", "unit": "kg", "range": [1, 350], "decimals": 1 },
        { "id": "bmi", "label": "BMI", "type": "calculator", "calculator": "bmi@1",
          "inputs": { "height_cm": { "live": "pituus" }, "weight_kg": { "live": "paino" } } }
      ],
      "template": "Pituus {pituus|yksikkö}, paino {paino|yksikkö}[, BMI {bmi}]." }
  ]
}
```

Jos iho merkitään normaaliksi, tekstiksi tulee lohkon normaaliteksti. Jos arvet merkitään poikkeaviksi, teksti on "Ihon väri normaali. Iho kostea ja kimmoisa. Ei ihottumia. Vanha leikkausarpi oikeassa alavatsassa."

**Komponentti: App. nervosum.** Löydöslohko, laskurilohko ja refleksilohko, jonka normaalivastaukset on määritelty. Jos oikea ja vasen ovat samat, taulukosta tulee lause.

```json
{
  "schemaVersion": 1,
  "id": "status.app-nervosum",
  "version": "1.0.0",
  "title": "App. nervosum",
  "layout": "status",
  "blocks": [
    { "id": "tajunta", "label": "Tajunta ja orientaatio",
      "finding": { "normalText": "Tajunta normaali, orientoitunut aikaan, paikkaan ja henkilöön." },
      "skipText": "Orientaatiota ei tutkittu.",
      "snippets": ["Desorientoitunut aikaan.", "Uninen mutta herätettävissä."] },
    { "id": "gcs", "label": "GCS",
      "query": [ { "id": "tulos", "type": "calculator", "calculator": "gcs@1" } ] },
    { "id": "refleksit", "label": "Refleksit",
      "query": [
        { "id": "taulukko", "type": "table",
          "columns": [
            { "id": "oikea", "label": "Oikea", "answer": "choice", "options": ["++", "+", "heikko", "0"] },
            { "id": "vasen", "label": "Vasen", "answer": "choice", "options": ["++", "+", "heikko", "0"] } ],
          "rows": [
            { "id": "biceps", "label": "Biceps" },
            { "id": "patella", "label": "Patella" },
            { "id": "akilles", "label": "Akilles" },
            { "id": "babinski", "label": "Babinski", "options": ["negatiivinen", "positiivinen"] } ] }
      ],
      "finding": { "normalAnswers": { "taulukko": {
        "biceps": { "oikea": "+", "vasen": "+" },
        "patella": { "oikea": "+", "vasen": "+" },
        "akilles": { "oikea": "+", "vasen": "+" },
        "babinski": { "oikea": "negatiivinen", "vasen": "negatiivinen" } } } },
      "output": { "variants": [
        { "when": { "columnsEqual": ["taulukko.oikea", "taulukko.vasen"] }, "template": "Refleksit symmetriset." },
        { "style": "table" } ] } }
  ]
}
```

**Komponentti: App. urogenitalis.** Komponentti tarvitsee kontekstia, ja prostatan lohko näkyy vain miehillä.

```json
{
  "schemaVersion": 1,
  "id": "status.app-urogenitalis",
  "version": "1.0.0",
  "title": "App. urogenitalis",
  "layout": "status",
  "requires": ["potilas.sukupuoli"],
  "blocks": [
    { "id": "munuaiset", "label": "Munuaiset",
      "finding": { "normalText": "Munuaisten koputusarkuus negatiivinen." } },
    { "id": "prostata", "label": "Prostata",
      "showIf": { "context": "potilas.sukupuoli", "equals": "mies" },
      "finding": { "normalText": "Prostata normaalikokoinen, sileä ja aristamaton." },
      "skipText": "Prostataa ei tutkittu." }
  ]
}
```

**Komponentti: Nykysairaus.** Kyllä/ei-kyselyn lausepohja ja toistuva oireryhmä.

```json
{
  "schemaVersion": 1,
  "id": "anamneesi.nykysairaus",
  "version": "1.0.0",
  "title": "Nykysairaus",
  "skipLabel": "Ei kysytty",
  "blocks": [
    { "id": "yleisoireet", "label": "Yleisoireet",
      "query": [
        { "id": "rintakipu", "label": "Rintakipu", "type": "yes_no", "forms": { "part": "rintakipua" } },
        { "id": "hengenahdistus", "label": "Hengenahdistus", "type": "yes_no", "forms": { "part": "hengenahdistusta" } },
        { "id": "turvotukset", "label": "Turvotukset", "type": "yes_no", "forms": { "part": "turvotuksia" } }
      ],
      "template": "[{kyllä|part|ja}.] [Ei {ei|part|eikä}.]",
      "snippets": ["Oireet pahenevat rasituksessa."] },
    { "id": "oireet", "label": "Oireiden kuvaus",
      "query": [
        { "id": "oire", "type": "group", "repeat": true, "addLabel": "Lisää oire",
          "fields": [
            { "id": "nimi", "label": "Oire", "type": "text" },
            { "id": "alku", "label": "Alkanut", "type": "text", "snippets": ["äkillisesti", "vähitellen"] },
            { "id": "kesto", "label": "Kesto", "type": "text" },
            { "id": "luonne", "label": "Luonne", "type": "choice",
              "options": [ { "value": "puristava", "label": "Puristava", "text": "puristavaa" },
                           { "value": "pistava", "label": "Pistävä", "text": "pistävää" } ] }
          ],
          "itemTemplate": "{nimi} alkanut {alku}[, kestänyt {kesto}][, luonteeltaan {luonne}]." }
      ] }
  ]
}
```

**Laskuri: BMI.** Kaava ja päätösrajat.

```json
{
  "schemaVersion": 1,
  "id": "bmi",
  "version": "1.0.0",
  "title": "Painoindeksi",
  "method": "formula",
  "inputs": [
    { "id": "height_cm", "label": "Pituus", "type": "number", "unit": "cm", "range": [40, 230] },
    { "id": "weight_kg", "label": "Paino", "type": "number", "unit": "kg", "range": [1, 350] }
  ],
  "formula": "weight_kg / (height_cm / 100)^2",
  "decimals": 1,
  "unit": "kg/m²",
  "thresholds": [
    { "max": 18.5, "text": "alipaino" },
    { "min": 18.5, "max": 25, "text": "normaalipaino" },
    { "min": 25, "max": 30, "text": "ylipaino" },
    { "min": 30, "text": "lihavuus" }
  ],
  "output": { "mode": "valueWithInterpretation" }
}
```

**Pohja: Yleiskertomus.** Käyttökerrat, aloitusosio, haastattelun järjestys, konteksti, sisällysluettelon ryhmät ja säännöt. Esimerkki on todellinen tiedosto `public/pohjat/yleiskertomus-1.0.2.json`. Statusosioiden laajuus (suppea tai laaja) on osion variantti (KEN-19): oletus on suppea, ja kahdeksan sääntöä korostaa tulosyyhyn liittyviä statusosioita. Lisäksi rintakipu vaihtaa circulatorius-osion, neurologiset oireet nervosum-osion, vatsaoireet digestorius-osion sekä hengenahdistus ja yskä respiratorius-osion laajaksi. Vatsaoireet ovat vatsakipu, pahoinvointi, oksentelu, ripuli, ummetus, nielemisvaikeus, verinen tai musta uloste, GI-verenvuoto ja keltaisuus, ja ne laajentavat osion riippumatta siitä, onko oire tulosyy, pääoire vai Maha ja suolisto -kyselyn kyllä-vastaus. Laihtuminen ja ruokahaluttomuus korostavat digestoriuksen mutta eivät laajenna sitä. Universaliksen laajuuden valitsee käyttäjä. Kenttien ja valintojen tunnukset ovat komponenteissa `anamneesi.tulosyy` ja `status.*`.

```json
{
  "$schema": "../schema/template.schema.json",
  "schemaVersion": 1,
  "id": "yleiskertomus",
  "version": "1.0.0",
  "title": "Yleiskertomus",
  "description": "Anamneesi, seitsemän statusosiota, suunnitelma, lääkelista ja lisätiedot.",
  "locale": "fi",
  "startSection": "anamneesi.nykysairaus",
  "interview": "haastattelu.yleiskertomus@1",
  "context": {
    "potilas.sukupuoli": "anamneesi.esitiedot.perustiedot.sukupuoli",
    "potilas.ika": "anamneesi.esitiedot.perustiedot.ika"
  },
  "sections": [
    { "use": "anamneesi@1", "as": "anamneesi" },
    { "use": "nykytila@1", "as": "nykytila" },
    { "use": "suunnitelma@1", "as": "suunnitelma" },
    { "use": "laakelista@1", "as": "laakelista" },
    { "use": "opettajan-palaute@1", "as": "palaute" }
  ],
  "groups": [
    { "title": "Anamneesi", "sections": ["anamneesi"] },
    { "title": "Nykytila", "sections": ["nykytila"] },
    { "title": "Suunnitelma ja liitteet", "sections": ["suunnitelma", "laakelista", "palaute"] }
  ],
  "rules": [
    { "id": "rintakipu",
      "when": { "field": "anamneesi.tulosyy.syy.valinta", "includes": "rintakipu" },
      "then": [{ "highlight": ["nykytila.circulatorius", "nykytila.respiratorius"] }, { "variant": { "section": "nykytila.circulatorius", "to": "laaja" } }] },
    { "id": "hengenahdistus",
      "when": { "field": "anamneesi.tulosyy.syy.valinta", "includes": "hengenahdistus" },
      "then": [{ "highlight": ["nykytila.respiratorius", "nykytila.circulatorius"] }, { "variant": { "section": "nykytila.respiratorius", "to": "laaja" } }] },
    { "id": "sydan",
      "when": { "any": [
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "rytmihairio" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "pyortyminen" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "huimaus" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "turvotus" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "korkea_verenpaine" }
      ] },
      "then": [{ "highlight": ["nykytila.circulatorius"] }] },
    { "id": "hengitys",
      "when": { "field": "anamneesi.tulosyy.syy.valinta", "includes": "yska" },
      "then": [{ "highlight": ["nykytila.respiratorius"] }, { "variant": { "section": "nykytila.respiratorius", "to": "laaja" } }] },
    { "id": "vatsa",
      "when": { "any": [
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "vatsaoire" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "pahoinvointi" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "ripuli" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "ummetus" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "gi_verenvuoto" }
      ] },
      "then": [{ "highlight": ["nykytila.digestorius"] }, { "variant": { "section": "nykytila.digestorius", "to": "laaja" } }] },
    { "id": "neurologia",
      "when": { "any": [
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "paansarky" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "neurologinen" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "halvaus" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "kouristus" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "sekavuus" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "tajunta" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "huimaus" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "pyortyminen" }
      ] },
      "then": [{ "highlight": ["nykytila.nervosum"] }, { "variant": { "section": "nykytila.nervosum", "to": "laaja" } }] },
    { "id": "virtsatie",
      "when": { "field": "anamneesi.tulosyy.syy.valinta", "includes": "virtsatie" },
      "then": [{ "highlight": ["nykytila.urogenitalis"] }] },
    { "id": "tuki",
      "when": { "any": [
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "selkakipu" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "nivelkipu" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "vamma" },
        { "field": "anamneesi.tulosyy.syy.valinta", "includes": "kaatuilu" }
      ] },
      "then": [{ "highlight": ["nykytila.locomotorius"] }] }
  ]
}
```

**Käyttökerran muutokset (havainnollistus).** Käyttökerta voi poistaa kohteita (`omit`), muuttaa kenttiä (`fields`) ja asettaa osiolle PDF-asetuksia. Yleiskertomus ei tarvitse näitä, joten esimerkki on keksitty:

```json
{ "use": "nykytila@1", "as": "nykytila",
  "pdf": { "pageBreakBefore": true },
  "omit": ["nervosum.silmanpohjat"],
  "fields": { "nervosum.aivohermot": { "label": "Aivohermot (II–XII)" } } }
```

Komponentti `nykytila` kokoaa tutkimusajankohdan ja seitsemän statusosiota käyttökerroilla `universalis`, `nervosum`, `locomotorius`, `circulatorius`, `respiratorius`, `digestorius` ja `urogenitalis`. Siksi pohja viittaa refleksilohkoon osoitteella `nykytila.nervosum.refleksit`.

## 14 Priorisointi ja hyväksymiskriteerit

Ensimmäinen julkaisu (MVP) sisältää komponenttimallin ja kokoajan, Yleiskertomuksen esimerkkilomakkeen sisällöllä, nopean täytön, lausepohjat, laskurimoottorin, automaattitallennuksen, JSON-viennin ja PDF:n. Muut pohjat ja valmiit laskurit lisätään JSON-tiedostoina sen jälkeen.

| Prioriteetti | Vaatimukset |
| --- | --- |
| Must (MVP) | MAL-01–04, KOT-01, KOT-03, KOT-06–07, KOT-09–10, POH-01–04, POH-06–17, POH-19–20, KEN-01–09, KEN-11–19, NOP-01–08, NOP-10–13, NOP-15, NOP-19–20, GEN-01–09, LAS-01–08, LAS-10, PDF-01–13, TAL-01–04, SIIR-01, SIIR-03, OFF-01–03, TS-01–05, TS-07, EIT-01–03, EIT-05–06, EIT-08–09 |
| Should | POH-05 (muut pohjat), POH-18, KEN-10, NOP-14, GEN-10, LAS-09, KOT-02, KOT-04, SIIR-02, SIIR-04, EIT-04 |
| Could | NOP-16–18 (haastattelunäkymä, pikahaku, oma sanelu), POH-21, KEN-20, PDF-14–17, TS-06, EIT-07 |
| Won't (v1) | pilvisynkronointi, graafinen pohjaeditori, potilastietojärjestelmäintegraatio, muut käyttäjät, oma salasana ja salaus, omat pikalauseet laitteella, selaimen puheentunnistus, pakolliset kentät ja tallennuksen estävät tarkistukset, roskakori, varmuuskopiomuistutus, seurantakäynti, pohjatason esiasetukset |

**Hyväksymiskriteerit**

1. Kun laite on lentokonetilassa, käyttäjä voi aloittaa kertomuksen, täyttää sen, sulkea sovelluksen, avata sen uudelleen ja viedä PDF:n ilman virheitä.
2. Lohkon tekstin napauttaminen avaa aina tekstieditorin, myös tyhjässä lohkossa, ja kysely avautuu vain Kysely- tai Taulukko-painikkeesta.
3. Kun käyttäjä kirjoittaa muodostetun tekstin perään ja muuttaa sitten vastausta, muodostettu osa päivittyy ja lisäys säilyy. Kun käyttäjä muuttaa muodostetun osan sisältä ja muuttaa sitten vastausta, teksti ei muutu ja lohkossa näkyy ilmoitus vanhentuneesta tekstistä.
4. Toiminto "Merkitse muut normaaleiksi" muuttaa vain osion puuttuvat löydöslohkot. Poikkeavat, ohitetut, käsin muokatut ja piilotetut lohkot säilyvät ennallaan, ja yksi kumoaminen palauttaa tilanteen.
5. Puuttuva lohko ei tulostu, ja ohitettu lohko tulostuu tekstillään. Kun lohko ohitetaan, sen kysymykset eivät näy eikä niitä lasketa puuttuviksi, ja PDF:ssä on vain lohkon merkintä.
6. Kun kertomus merkitään valmiiksi, sovellus luettelee puuttuvat lohkot.
7. Käsin piilotettu lohko ei näy eikä tulostu, ja kun se palautetaan, sen vastaukset ovat ennallaan.
8. Kun tulosyyksi valitaan rintakipu, laajennettu sydänstatus ilmestyy verenkiertoelimistön jälkeen ja siitä näkyy lyhyt ilmoitus. Kun valinta poistetaan, osio katoaa eikä sen vastauksia tulostu PDF:ään.
9. Kun kertomus viedään JSON-tiedostona laitteelta A ja tuodaan laitteelle B, vastaukset, lohkojen tilat, tekstit ja kertomuksen tila ovat identtiset.
10. Kun komponentista julkaistaan uusi versio, aiemmin aloitettu kertomus aukeaa samanlaisena ja sen PDF on sama kuin ennen päivitystä.
11. Luvun 7 taulukon esimerkit tuottavat taulukon mukaiset tulokset, ja ne ovat lausepohjien yksikkötesteinä.
12. Pohja, jonka muutos kohdistuu olemattomaan lohkoon tai kenttään, ei lataudu, ja virheilmoitus kertoo tiedoston ja polun.
13. Selaimen kehittäjätyökalujen verkkovälilehdellä ei näy pyyntöjä sovelluksen oman alkuperän ulkopuolelle kertomuksen täytön tai PDF-viennin aikana. Sovelluksen omia tiedostoja (esim. pdfmake ja fontit) saa ladata omalta palvelimelta tai välimuistista, kunhan kertomuksen tietoja ei lähetetä minnekään.

## 15 Päätökset

Määrittelyssä ei ole avoimia kysymyksiä. Erikoisalojen pohjien sisältöä ja sääntöjen tulosyitä ei päätetä määrittelyssä. Malli mahdollistaa ne (POH-05, KEN-17), ja ne kirjoitetaan myöhemmin JSON-tiedostoina.

- Sovellus on omaan käyttöön. Erillistä käyttöohjeistusta tai lääkinnällisen laitteen arviota ei tarvita tässä vaiheessa.
- Pohjat ovat palvelimella, ja sovellus julkaistaan GitHub Pagesissa.
- Pohjat kootaan yhteisistä komponenteista, ja konteksti ja säännöt ovat pohjakohtaisia. Versio 1 sisältää kaikki neljä sääntötoimea: lisäys, näyttäminen, piilottaminen ja korostus.
- Lomake koostuu tekstilohkoista, ja jokainen kysymys kuuluu yhteen lohkoon. Tekstin napautus avaa aina tekstieditorin, ja kysely avataan vain lohkon painikkeesta.
- Löydöslohkossa on vain Normaali-painike. Poikkeava löydös syntyy kirjoittamalla tekstiä tai alalöydöksistä.
- Muokkaus tunnistetaan automaattisesti: lisäykset muodostetun tekstin eteen tai perään säilyvät, ja muodostetun osan muutos tekee lohkosta muokatun.
- Puuttuva, ohitettu ja piilotettu ovat eri tiloja. Ei tutkittu ja ei kysytty ovat sama ohitettu-tila eri nimillä, ja ylemmän tason ohitus piilottaa alemmat. Piilotus syntyy ehdosta tai käsin.
- Joukkomerkinnät tehdään osiokohtaisesti. Pohjatason esiasetuksia ei ole.
- Statuksessa on tiivis tila, ja säännön muutoksista näkyy lyhyt, huomaamaton ilmoitus.
- Kertomuksen poisto on vahvistuksen jälkeen välitön ja pysyvä. Roskakoria, varmuuskopiomuistutusta ja seurantakäyntiä ei toteuteta.
- Versiossa 1 sanelu hoidetaan puhelimen tai tietokoneen omalla saneluvalinnalla. Paikallisella puhemallilla toimiva sanelupainike on myöhempi vaihtoehto.
- Laskureista riittää tässä vaiheessa tuki. Päätösrajat annetaan laskurin määrittelyssä, ja laskuri voi tuottaa myös pelkän numeroarvon.
- PDF muodostuu komponenteista yhteisellä teemalla. Sovellus ja PDF käyttävät Archivo-fonttia, joka paketoidaan sovelluksen mukaan. Esimerkkilomake on sisällön malli, ei pikselintarkka ulkoasu.
- Potilaan tunnistetiedot jätetään pois myös PDF:stä.
- ICD-10-koodit tulevat THL:n Tautiluokitus ICD-10:stä Kanta-koodistopalvelusta, ja ne muunnetaan sovelluksen omaksi lähdetiedostoksi (KEN-10).
- Sovellukseen ei tule omaa salasanaa.
- Omia pikalauseita laitteella ei toteuteta, eikä pehmeitä tarkistuksia tarvita.
- Erillinen PDF-otsikko (`pdfLabel`) voidaan lisätä myöhemmin.
- Lisenssiä ei määritellä.
- Poistetut vaatimukset: KOT-05 (seurantakäynti), KOT-08 (varmuuskopiomuistutus) ja NOP-09 (esiasetukset). Tunnisteita ei käytetä uudelleen.
- Käyttöliittymän ulkoasu ja vuorovaikutus on kuvattu suunnitteluaineistossa (`docs/HANDOFF.md`). Ne eivät ohita tätä määrittelyä, vaan ristiriidat ratkaistaan päivittämällä määrittelyä.
