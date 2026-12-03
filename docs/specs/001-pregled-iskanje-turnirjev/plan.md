# US-08 – Tehnični načrt pregleda in iskanja turnirjev

Status: odobren načrt z vključenima popravkoma paginacije in izvajanja preverjanj. Izhodišče je potrjeni `spec.md`; odločitve P1–P5 in izvirni SK1–SK4 ostanejo nespremenjeni. Ta korak posodobi samo `plan.md`.

## 1. Povzetek rešitve

Obstoječi Express router turnirjev razširimo z GET `/api/tournaments`. Pot zahteva prijavo, združi štiri dovoljene filtre in prek Prisma vrne največ 20 turnirjev na stran. DRAFT in CANCELLED vedno izloči na backendu. React dobi stran `/turnirji`, povezavo v navigaciji, obrazec s filtri, seznam in navigacijo med stranmi. Uporabi obstoječa `api()` in `ProtectedRoute` ter običajni CSS.

Pregledani so `AGENTS.md`, README, F8, US-08, arhitektura, pregled projekta in relevantna obstoječa koda. Upoštevamo ADR 0002 (ločena React in REST API), 0003 (Prisma), 0005 (JWT v httpOnly piškotku), ohranimo ADR 0004 (sprotna lestvica) in 0008 (kritični zapisi v transakcijah). Shema že vsebuje potrebna polja `name`, `sport`, `location`, `startDate`, `status` in `registrationDeadline`.

## 2. Predvidene datoteke

### Spremembe obstoječih datotek

| Datoteka | Namen spremembe |
| --- | --- |
| `backend/src/routes/tournaments.js` | Dodati zaščiten GET `/`, validacijo query parametrov, bralno poizvedbo s stranjenjem in odziv z metapodatki. |
| `frontend/turnirHub/src/App.jsx` | Uvoz nove strani, zaščitena pot `/turnirji` za PLAYER, ORGANIZER in ADMIN ter povezava »Turnirji« za prijavljene uporabnike. |
| `frontend/turnirHub/src/index.css` | Samo po potrebi manjši dodatki za filtre in navigacijo, omejeni na novi pregled; ponovno uporabiti `card`, `list`, `muted`, `error` in obstoječe gumbe. |

### Nove datoteke ob implementaciji

| Datoteka | Namen |
| --- | --- |
| `backend/src/lib/tournamentSearch.js` | Majhne domenske funkcije za validacijo filtrov, sestavo Prisma pogojev, omejitve strani in izračun stanja prijav ob podanem času. Brez nove storitvene plasti. |
| `backend/test/tournamentSearch.test.js` | Enotni testi validacije, datumov, kombiniranja filtrov in mejnih pogojev. |
| `backend/test/tournaments.test.js` | HTTP testi nove poti, avtentikacije, odzivov, paginacije in regresij sorodnih poti z izolirano zamenjavo Prisma odvisnosti. |
| `frontend/turnirHub/src/pages/Tournaments.jsx` | Stanje obrazca, uporabljeni filtri, pridobivanje podatkov, prehodi med stranmi in obravnava asinhronih odzivov. |
| `frontend/turnirHub/src/components/TournamentList.jsx` | Predstavitvena komponenta z obrazcem, seznamom in navigacijo; prejme podatke in dogodke prek props. Omogoča preverjanje izrisa z že nameščenim React DOM brez nove DOM knjižnice. |
| `frontend/turnirHub/src/tournamentSearch.js` | Majhne funkcije za normalizacijo filtrov, sestavo URL, prehode stanja iskanja in pridobivanje podatkov prek `api()`. |
| `frontend/turnirHub/src/tournamentSearch.test.js` | Vitest testi zahtevkov, filtrov, ponastavitve, strani in napak z nadzorovanim fetch. |
| `frontend/turnirHub/src/components/TournamentList.test.js` | Vitest testi izrisa podatkov ter praznega, napake in nalagalnega stanja. |

`backend/src/app.js` že priklaplja router na `/api/tournaments`, zato ne potrebuje nove registracije. `MyTournaments.jsx`, `TeamDetail.jsx`, `/mine`, `/open` in obstoječe podrobnosti ostanejo nespremenjeni. `api.js`, avtentikacijski middleware in `ProtectedRoute.jsx` ponovno uporabimo brez sprememb. Ne spreminjamo sheme, migracij, npm odvisnosti, CI/CD ali specifikacije.

## 3. Pogodba REST API

**GET `/api/tournaments`**, brez telesa zahtevka. Primer:

`/api/tournaments?sport=nogomet&location=ljubl&date=2026-12-12&registrationState=OPEN&page=2`

| Query parameter | Tip, privzeta vrednost in pravilo |
| --- | --- |
| `sport` | Neobvezen niz; odstranitev začetnih in končnih presledkov, prazen pomeni brez filtra. Natančno ujemanje brez razlikovanja velikih in malih črk (P4). |
| `location` | Neobvezen niz; enaka obravnava presledkov, delno ujemanje brez razlikovanja velikih in malih črk (P4). |
| `date` | Neobvezen koledarski datum `YYYY-MM-DD`; prazno pomeni brez filtra. Natančno ujemanje z `startDate`, brez razpona (P2). |
| `registrationState` | `ALL`, `OPEN` ali `CLOSED`; manjkajoča ali prazna vrednost pomeni `ALL`. UI oznake so »Vsa«, »Odprte«, »Zaprte« (P3). |
| `page` | Pozitivno celo število od 1; manjkajoča vrednost pomeni 1. Prazna, negativna, ničelna, decimalna ali neskončna vrednost ter število zunaj varnega celoštevilskega obsega vrnejo 400. |

Vsak podprt parameter mora biti en sam niz; ponovljeni parametri, polja ali objekti so neveljavni. Datum preverimo po obliki in obstoju dneva s povratno pretvorbo, zato `2026-02-31` ne postane marec. Neznane parametre zavrnemo s 400, tudi poskuse `status=DRAFT`, `limit`, `pageSize` ali `name`. Odjemalec ne more spreminjati velikosti strani ali pogoja vidnosti.

Uspeh je HTTP 200 z obliko:

```json
{
  "tournaments": [
    {
      "id": "uuid",
      "name": "Zimski pokal",
      "sport": "Nogomet",
      "location": "Ljubljana",
      "startDate": "2026-12-12",
      "status": "REGISTRATION_OPEN",
      "registrationState": "OPEN"
    }
  ],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 21,
    "totalPages": 2
  }
}
```

Odgovor vsebuje samo zgornja polja turnirja; datum se serializira kot koledarski niz z obstoječim vzorcem `publicTournament()`. Izračunani `registrationState` je samo lastnost odziva, ne novo Prisma polje in ne sprememba statusa turnirja. Organizatorjevih ali uporabniških e-poštnih naslovov ne vključujemo.

Pri previsoki, vendar veljavni številki strani API vrne HTTP 200 in prazno polje `tournaments`, v `pagination.page` pa ohrani zahtevano številko. `total` in `totalPages` še vedno opisujeta vse filtrirane zadetke. Na primer: pri 21 zadetkih zahteva `page=3` vrne `{ "tournaments": [], "pagination": { "page": 3, "pageSize": 20, "total": 21, "totalPages": 2 } }`. Tudi kadar je `total = 0`, se zahtevana stran ohrani, `totalPages` pa je 0. Zahtevane strani ne prilagajamo.

Napake ohranijo obliko `{ error, fields? }` in slovenska sporočila: 400 za neveljavne filtre oziroma stran (`fields` uporablja imena query parametrov), 401 za manjkajočo ali neveljavno sejo, 403 za blokiran račun ali nedovoljeno vlogo, 500 prek obstoječega error middleware ob nepričakovani napaki. Prazen seznam ni 404. Pri podatkovni napaki handler pokliče `next(err)`; podrobnosti baze ne gredo v odgovor.

## 4. Prisma: filtriranje in paginacija

Osnovni pogoj je vedno `status: { notIn: ['DRAFT', 'CANCELLED'] }`. Aktivne filtre združimo z logičnim IN in iste pogoje uporabimo v `count` ter `findMany`:

- Šport: `sport: { equals: trimmedSport, mode: 'insensitive' }`.
- Kraj: `location: { contains: escapedLocation, mode: 'insensitive' }`. Znaka `%` in `_` ter povratno poševnico v uporabniškem nizu obravnavamo dobesedno z ustreznim ubežanjem za Prisma/PostgreSQL LIKE, da vnos ne razširi ujemanja kot vzorec. To posebej preverimo; brez surovega SQL.
- Datum: `startDate` se primerja z `new Date(date + 'T00:00:00.000Z')`, po strogi validaciji. Brez lokalnega časovnega pretvarjanja.
- `OPEN`: `status = REGISTRATION_OPEN AND registrationDeadline > now`.
- `CLOSED`: `status != REGISTRATION_OPEN OR registrationDeadline <= now`, vedno skupaj z osnovno izključitvijo DRAFT in CANCELLED.
- `ALL`: samo osnovna vidnost in morebitni ostali filtri. Polnost turnirja ne vpliva na stanje prijav; ne poizvedujemo prijav ekip.

`now` določimo enkrat na zahtevek in ga uporabimo za filtriranje ter `registrationState` vseh rezultatov. Tako mejni rok natanko ob `now` pomeni CLOSED in prikaz ne nasprotuje filtru.

Velikost strani je konstanta 20. Vrstni red je `orderBy: [{ startDate: 'asc' }, { id: 'asc' }]`; UUID je stabilen dodatni ključ. Najprej preštejemo filtrirane zadetke; `totalPages = Math.ceil(total / 20)`. Za obstoječo zahtevano stran uporabimo `skip = (page - 1) * 20` ter `take = 20`. Če je zahtevana stran previsoka ali je `total = 0`, vrnemo prazno polje brez nepotrebnega `findMany` in brez izračuna potencialno prevelikega odmika. V vseh primerih ohranimo zahtevani `page` ter pravilna `total` in `totalPages`; strani ne omejujemo na zadnjo obstoječo. Pri nič zadetkih je `totalPages = 0`.

`count` in morebitni `findMany` izvedemo v kratki bralni Prisma `$transaction` z izolacijo `RepeatableRead`, da sta število in stran iz istega posnetka podatkov. To ni kritičen zapis iz ADR 0008 in ne spreminja podatkov, ne zaklepa vrstic za urejanje ter ne zahteva migracije. Med ločenimi zahtevki so spremembe podatkov mogoče; stabilnost strani zagotavljamo pri nespremenjenih podatkih, kot zahteva specifikacija. Pri izginuli zadnji strani frontend ločeno prikaže neobstoječo stran, brez samodejnega prehoda na drugo stran.

## 5. Avtentikacija in vidnost

Nova pot uporabi obstoječa `requireAuth` in `requireRole('PLAYER', 'ORGANIZER', 'ADMIN')`. Vlogo in blokado preveri backend na podlagi obstoječega JWT piškotka in uporabnika iz baze; ne na podlagi query parametrov. Lastništvo ne omejuje branja vidnih turnirjev. Tudi organizator ne dobi svojih DRAFT ali CANCELLED v splošnem seznamu (P1, P5).

GET `/` v že priklopljenem routerju ne prevzame `/mine`, `/open` ali `/:id`; ohranimo ločene statične poti in preizkusimo regresije. Obstoječi javni API posameznega turnirja, tekem in lestvice ohrani sedanja pravila. Frontend `/turnirji` postavimo pod `ProtectedRoute` za vse tri vloge; neprijavljenega preusmeri na `/prijava`.

## 6. Frontend in stanja uporabniškega vmesnika

Nova stran se odpre prek povezave »Turnirji«. Domače strani in organizatorjevega pregleda ne zamenjujemo. Obrazec vsebuje označena besedilna vnosa »Šport« in »Kraj«, `<input type="date">`, select za stanje prijav, gumba »Išči« in »Ponastavi filtre«. Ne dodajamo filtra naziva ali dinamičnih seznamov športov z novo končno točko.

Ločimo vnos obrazca od uporabljenih filtrov. Tipkanje ne spreminja že naloženih rezultatov; oddaja obrazca potrdi normalizirane filtre in nastavi stran 1. Vsaka sprememba uporabljenih filtrov tako začne na strani 1. Ponastavitev izprazni oba niza in datum, stanje nastavi na ALL ter naloži stran 1. Navigacija »Prejšnja« in »Naslednja« uporablja uporabljene filtre, ne še neoddanih sprememb obrazca. Stran in rezultat ostajata v lokalnem React stanju; shranjevanje iskanj ni del obsega.

Zahtevek sestavimo z `URLSearchParams`, da so presledki, šumniki in posebni znaki pravilno kodirani; uporabimo obstoječi `api()` s piškotki in obravnavo `status` ter `fields`. Med asinhronimi zahtevki ignoriramo zastarele rezultate in napake s cleanup funkcijo efekta oziroma identifikatorjem zahtevka. Ne spreminjamo podpisa skupnega `api()` samo zaradi preklica zahtevka.

Kartica prikaže ime, šport, kraj, datum prek obstoječega `formatDate()` in »Prijave odprte« oziroma »Prijave zaprte« na podlagi `registrationState` iz API. Ne spreminjamo skupnih `STATUS_LABELS`, ker jih uporablja upravljavski pregled. Čas se ob vsakem novem zahtevku znova ovrednoti; ne dodajamo pollinga ali časovnikov.

- Nalaganje: »Nalaganje ...«, brez sporočila o praznem seznamu; preprečimo večkratno navigacijo med nalaganjem.
- Uspešno iskanje brez zadetkov (`total = 0`): točno »Ni najdenih turnirjev« in dostopna ponastavitev, tudi kadar v bazi ni vidnih turnirjev. Ne prikazujemo navigacije s številom strani 0.
- Neobstoječa stran (`total > 0` in `page > totalPages`): ločeno sporočilo »Zahtevana stran ne obstaja« in gumb za vrnitev na prvo stran z ohranjenimi uporabljenimi filtri. Ne prikažemo »Ni najdenih turnirjev«, ker zadetki obstajajo. Zahtevane strani ne spreminjamo samodejno; nov zahtevek za stran 1 sledi uporabnikovemu dejanju.
- Rezultat na obstoječi strani: seznam in pod njim »Stran X od Y«; gumba sta onemogočena na mejah. `pagination.page` ostane zahtevana stran; ni samodejnega prilagajanja ali zanke novih zahtevkov.
- Napaka 400: splošno sporočilo in relevantne napake pri poljih. Omrežna napaka ali 500: sporočilo napake in možnost ponovnega iskanja; ne kažemo praznega rezultata ali starih rezultatov kot novih.
- Napaka 401 po poteku seje: preusmeritev na prijavo z ohranitvijo ciljne poti po obstoječem vzorcu. Napaka 403: sporočilo zavrnjenega dostopa oziroma blokade, brez seznama.

Predstavitvena komponenta uporablja semantične oznake, label, gumbe z `type` in dostopno navigacijo. Ločitev strani in prikaza je majhna React razdelitev za jasna stanja in testiranje, brez novega ogrodja ali generičnih plasti.

## 7. Načrt testov in povezava s SK1–SK4

Backend uporablja CommonJS, `node:test` in `node:assert/strict`. Frontend uporablja ES Modules in Vitest z opisnimi slovenskimi imeni `*.test.js`. Testi imajo svoje izmišljene podatke in nadzorovan čas, brez dejanske baze ali zunanjega API.

| Zahteva | Backend | Frontend |
| --- | --- | --- |
| SK1 + P1/P5 | HTTP 200 za vse tri vloge; izključitev DRAFT/CANCELLED tudi pri lastniku; oblika in podatki odziva; 401 za manjkajoč, potekel ali neveljaven JWT, 403 za blokado. Regresija `/mine` ohrani lastne osnutke in preklice. | Izris vseh petih zahtevanih podatkov in pravilne oznake prijav; preverjanje zaščitene poti in navigacije za tri vloge v brskalniku. |
| SK2 + P2–P4 | Posamezni filtri, vsi pari in vsi štirje skupaj; natančen šport, delni kraj, presledki, različna velikost črk, literalni `%`/`_`, datum in sosednja dneva. OPEN/CLOSED pri roku pred, ob in po `now`; polnost ne vpliva. Neveljavni parametri vrnejo 400. | Fetch dobi pravilno kodirane štiri filtre in piškotke. Testi normalizacije in uporabe filtrov; izris vseh kontrol in njihovih vrednosti; brskalniški preizkus oddaje obrazca. |
| SK3 | 0, 1, 20, 21, 41 zadetkov, `take = 20`, pravilen `skip`, total in vrstni red z enakim datumom; ohranjeni filtri med stranmi. Previsoka veljavna stran vrne 200, `[]`, zahtevani `page` in pravilna `total`/`totalPages`, brez prilagoditve. Preverimo tudi izginulo zadnjo stran in zelo veliko veljavno stran brez prelivanja odmika. Neveljavna stran vrne 400. | Prehodi stanja ohranijo filtre; sprememba ali ponastavitev filtrov začne na strani 1. Neobstoječa stran ima ločen izris in vrnitev na prvo stran z ohranjenimi filtri šele ob dejanju uporabnika. Izris navigacije in onemogočenih mej; ročno preverjanje klikov med stranmi. |
| SK4 | Iskanje brez zadetkov vrne 200, `[]`, `total = 0`, `totalPages = 0` in zahtevani `page` (privzeto 1); preverimo tudi eksplicitni `page=3`. Ločen primer: pri 21 zadetkih in `page=3` sta `total=21` in `totalPages=2`. Napaka Prisma vrne 500 in ne uspešnega praznega rezultata. | Pri `total=0` izris točnega sporočila in ponastavitve. Prehod ponastavitve počisti vse filtre in nastavi stran 1; naslednji fetch je brez omejitev. Nalaganje, napaka in neobstoječa stran ob obstoječih zadetkih ne izrišejo »Ni najdenih turnirjev«. |

### Izolacija HTTP testov

Uporabimo dejanski Express app/router, cookie middleware, preverjanje JWT in HTTP prek vgrajenega `fetch`, brez Supertest. Strežnik posluša samo na `127.0.0.1` z naključno prostimi vrati in se vedno zapre v cleanup. Prisma modul pred uvozom app v izoliranem testnem procesu zamenjamo prek CommonJS module cache; ob koncu obnovimo cache. Ne nadomeščamo `requireAuth` z brezpogojnim uspehom. JWT ustvarimo z izmišljenim testnim ključem samo v procesu; user poizvedba ima testne podatke. Ne ustvarimo prave povezave Prisma z bazo.

Enotni testi preverijo sestavo pogojev, HTTP testi pa status, telo, uporabo filtrov, stranske poti in napake. Podatkovni dvojnik na meji mora preveriti dejanske argumente `where`, `orderBy`, `skip`, `take` in transakcije, ne zgolj vedno vrniti pričakovanega seznama. Vrnitev v pravi PostgreSQL, izolacija posnetka in dejansko obnašanje LIKE niso dokazana z mocki; če ni posebej pripravljene varne testne baze, to izrecno navedemo kot omejitev. Zaradi tega ne zaganjamo migracij ali seed skript.

### Frontend brez novih knjižnic

Trenutni `package.json` nima jsdom, Testing Library ali drugega DOM testnega okolja. Zato v Vitest preverimo funkcije, ki jih stran dejansko uporablja za prehode stanja in zahtevke, z `vi.stubGlobal('fetch', ...)` in cleanup po zgledu `api.test.js`. Testiramo tudi zavrnjen fetch ter napake z `message`, `status` in `fields`.

Predstavitveno komponento izrišemo z že nameščenim `react-dom/server` (`renderToStaticMarkup`, v `.test.js` prek `React.createElement`). Preverimo konkretno vsebino in omogočene/onemogočene kontrole, ne velikih snapshotov. Strežniški izris ne izvaja efektov, klikov ali dejanskih preusmeritev; tega ne predstavljamo kot avtomatizirano komponentno oziroma celovito preverjanje.

Preostale interakcije preverimo v lokalnem brskalniku v dovoljenem varnem razvojnem okolju s testnimi odgovori in izmišljenimi uporabniki: prijava/zaščita poti, kombinacija filtrov, ponastavitev, prehod strani, neobstoječa stran, potek seje in hitri zaporedni zahtevki. Če sandbox to prepreči, poročamo vzrok in lahko predlagamo izolirano okolje brez skrivnosti. Brez zagona Docker Compose, produkcijskega API ali nove knjižnice. Če tak preizkus ni izvedljiv, ga poročamo kot neizvedenega; dodajanje DOM testnih knjižnic bi zahtevalo ločeno uskladitev obsega.

## 8. Varna izvedba preverjanj brez skrivnosti

Primarni način preverjanja ob implementaciji so obstoječi ukazi neposredno v dovoljenem projektnem okolju:

| Delovni imenik | Ukazi |
| --- | --- |
| `backend/` | `npm run lint`, `npm test` |
| `frontend/turnirHub/` | `npm run lint`, `npm test`, `npm run build` |

Agent najprej poskusi te ukaze v ustreznih imenikih ob ohranjenih varnostnih omejitvah, brez branja ali spreminjanja skrivnosti. Prejšnji `eslint .` se je ustavil pri pregledovanju zaščitenih `.env`, Vitest/Vite pa pri samodejnem nalaganju `.env.local`. Če sandbox ponovno prepreči izvajanje, agent navede točen ukaz, delovni imenik in natančen vzrok napake ter preverjanja ne označi kot uspešnega. Ne zahteva dostopa do `.env*`, ne oslabljava varnostnih nastavitev, ne spreminja pravil lintanja, testov ali CI/CD zaradi obhoda omejitve.

Kot rezervno možnost lahko predlaga varno izolirano preverjevalno okolje z dovoljeno izvorno kodo in izmišljenimi testnimi podatki, brez `.env*` ali dejanskih skrivnosti. Druga možnost je uporaba rezultatov obstoječega GitHub Actions CI po poznejšem, posebej dovoljenem odprtju PR. Rezultati morajo pripadati preverjani različici sprememb; jasno se navede njihov izvor ter morebitna neizvedena preverjanja. Ta načrt sam ne dovoljuje odprtja PR ali objave sprememb.

V tem koraku teh ukazov ne izvajamo: nastaja samo načrt, preverjanja pa bi lahko ustvarila cache ali build datoteke v nasprotju z zahtevo, naj nastane samo `plan.md`. Besedilo načrta pregledamo glede skladnosti s specifikacijo; testnih rezultatov ne navajamo kot novih uspešnih preverjanj.

## 9. Uporaba obstoječih skillov

- `.agents/skills/dodaj-api-endpoint/SKILL.md`: ob implementaciji uporabimo pregled zahtev in sorodnih poti, tukaj določeno pogodbo GET, validacijo, obstoječi auth middleware, razširitev domenskega routerja in preverjanje dejanskega HTTP vedenja. Nov priklop app ni potreben. Skill ne daje dovoljenja za zaščitene spremembe; v tej fazi uporabimo samo njegova navodila za pripravo načrta.
- `.agents/skills/pisanje-testov/SKILL.md`: primere navežemo na SK1–SK4, izberemo robne primere, uporabimo node:test/node:assert in Vitest, izoliramo čas, fetch in Prisma, obnovimo mocke ter zapremo strežnike. Ločeno poročamo, kaj dokazujejo testi logike, HTTP, statičnega izrisa in ročni pregled; ne prikrivamo manjkajočih DOM ali podatkovnih integracijskih testov.

## 10. Omejitve, tveganja in uskladitev

- Ohranimo CommonJS na backendu, ES Modules na frontendu, slovenska besedila, obstoječi React Router, JWT piškotek in navaden CSS. Ni controllers/services/repositories, novih knjižnic ali spremembe arhitekture.
- Ni sprememb sheme, migracij, CI/CD, Docker ali produkcijskih nastavitev; ni seed skript, sprememb vlog, deploya ali Git objave. API je samo bralen. Predstavljanje OPEN ne zagotavlja, da konkretna ekipa izpolnjuje pogoje prijave US-04.
- Delno iskanje kraja brez novega indeksa in offset stranjenje sta primerna za predviden obseg. Morebitna kasnejša optimizacija sheme je ločena naloga; zdaj ne dodajamo indeksov.
- Bralna transakcija zagotavlja skladnost enega odziva; med zahtevki lahko novi turnirji ali spremembe statusa premaknejo strani. Potek roka po prejemu odziva se odrazi pri naslednjem nalaganju.
- Avtomatizirani testi brez prave baze ne dokazujejo PostgreSQL primerjav in izolacije; statični React izris ne dokazuje klikov ali efektov. Varno ročno preverjanje dopolni teste in se poroča posebej.
- P1–P5 in tehnični načrt so odobreni. Previsoka veljavna stran vrne prazne rezultate z ohranjeno zahtevano stranjo; frontend jo loči od iskanja brez zadetkov. Preverjanja se najprej poskusijo neposredno v dovoljenem projektnem okolju, rezervni možnosti sta predlog varnega izoliranega okolja brez skrivnosti ali rezultati obstoječega GitHub Actions CI po dovoljenem odprtju PR. Za opisano rešitev niso potrebne zaščitene spremembe.
- `tasks.md` se pripravi v naslednjem dovoljenem koraku. Izvorna koda in testi se v tej fazi ne spreminjajo.
