# Yleiskertomuksen arviointi: App. digestorius (`status.app-digestorius`)

Tila: **päätökset D1, D3, D4, D5 ja D6 on tehty ja toteutettu** uusina versioina `status.app-digestorius-1.0.1`, `haastattelu.yleiskertomus-1.0.2` ja `yleiskertomus-1.0.2`. Päätöksiä D2, D7 ja D8 ei kysytty erikseen, ja ne toteutettiin suosituksen mukaan (luku 6). Vanhat `-1.0.0`- ja `-1.0.1`-tiedostot ovat ennallaan.

Menetelmä ja merkinnät ovat samat kuin tiedostossa `docs/arviointi-anamneesi.md`. Pri: **A** = virheellinen tai harhaanjohtava, **B** = selvä parannus, **C** = hienosäätö.

## Lähteet

| Lyhenne | Lähde |
| --- | --- |
| **Bates** | Bates' Guide to Physical Examination and History Taking: luku 5 (suu ja nielu, s. 159–162), luku 9 (vatsa, s. 331–349), luku 13 (peräaukko ja peräsuoli, s. 430–434) |
| **T&O'C** | Talley & O'Connor, Clinical Examination, 8. painos, luku 14 (ruoansulatuselimistö, s. 241–268): suu s. 241–243, vatsan palpaatio s. 249–250, maksa ja perna s. 250–254, askites s. 258–260, peräsuolen tutkimus s. 264–268 |
| **MacLeod** | Macleod's Clinical Examination, luku 6 (s. 105–113): palpaatio ja akuutin vatsan merkit s. 106 (Box 6.9), maksa, perna, askites s. 107–109, peräsuolen tutkimus s. 111–112 (Box 6.15, 6.16) |
| **PT** | Potilaan tutkiminen (Duodecim, Oppiportti): ptn00087 Vatsa- ja ruuansulatuselimistö: Status; ptn00063 Korva, nenä ja nielu: Status |
| **LKK** | Lääkärin käsikirja: ykt00224 Aikuisen akuutti vatsa, ykt02082 Aikuisen pitkittyneen vatsakivun tutkiminen, ykt01830 Akuutti umpilisäketulehdus, ykt00198 Suu- ja kielikipu |

**Lähteiden rajoitus.** Oppiportin rajapinta katkaisee artikkelin 12 000 merkkiin. Artikkelista ptn00087 saatiin vatsan, maksan, pernan ja askiteksen alku, mutta ei loppua. Artikkelista ptn00063 ei saatu suun ja nielun osuutta lainkaan, eikä peräsuolen tunnustelun osuutta tavoitettu kummastakaan. Suun ja nielun osalta suomalainen terminologia on siis otettu Lääkärin käsikirjasta (Suu- ja kielikipu) ja peräsuolen osalta LKK:n akuutin vatsan artikkelista ("tuseeraus per rectum": resistenssit, verenvuoto, ampullan uloste ja sen väri). Sisältö nojaa muuten kolmeen oppikirjaan.

Esimerkit "Nyt" ja "Ehdotus" ovat moottorin oikeaa tulostetta: nykyinen komponentti ja ehdotettu komponentti on ajettu pohjakirjastolla `yleiskertomus` (tilapäinen prototyyppi, jota ei ole tallennettu pohjiin).

## 1. Mitä komponentissa on nyt

Kahdeksan lohkoa, jotka ovat kaikki löydöslohkoja: Suu ja nielu (viisi alalöydöstä), Vatsan inspektio (pelkkä piirrettävä kuva), Suolistoäänet, Palpaatio (kaksi alalöydöstä), sekä laajassa laajuudessa Maksa, Perna, Koputusääni ja askites ja Per rectum. **Ainoa kysely on vatsan kuva.** Muissa lohkoissa poikkeava löydös kirjoitetaan vapaana tekstinä, ja apuna on yhteensä 12 pikalausetta (pernalla ja per rectumilla ei yhtään).

Seuraus näkyy tulosteessa: poikkeava löydös ei kerro, mitä muuta tutkittiin. Esimerkki nykytulosteesta, kun kirjaaja merkitsee alalöydöksen Painoarkuus poikkeavaksi ja kirjoittaa siihen tekstin:

> *Painoarkuutta oikealla alavatsalla, vastajännitystä. Ei poikkeavia resistenssejä.*

Teksti ei sano, olivatko vatsanpeitteet pehmeät, eikä kirjaaja voi merkitä McBurneyn pistettä, Rovsingin merkkiä tai défencea muuta kuin kirjoittamalla ne. Kaikki palpaatiolöydökset ovat yhdessä "Painoarkuus"-alalöydöksessä.

## 2. Miten kysely toimii löydöslohkossa (rajoitukset, jotka rajaavat ehdotuksia)

Nämä ovat moottorin nykyisiä sääntöjä. Ehdotukset on suunniteltu niiden sisään, eikä skeemaa tarvitse muuttaa.

- **Alalöydökset ja kysely eivät sekoitu samassa lohkossa.** Kun lohkolla on alalöydöksiä, poikkeava teksti tulee vain niistä, eikä kyselykentistä. Siksi lohko on joko alalöydöslohko (suu) tai kyselylohko (muut).
- **Kyselylohkossa Normaali-painike täyttää normaalivastaukset** (`normalAnswers`), ja teksti on `normalText`. Kun käyttäjä muuttaa yhden vastauksen, lohko muuttuu poikkeavaksi ja teksti muodostetaan kyselystä. Muut vastaukset pysyvät normaaleina, joten teksti kertoo samalla, mitä muuta on tutkittu ("Ei painoarkuutta. Ei resistenssejä.").
- **Jos käyttäjä täyttää vain yhden kentän käsittelemättömässä lohkossa**, teksti sisältää vain sen ("Murphyn merkki positiivinen."). Sovellus ei siis väitä normaaliksi sitä, mitä ei ole tutkittu.
- **Lista "ei …, … eikä …" on yksi koko lohkolle.** Lausepohjan `{ei|part|eikä}` kokoaa kaikki lohkon kyllä/ei-kysymykset yhteen virkkeeseen. Siksi lohkot pidetään kooltaan järkevinä, ja sanallisia valintoja (negatiivinen/positiivinen) varten käytetään valintakenttiä, jotka eivät mene listaan.
- Toteutuksessa testi tarkistaa jokaisessa lohkossa, että `normalText` on sama kuin normaalivastauksista muodostuva teksti, jolloin Normaali-painikkeen ja käsin täytetyn kyselyn tulos ovat identtiset. Prototyypissä tämä pitää kaikissa kahdeksassa kyselylohkossa.

## 3. Löydökset lohko lohkolta

### 3.1 Suu ja nielu (`suu`)

Nykyään: alalöydökset huulet ja suun limakalvot, kieli, ikenet, hampaat sekä nielu ja nielurisat. Kieli ja hampaat saavat yhteensä kolme pikalausetta.

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| S1 | B | Normaali-painike ja alalöydösten summa tuottavat eri tekstin. Painike antaa "…nielu siisti.", alalöydökset "Nielu ja nielurisat siistit." | Johdonmukaisuus. Samasta lohkosta tulee kaksi eri normaalitekstiä. | `normalText` on `{normaalit}`, jolloin se muodostuu aina alalöydöksistä. |
| S2 | B | Normaalitekstit ("siistit", "hyväkuntoiset") eivät kerro, mitä tarkastettiin. | Bates s. 160–162: väri ja kosteus, haavaumat, valkoiset laikut, kyhmyt; kieli sivuilta ja alta (suusyövän yleisimmät paikat); ikenien turvotus ja verenvuoto; hampaiden puuttuminen; nielu ja nielurisat (katteet, turvotus, koko, symmetria). LKK Suu- ja kielikipu: suusyöpä on yleisimmin kielen reunassa, ikenellä ja suunpohjassa. | Kuvaavat normaalitekstit, ks. esimerkki alla. |
| S3 | B | Pikalauseita on kolme, ja yleisimmät suun löydökset puuttuvat. | T&O'C s. 242–244 (hiivasieni, aftat, leukoplakia, glossiitti, karttakieli, suupielten haavaumat). LKK Suu- ja kielikipu: aftat, hiivasieni-infektio, punajäkälä, erytroplakia, proteesin aiheuttamat muutokset. | 3–6 pikalausetta jokaiselle alalöydökselle (proteesit, kuiva kieli, valkoinen kate, aftat, haavauma, ientulehdus, karioituneet hampaat). |
| S4 | B | Nielu ja nielurisat ovat yhdessä alalöydöksessä, vaikka niiden löydökset eroavat (epäsymmetrinen tonsilla, nielurisojen poisto). | Bates s. 162: tonsillat, pilarit ja nielu tarkastetaan erikseen, ja symmetria on tärkeä. | Kaksi alalöydöstä: **Nielu** ja **Nielurisat**. Huulet ja suun limakalvot yhdistetään yhdeksi, joten alalöydöksiä on edelleen kuusi. |
| S5 | C | Päällekkäisyys. Universalis (Limakalvot) kirjaa limakalvojen kosteuden ja värin ("Limakalvot kosteat ja normaalin väriset"), App. nervosum (`nielu_kieli`) kitapurjeen liikkeen ja kielen poikkeaman, App. respiratorius (`haju`) hengitysilman hajun, ja suun kuvaus sanoo "kieli kostea". | Sama tieto kahdessa paikassa. Päällekkäisyys on lievä, koska katsotaan eri asiaa (yleinen nestetasapaino, aivohermot, haju). | Ei poisteta mitään. Suun ohjeeseen lisätään ristiviittaukset (hengityksen haju, aivohermot). |
| S6 | C | **Kyselykenttiä ei ehdoteta suulle.** | Suun löydökset ovat kuvailevia ja kirjava joukko (haavauma, laikku, kate, puuttuva hammas), joten valintalista tuottaisi vain uudelleen kirjoitettuja pikalauseita. Alalöydökset ovat jo kysely: kunkin voi merkitä normaaliksi tai poikkeavaksi. Rikkaammat pikalauseet ovat nopein tapa. | Pidetään alalöydöksinä. |

Esimerkki, kielen ja ientenpaikkaan liittyvä poikkeama:

Kirjaaja merkitsee kielen poikkeavaksi ("kuiva, kattava") ja huulet ja limakalvot poikkeaviksi (aftoja):

- Nyt, kun vain kieli on poikkeava: *"Huulet ja suun limakalvot siistit. Kieli kuiva, kattava. Ikenet terveet. Hampaat hyväkuntoiset. Nielu ja nielurisat siistit."*
- Ehdotus, kun kieli ja limakalvot ovat poikkeavia: *"Huulet siistit, poskien limakalvolla aftoja. Kieli kuiva ja kattava. Ikenet vaaleanpunaiset, eivät turvonneet eivätkä vuoda verta. Hampaat ehjät ja hoidetut. Nielun limakalvo vaaleanpunainen, ei punoitusta eikä katteita. Nielurisat pienet ja symmetriset, ei punoitusta eikä katteita."*

Poikkeava alalöydös korvataan kirjaajan tekstillä, joten "Huulet siistit" on kirjoitettava käsin. Tämä on alalöydösten rajoitus, jota kyselykentät eivät poista.

### 3.2 Vatsan inspektio (`inspektio`)

Nykyään: pelkkä piirrettävä kuva ja normaaliteksti "Vatsa tasainen, ei arpia, tyriä eikä laajentuneita laskimoita."

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| I1 | **A** | **Normaali ja piirros ristiriidassa.** Jos lohko on merkitty normaaliksi ja kuvaan piirretään arpi, lohko jää normaaliksi (vihreä Normaali-merkintä), vaikka kuvassa on löydös. Ajettu moottorilla. | Kliininen oikeellisuus: lohko näyttää vahvistetulta normaalilta, vaikka PDF:ssä on arven kuva. | **Moottorin muutos**, ks. luku 5 (D3): piirros tekee lohkosta poikkeavan. Teksti ei muutu itsestään, koska kuva ei tuota tekstiä, joten kuvan ohje pyytää kirjaamaan arven myös kysymykseen Arpia. |
| I2 | B | Arvet kirjataan vain piirtämällä. Teksti ei kerro, mikä arpi on (laparoskopia, laparotomia, umpilisäke). | Bates s. 333: arvet kirjataan sijainnin mukaan. LKK akuutti vatsa: leikkausarvet ovat osa statusta. | `Arpia`-kyllä/ei, jonka tarkenne on pikalausein (laparoskopia-arvet, keskiviivan laparotomiaarpi, umpilisäkearpi). Kuva säilyy sijainnin merkintään. |
| I3 | B | Vatsan muotoa ei kysytä (normaali on aina "tasainen"). | Bates s. 333: tasainen, pullea, pullistunut, uponnut; symmetria, kyljet. PT: pulleus voi johtua rasvasta tai askiteksesta. | Valintakenttä **Vatsan muoto**: tasainen, pullea, pullistunut, pullistunut ja kyljet pullistuneet (askiteksen epäily), uponnut, epäsymmetrinen. |
| I4 | B | Striat, tyrät, laajentuneet laskimot, näkyvä peristaltiikka ja ihomuutokset ovat vain normaalitekstissä. | PT: tyrä näkyy, kun potilas nostaa päätään; laskimovirtauksen suunta; näkyvä peristaltiikka = suolitukos. Bates s. 333–334: peristaltiikka ja pulsaatio. MacLeod Box 6.9: Cullenin ja Grey Turnerin merkit. | Kyllä/ei-kysymykset tarkenteineen: striat, vatsanpeitteen tyrä (napa-, arpi-, keskiviivan tyrä), laajentuneet laskimot, näkyvä peristaltiikka, ihomuutokset (ihottuma, mustelmat). |
| I5 | C | Päällekkäisyys. Universalis (Iho) mainitsee arvet ja striat, ja App. urogenitalis (Tyräportit) nivustyrät. | Sama tieto kahdessa paikassa. | Ohjeeseen: vatsan arvet kirjataan tänne, nivustyrät Tyräporteille. Universalis-arviointi voi poistaa vatsan arvet iholta. |

### 3.3 Suolistoäänet (`suoliaanet`)

Nykyään: normaaliteksti "Suolistoäänet normaalit." ja kolme pikalausetta (vilkkaat, hiljaiset, metallinsointisia).

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| A1 | B | Äänten laatua ei kysytä rakenteisesti, vaikka tulkinta riippuu siitä. | PT: vilkkaat (gastroenteriitti), metallinsointiset harvajaksoiset ja sivuäänet (mekaaninen suolitukos), kuulumattomat (suolihalvaus). Bates s. 334: kuuntele yhdestä kohdasta. | Valinta **Suoliäänet**: normaalit, vilkkaat, harvat, puuttuvat. Kyllä/ei: metallinsointisia ääniä, sivuääniä (tarkenne: sijainti). |
| A2 | B | Normaaliteksti ei kerro, mitä kuunneltiin. | Normaalit pikalauseet kuvaavat normaalit löydökset (käyttäjän vaatimus). | "Suoliäänet normaalit. Ei metallinsointisia ääniä eikä sivuääniä." |
| A3 | C | Nimi. Duodecim käyttää muotoa **suoliäänet**. | PT ptn00087. | Nimi "Suoliäänet" (tunniste `suoliaanet` ennallaan). Muuttaa PDF:n otsikkoa. |
| A4 | C | Aortan sivuäänet kirjataan App. circulatoriuksen Valtimot-taulukkoon (rivi Aorta abdominalis). | Päällekkäisyys. | Ohjeeseen ristiviittaus. Lohkossa kysytään vain muut valtimosivuäänet (munuaisvaltimo, suolilievevaltimo). |

### 3.4 Koputusääni ja askites (`perkussio`, laaja)

Nykyään: normaaliteksti "Koputusääni tympaaninen, ei viitteitä askiteksesta." ja yksi pikalause.

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| P1 | B | Askiteksen tutkimus on pelkkä vapaa teksti, vaikka merkeillä on mitattuja todennäköisyyksiä. | T&O'C s. 258–260: pullottavat kyljet (LR+ 2,4), vaimentuma kyljissä (2,6), siirtyvä vaimentuma (5,8; LR− 0,5), nesteaalto (9,6; LR− 0,6). Bates s. 345–346: tutki siirtyvä vaimentuma vain, jos kyljet ovat vaimeat. PT: aaltoliike, koputtelu. | Valinta **Koputusääni** (tympaaninen, runsaasti ilmaa, paikoin vaimentunut). Kyllä/ei: vaimentuma kyljissä, siirtyvä vaimentuma, nesteaalto. |
| P2 | B | Normaaliteksti "ei viitteitä askiteksesta" ei kerro, mitä tutkittiin. | Käyttäjän vaatimus. | "Koputusääni tympaaninen. Ei vaimentumaa kyljissä, siirtyvää vaimentumaa eikä nesteaaltoa." |
| P3 | C | Lohko on komponentissa palpaation jälkeen, mutta oikea järjestys on inspektio, kuuntelu, perkussio, palpaatio. | Bates s. 331, 334: kuuntele ennen perkussiota ja palpaatiota. Haastattelun vaiheessa järjestys on jo tämä. | Siirretään komponentissa suoliäänten jälkeen. Muuttaa PDF:n järjestystä. |
| P4 | C | Perkussio on vain laajassa laajuudessa. | Bates ja T&O'C kuvaavat sen rutiinina. | Päätös D2. |

### 3.5 Palpaatio (`palpaatio`) ja uusi lohko Akuutin vatsan merkit

Nykyään: alalöydökset Painoarkuus ja Resistenssit.

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| K1 | B | Kaksi eri asiaa (vatsanpeitteiden pehmeys ja painoarkuus) on samassa alalöydöksessä. Kun arkuus muutetaan poikkeavaksi, normaaliteksti "Vatsa pehmeä" korvautuu kokonaan, ja se joko puuttuu tai kirjoitetaan käsin. Nykytuloste: *"Painoarkuutta oikealla alavatsalla. Ei poikkeavia resistenssejä."* | Bates s. 335–336 ja T&O'C s. 249–250: jännitys (guarding, rigiditeetti) ja arkuus arvioidaan erikseen. PT: myötäävät vai jännittyneet, laudankovat. | Valinta **Vatsanpeitteet**: pehmeät, jännittyneet, laudankovat. |
| K2 | B | Arkuuden sijaintia ei kirjata rakenteisesti. | PT: "Ylävatsalta arvioidaan painoarkuuden sijainti". Tulos ohjaa diagnoosia (LKK akuutti vatsa: kipumaksimin sijainti). | Valinta **Painoarkuus** (ei, lievä, selvä, voimakas) ja monivalinta **Arkuuden sijainti**: epigastrium, oikea ja vasen ylävatsa, napa-alue, oikea ja vasen alavatsa, häpyalue, koko vatsa. |
| K3 | B | Resistenssistä ei saa kuvausta. | T&O'C s. 249 (List 14.6): sijainti, aristus, koko, pinta, reuna, kiinteys, liikkuvuus, sykkivyys. PT: liikkuvuus, kyhmyisyys ja aristavuus. | Kyllä/ei **Resistenssi** ja tarkenne (pikalauseet). |
| K4 | B | Akuutin vatsan merkit puuttuvat. Défence, vastajännitys, yskäkipu, McBurney, Rovsing ja psoas on pakko kirjoittaa käsin. | MacLeod Box 6.9 (Murphy, Rovsing, iliopsoas, Cullen ja Grey Turner); Bates s. 346–348: yskäkipu, paikallinen arkuus, jäykkyys, vastajännitys, Rovsing, psoas, obturaattori, Murphy; LKK ykt01830 ja ykt00224: takaisinponnahdusarkuus, défence, McBurneyn piste, psoas ja obturator. | Uusi laaja lohko **Akuutin vatsan merkit**: défence, takaisinponnahdusarkuus, kipu yskiessä, arkuus McBurneyn pisteessä (kyllä/ei), Rovsingin merkki ja psoas-merkki (negatiivinen/positiivinen). Obturaattorimerkki mainitaan ohjeessa. Vatsakipu, pahoinvointi, ripuli ja ummetus tulosyynä tai pääoireena laajentavat osion jo nyt laajaksi. |
| K5 | C | Päällekkäisyys. Täysi rakko ja nivustyrät kuuluvat App. urogenitalikseen, vatsa-aortan pulsaatio App. circulatoriukseen. | Sama tieto kahdessa paikassa. | Ohjeeseen ristiviittaukset. |

Terminologia (D6): LKK ykt01830 käyttää sanaa **takaisinponnahdusarkuus**, ja Duodecimin Potilaan tutkiminen kuvaa ilmiön ilman omaa termiä ("kipu ilmaantuu, kun kättä äkkiä irrotetaan"). Kielessä on myös **vastajännitys** ja **irrotusarkuus**. Prototyypissä on LKK:n termi.

Esimerkki, kun potilaalla on umpilisäkettä epäiltäessä arkuutta oikealla alavatsalla ja positiivinen Rovsing:

- Nyt: *"Painoarkuutta oikealla alavatsalla, vastajännitystä. Ei poikkeavia resistenssejä."*
- Ehdotus, palpaatio: *"Vatsa pehmeä. Painoarkuutta oikealla alavatsalla. Ei resistenssejä."*
- Ehdotus, akuutin vatsan merkit: *"Défencea, takaisinponnahdusarkuutta ja arkuutta McBurneyn pisteessä. Ei kipua yskiessä. Rovsingin merkki positiivinen. Psoas-merkki negatiivinen."*

### 3.6 Maksa (`maksa`, laaja)

Nykyään: normaaliteksti "Maksa ei palpoidu kylkikaaren alla, Murphyn merkki negatiivinen." ja yksi pikalause (reunan etäisyys 3 cm).

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| M1 | B | Reunan etäisyyttä, laatua, kiinteyttä ja aristusta ei kysytä, vaikka ohje luettelee ne. | PT: "Alareunan paikka ilmaistaan tarkasti senttimetreinä", reunan terävyys, tasaisuus, kiinteys, aristus, sykintä. Bates s. 337–339; T&O'C s. 250–252: sileä, terävä, pehmeä normaali; kova ja epätasainen kirroosi tai kasvain; sykkivä trikuspidaaliläpän vuoto. | Valinta **Maksan reuna** (ei palpoidu, palpoituu). Palpoituessa: etäisyys (cm), reunan laatu, kiinteys, aristus, pulsaatio. |
| M2 | B | Murphyn merkki ja sappirakko ovat sidottuna samaan kenttään tekstissä. | PT: Murphy ja kylkikaaren koputusarkuus ovat erilliset kysymykset; Courvoisier'n oire = keltaisen potilaan suurentunut, aristamaton sappirakko. T&O'C s. 253. | Valinta **Murphyn merkki** (negatiivinen, positiivinen). Kyllä/ei: palpoituva sappirakko, kylkikaaren koputusarkuus. |
| M3 | C | Perkussiolla mitattava maksan pystyhalkaisija puuttuu. | Bates s. 337–338: 6–12 cm keskisolisviivassa; T&O'C s. 250: alle 13 cm, kliininen arvio aliarvioi 2–5 cm. | Valinnainen luku (cm). Lähteiden normaalirajat poikkeavat, joten rajoja ei kirjoiteta normaaliin tekstiin. |
| M4 | C | Maksasairauden ihomerkit (keltaisuus, hämähäkkiluomet, kämmenten punoitus, gynekomastia, asterixis, imelä hengitys) eivät kuulu tähän lohkoon. | PT: "Maksan toiminnan arviointi" luetteloi ne, mutta ne havaitaan yleistarkastelussa. | Ei lisätä tänne. Siirretään Universalis- ja nervosum-arviointiin (iho, vapina). Merkitty luvussa 7. |

### 3.7 Perna (`perna`, laaja)

Nykyään: normaaliteksti "Perna ei palpoidu." Ei pikalauseita.

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| N1 | B | Suurentuneesta pernasta ei saa kuvausta. | PT: perna tuntuu vasta, kun se on 2–3-kertainen. Bates s. 340–342; T&O'C s. 252–254: etäisyys kylkikaaresta. | Valinta (ei palpoidu, palpoituu). Palpoituessa etäisyys (cm) ja aristus. |
| N2 | C | Pernan ja munuaisen ero on ohjeessa vain hajanaisesti. | T&O'C s. 253, MacLeod Box 6.12: perna ei ylitä kylkikaarta ylhäältä, ja siinä on lovi. | Ohjeeseen. Pernan perkussiota (Traaben alue) ei lisätä kenttänä, koska se ei muuta kirjausta. |

### 3.8 Per rectum (`per_rectum`, laaja)

Nykyään: normaaliteksti "Peräaukko siisti, sulkijalihaksen tonus normaali, ei resistenssejä. Sormikkaassa normaalia ulostetta." Ei pikalauseita.

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| R1 | B | Poikkeava löydös on pelkkää vapaata tekstiä, eikä sulkijalihaksen tonusta, perianaalialuetta, arkuutta, resistenssiä ja ulostetta voi erottaa toisistaan. | Bates s. 431–433: perianaalialue, tonus, arkuus, kyhmyt, uloste. T&O'C s. 264–267: peräpukamat, ihokepit, prolapsi, fissuura, fisteli, kondylomat, tonus. MacLeod s. 111–113: resistenssin laajuus ja etäisyys peräaukosta. LKK: resistenssit, verenvuoto, ampullan uloste ja sen väri. | Valinta **Sulkijalihaksen tonus** (normaali, heikentynyt, kohonnut). Kyllä/ei: ulkoiset peräpukamat, fissuura, fisteliaukko, ihomuutokset, arkuus, resistenssi (tarkenteena sijainti, koko ja etäisyys). Vapaa **Muu löydös**. |
| R2 | B | "Sormikkaassa normaalia ulostetta" ei kerro, onko verta. Verinen ja musta uloste ovat kliinisesti keskeisiä. | MacLeod Box 6.16: musta tervamainen = meleena, kirkas veri = alapää, vaalea = sappitukos. T&O'C s. 267–268: kirkas veri pinnalla viittaa paikalliseen syyhyn. | Valinta **Uloste sormikkaassa**: ruskea (ei verta), musta ja tervamainen, kirkasta verta, tummaa verta, vaaleaa, ei ulostetta. |
| R3 | C | Okkultin veren testi sormikkaasta. | T&O'C s. 268: sormikkaasta tehty testi on lähes hyödytön (liikaa vääriä tuloksia), eikä sille ehdoteta kenttää. | Ei lisätä. |
| R4 | C | Prostata ja kohdunkaula. | Bates s. 432–434: prostata tutkitaan samalla tutkimuksella. | Jää App. urogenitalikselle (Prostata), kuten nyt. Ohje säilyy. |

Esimerkki, kun potilas hakeutuu tervamaisen ulosteen vuoksi:

- Nyt, jos kirjataan: *"Peräaukko siisti, sulkijalihaksen tonus normaali, ei resistenssejä. Sormikkaassa mustaa ulostetta."* (kirjoitettu kokonaan käsin)
- Ehdotus: *"Sulkijalihaksen tonus normaali. Ulkoisia peräpukamia ja resistenssejä (peräsuolen seinämässä kiinteä kyhmy, alareuna noin 5 cm peräaukosta). Ei fissuuraa, fisteliaukkoa, ihomuutoksia eikä arkuutta. Sormikkaassa mustaa tervamaista ulostetta."*

## 4. Kolme tarkistusta

### 4.1 Päällekkäisyydet ja ristiriidat

| Tieto | Missä muualla | Ehdotus |
| --- | --- | --- |
| Limakalvojen väri ja kosteus, kielen kosteus | Universalis (Limakalvot), suun kuvaus | Pidetään, koska kuvataan eri asioita. Ohjeisiin ristiviittaukset. |
| Kitapurjeen liike, kielen poikkeama | App. nervosum (`nielu_kieli`) | Suu kirjaa vain limakalvot ja rakenteet. Ohje kertoo, että hermoperäiset löydökset kirjataan nervosumiin. |
| Hengitysilman haju (foetor hepaticus, asetoni) | App. respiratorius (`haju`) | Ohjeeseen ristiviittaus. |
| Vatsan arvet ja striat | Universalis (Iho) | Kirjataan vatsan inspektioon. Universalis-arviointi voi karsia ihon alalöydöksen. |
| Nivustyrät | App. urogenitalis (Tyräportit) | Vatsan inspektio kirjaa vain vatsanpeitteen tyrät. |
| Aortan sivuäänet | App. circulatorius (Valtimot) | Suoliäänten lohko kirjaa muut valtimosivuäänet. |
| Prostata | App. urogenitalis (Prostata) | Pysyy siellä. |
| **Vastajännitys ja défence** | Nykyään yksi alalöydös "Painoarkuus", jonka pikalause on "Vatsanpeitteet jännittyneet" | Erotetaan: vatsanpeitteet ovat Palpaatiossa, défence ja takaisinponnahdusarkuus Akuutin vatsan merkeissä. |
| Murphy ja Rovsing | Murphy on nyt Maksassa, Rovsingia ei ole | Murphy pysyy Maksassa (oikea yläneljännes), Rovsing menee Akuutin vatsan merkkeihin. |

### 4.2 Pikalauseet ja normaaliteksti

Nykyiset normaalitekstit "Vatsa pehmeä ja aristamaton", "Perna ei palpoidu", "Suolistoäänet normaalit" ja "Koputusääni tympaaninen" sanovat, ettei mitään ole, mutta eivät luettele tutkittuja asioita. Ehdotetut normaalitekstit kuvaavat tutkitut asiat (luku 8), ja ne tulevat kyselyn normaalivastauksista, jolloin Normaali-painike ja käsin täytetty kysely tuottavat täsmälleen saman tekstin. Pikalauseet on jaettu kentittäin (tarkenteet).

### 4.3 Yhteys anamneesiin

**Nykyiset säännöt.** Tulosyy tai pääoire *vatsakipu, pahoinvointi, ripuli, ummetus, GI-verenvuoto, nielemisvaikeus* tai *keltaisuus* korostaa digestoriuksen **ja vaihtaa sen laajaksi** (sääntö `vatsa`). Sen sijaan Maha ja suolisto -kyselyn "kyllä"-vastaus (sääntö `kysely_vatsa`) vain **korostaa**.

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| Y1 | B | **Epäjohdonmukaisuus.** Sama oire vaihtaa osion laajaksi tulosyynä mutta ei kyselyn vastauksena. Potilas, jolle vatsakipu on sivuoire ("kyllä") saa suppean statuksen ilman perkussiota, maksaa, pernaa ja per rectumia. Anamneesissa päätös oli "vain korostus" (paketti 2, kyselysäännöt), mutta silloin laajentamista ei arvioitu statusosion kannalta. | LKK ykt02082: hälyttävät oireet (uloste veri, suolen toiminnan muutos, toistuva oksentelu, yöllinen kipu) vaativat selvitystä. MacLeod Box 6.15: per rectum -tutkimuksen aiheet (ripuli, ummetus, tenesmus, peräsuolen verenvuoto, alavatsakipu). | Kyselyn "kyllä" vatsakipu, pahoinvointi, oksentelu, ripuli, ummetus, nielemisvaikeus ja verinen tai musta uloste sekä pääoire oksentelu ja veriuloste vaihtavat osion laajaksi kuten tulosyykin. Närästys jää korostukseen. **Päätös D4.** |
| Y2 | B | Tahaton laihtuminen, ruokahaluttomuus ja kuumeilu eivät ohjaa ruoansulatuksen statusta lainkaan. | LKK ykt02082: laihtuminen, ruokahaluttomuus ja kuumeilu ovat hälyttäviä oireita. MacLeod Box 6.15: selittämätön laihtuminen ja pitkittynyt kuume ovat per rectum -tutkimuksen aiheita. | Tulosyy tai pääoire laihtuminen ja ruokahaluttomuus sekä yleisoirekyselyn "kyllä" laihtuminen **korostavat** digestoriuksen (ei laajenna). Yleisoirekyselyn ruokahalu ei korosta, koska se on epäspesifinen (rintakipupotilaalla se on "kyllä"). **Päätös D4.** |
| Y3 | C | Status ei voi näyttää, mitä potilas kertoi (esim. missä kipu on). | Moottori ei tue statuslohkon lukemaa anamneesin vastausta ilman kontekstia. | Ei muutosta. Säännöt riittävät. |

**Haastattelun vaiheet.** Vaiheiden järjestys on pääosin looginen:

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| H6 | B | Per rectum on vaiheen Lopuksi **jälkimmäisenä**, mutta prostata on sitä ennen. Peräsuolen tutkimus on yksi tutkimus (perianaalialue, tonus, seinämä, prostata, uloste). | Bates s. 431–433: sama järjestys. | Vaiheen Lopuksi järjestys: kivekset, penis, per rectum, prostata (kivekset ja penis ennen vasenta kylkiasentoa). |
| H7 | C | Suu on vaiheessa Alkutarkastelu. | Bates s. 159: pään ja kaulan tutkimuksen yhteydessä; potilas istuu. Looginen, ja nervosumin nielu ja kieli ovat vaiheessa Tajunta ja aivohermot. | Pidetään. |
| H8 | C | Vaiheen Vatsa järjestys vastaa Batesia (inspektio, kuuntelu, perkussio, palpaatio, maksa, perna, munuaiset). Vaiheen ohje ei muistuta tyhjästä rakosta ja kipualueen tutkimisesta viimeisenä. | Bates s. 332: tyhjä rakko, pyydä osoittamaan kipu ja tutki se viimeisenä. | Akuutin vatsan merkit palpaation jälkeen. Ohjeeseen: "Pyydä potilasta osoittamaan kipu ja tutki se viimeisenä." |

## 5. Moottorin ja skeeman muutokset

**Skeemaan ei tarvita muutoksia.** Kaikki ehdotukset tehdään olemassa olevilla kenttätyypeillä (`choice`, `yes_no` tarkentein, `number`, `text`, `figure`), `output.variants`-ehdoilla ja `normalAnswers`-arvoilla.

**D3 / I1: yksi moottorin muutos (pieni, tehty).** Ennen muutosta Normaali-painikkeen jälkeen mikä tahansa kyselyvastaus *normaalivastauskentässä* teki lohkosta poikkeavan (`setAnswer`, KEN-13), mutta piirros ei ole normaalivastaus. Siksi normaaliksi merkittyyn vatsan inspektioon saattoi piirtää arven, ja lohko jäi normaaliksi, vaikka PDF:ssä on arven kuva. Nyt piirros (ei tyhjennys) normaaliksi merkityssä lohkossa tekee lohkosta poikkeavan. Tekstiä muutos ei muuta, koska kuva ei tuota tekstiä. Muutos on yksi ehto funktiossa `setAnswer` (`src/engine/actions.ts`), ja siihen tulee yksikkötesti. Vaikuttaa kaikkiin lohkoihin, joissa on piirrettävä kuva: vatsan inspektioon ja yhteen App. circulatoriuksen lohkoon (ainoat kaksi kuvakenttää pohjissa). Testi: `tests/unit/engine/digestorius.test.ts` (piirros normaaliksi merkityssä lohkossa).

## 6. Päätökset

| # | Kysymys | Suositus |
| --- | --- | --- |
| **D1** | **Rakenne.** Muutetaanko inspektio, suoliäänet, perkussio, palpaatio, maksa, perna ja per rectum kyselylohkoiksi (valinnat, kyllä/ei, luvut), ja pidetäänkö suu alalöydöksinä (S6)? | Kyllä. |
| **D2** | **Laajuudet ja järjestys.** Nyt suppeassa ovat suu, inspektio, suoliäänet ja palpaatio. Laajassa lisäksi perkussio, maksa, perna ja per rectum. Siirretäänkö perkussio ja maksa suppeaan, ja siirretäänkö komponentissa perkussio palpaation edelle (P3)? | Laajuuksia ei muuteta, koska ne ovat sinun valintasi (Akuutin vatsan merkit on laaja, ja vatsakipu laajentaa osion sääntönä). Järjestys muutetaan Batesin mukaiseksi. |
| **D3** | **Moottori.** Hyväksytäänkö piirroksen muutos (luku 5)? | Kyllä. |
| **D4** | **Säännöt.** Hyväksytäänkö Y1 (kyselyn kyllä laajentaa) ja Y2 (laihtuminen korostaa)? Vaatii uuden pohjaversion `yleiskertomus-1.0.2`, koska `1.0.1` on jo julkaistu. | Kyllä. |
| **D5** | **Uusi lohko** Akuutin vatsan merkit (laaja). | Kyllä. |
| **D6** | **Termi.** Takaisinponnahdusarkuus (LKK), vastajännitys vai irrotusarkuus? | Takaisinponnahdusarkuus, ja pikalauseeseen ei käytetä muita. |
| **D7** | **Haastattelun järjestys.** Per rectum ennen prostataa, kivekset ja penis ennen niitä (H6), ja vaiheen Vatsa ohje (H8). Vaatii uuden `haastattelu.yleiskertomus-1.0.2`. | Kyllä. |
| **D8** | **Nimi** Suolistoäänet → Suoliäänet (A3). Muuttaa PDF:n otsikkoa. | Kyllä. |

## 7. Toteutus

1. `status.app-digestorius-1.0.1.json` generoitiin node-skriptillä (otsikkotiedot ja laajuudet `1.0.0`:sta, lohkot uusina). Skripti oli kertakäyttöinen eikä ole repositoriossa.
2. `haastattelu.yleiskertomus-1.0.2.json` (uusi lohko `akuutti_vatsa`, per rectum ennen prostataa, vaiheiden Vatsa ja Lopuksi ohjeet) ja `yleiskertomus-1.0.2.json` (säännöt Y1 ja Y2), `npm run index`.
3. Moottori: piirros normaaliksi merkityssä lohkossa tekee lohkosta poikkeavan (`setAnswer`, `src/engine/actions.ts`).
4. Esimerkkipotilas `tests/fixtures/export.esimerkki-rintakipu.json`: `resolvedTemplate` koottiin uudelleen versiosta 1.0.2. Potilaalla ei ollut digestoriuksen vastauksia (vain laaja laajuus ja ohitettu per rectum), joten vastauksia ei tarvinnut siirtää.
5. Testit: uusi `tests/unit/engine/digestorius.test.ts` (38 testiä: normaaliteksti sama kuin kyselyn teksti jokaisessa lohkossa, poikkeavat tapaukset, piirros, laajuudet, säännöt Y1 ja Y2, haastattelun järjestys). Päivitetty testit, jotka nojasivat versioon 1.0.1 tai vanhaan lohkorakenteeseen.
6. `npm run check` ja `npx tsc -b` menevät läpi. Selaimessa tarkistettu: haastattelukortit (valinnat, kyllä/ei, tarkenne pikalauseineen, luku, monivalinta), Normaali-painike, laajuuden vaihto, piirroksen vaikutus lohkon tilaan ja esikatselu.
7. Määrittely (`docs/vaatimusmaarittely.md`, komponenttitaulukko ja pohjan kuvaus) ja `CLAUDE.md` (pohjaluettelo) päivitetty.

Siirretään myöhempiin arviointeihin: maksasairauden ihomerkit (Universalis, iho, M4) ja vatsan arpien siirto pois ihon alalöydöksestä (I5).

## 8. Liite: ehdotettu rakenne ja tulosteet (moottorin ajamat)

Kaikki normaalit, laaja laajuus (Normaali-painike joka lohkossa):

| Lohko | Teksti |
| --- | --- |
| Suu ja nielu | Huulet ja suun limakalvot vaaleanpunaiset ja kosteat, ei haavaumia eikä valkoisia katteita. Kieli kostea ja punertava, ei katteita eikä haavaumia, sivut ja alapinta siistit. Ikenet vaaleanpunaiset, eivät turvonneet eivätkä vuoda verta. Hampaat ehjät ja hoidetut. Nielun limakalvo vaaleanpunainen, ei punoitusta eikä katteita. Nielurisat pienet ja symmetriset, ei punoitusta eikä katteita. |
| Vatsan inspektio | Vatsa tasainen. Ei arpia, strioja, tyriä, laajentuneita laskimoita, näkyvää peristaltiikkaa eikä ihomuutoksia. |
| Suoliäänet | Suoliäänet normaalit. Ei metallinsointisia ääniä eikä sivuääniä. |
| Koputusääni ja askites | Koputusääni tympaaninen. Ei vaimentumaa kyljissä, siirtyvää vaimentumaa eikä nesteaaltoa. |
| Palpaatio | Vatsa pehmeä. Ei painoarkuutta. Ei resistenssejä. |
| Akuutin vatsan merkit | Ei défencea, takaisinponnahdusarkuutta, kipua yskiessä eikä arkuutta McBurneyn pisteessä. Rovsingin merkki negatiivinen. Psoas-merkki negatiivinen. |
| Maksa | Maksa ei palpoidu kylkikaaren alla. Ei palpoituvaa sappirakkoa eikä kylkikaaren koputusarkuutta. Murphyn merkki negatiivinen. |
| Perna | Perna ei palpoidu. |
| Per rectum | Sulkijalihaksen tonus normaali. Ei ulkoisia peräpukamia, fissuuraa, fisteliaukkoa, ihomuutoksia, arkuutta eikä resistenssejä. Sormikkaassa ruskeaa ulostetta, ei verta. |

Poikkeavia tapauksia (moottorin tulosteet):

- *Askites ja maksasairaus.* Inspektio: "Vatsa pullistunut ja kyljet pullistuneet. Arpia (laparoskopia-arvet) ja tyriä (napatyrä). Ei strioja, laajentuneita laskimoita, näkyvää peristaltiikkaa eikä ihomuutoksia." Perkussio: "Koputusääni tympaaninen. Vaimentumaa kyljissä, siirtyvää vaimentumaa ja nesteaaltoa." Maksa: "Maksan reuna palpoituu 4 cm kylkikaaren alla keskisolisviivassa. Reuna epätasainen. Maksa kova. Perkussiolla maksan pystyhalkaisija 14 cm. Ei palpoituvaa sappirakkoa eikä kylkikaaren koputusarkuutta. Murphyn merkki negatiivinen." Perna: "Perna palpoituu 3 cm kylkikaaren alla."
- *Suolitukos.* "Suoliäänet harvat. Metallinsointisia ääniä. Ei sivuääniä."
- *Vain yksi kenttä täytetty, ei Normaali-painiketta.* Palpaatio: "Painoarkuutta." Maksa: "Murphyn merkki positiivinen." (Teksti ei väitä mitään tutkimatta jääneestä.)
