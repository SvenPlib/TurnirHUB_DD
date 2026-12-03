# US-08 – Implementacijske naloge

Izhodišči: [potrjena specifikacija](spec.md) in [odobren tehnični načrt](plan.md). Spodnje naloge so namenjene poznejši implementaciji; ob nastanku tega dokumenta ni izvedena nobena. Izvajajo se po vrstnem redu T01–T14, ob upoštevanju navedenih odvisnosti. Oznako `[ ]` spremenimo v `[x]` šele po izpolnitvi pogoja zaključka; blokirano ali neizvedeno preverjanje ostane neoznačeno z navedenim razlogom.

## Skupna pravila

- Ohranimo P1–P5: dostop za prijavljene PLAYER, ORGANIZER in ADMIN; točen koledarski datum; stanja ALL/OPEN/CLOSED; natančen šport in delni kraj brez razlikovanja velikih in malih črk ter z odstranjenimi robnimi presledki; izključitev DRAFT in CANCELLED iz splošnega seznama.
- Stran vsebuje največ 20 turnirjev. Previsoka veljavna stran vrne HTTP 200 in `tournaments: []`, ohrani zahtevani `pagination.page` ter pravilna `total` in `totalPages`. Noben del rešitve je samodejno ne prilagodi zadnji obstoječi strani.
- Uporabimo obstoječa skilla [dodaj-api-endpoint](../../../.agents/skills/dodaj-api-endpoint/SKILL.md) pri T01–T03 ter [pisanje-testov](../../../.agents/skills/pisanje-testov/SKILL.md) pri T04–T05 in T11–T14. Pred delom sledimo njunim navodilom in `AGENTS.md`; skilla ne dovoljujeta zaščitenih operacij.
- Brez novih knjižnic, sprememb Prisma sheme, migracij, CI/CD, Docker ali produkcijskih nastavitev. Brez dostopa do skrivnosti, seed skript ali sprememb vlog. Ohranimo obstoječe upravljavske in javne poti posameznega turnirja, JWT piškotek, CommonJS na backendu ter ES Modules in običajni CSS na frontendu.
- Ne dodajamo iskanja po nazivu ali funkcionalnosti zunaj US-08. `spec.md` in `plan.md` se ne spreminjata. Commit, push, odprtje PR, merge in deploy niso naloge tega seznama in zahtevajo ločen dovoljen korak.

## Backend

### T01 – Validacija in normalizacija query parametrov

- [x] T01: Pripraviti validacijo vhodnih podatkov.

- **Odvisnosti:** potrjena `spec.md` in `plan.md`.
- **Datoteke:** nova `backend/src/lib/tournamentSearch.js`; za ponovno uporabo pregledati `backend/src/lib/tournamentRules.js` brez spremembe obstoječih pravil.
- **Opis:** po skillu `dodaj-api-endpoint` obdelati samo `sport`, `location`, `date`, `registrationState` in `page`. Upoštevati privzeti ALL in stran 1, odstraniti robne presledke besedilnih filtrov, strogo preveriti koledarski datum in pozitivno varno celo število strani. Zavrniti neznane, ponovljene in nenizovne parametre ter neveljavne vrednosti z napakami za `fields`.
- **Povezava:** SK2, SK3; podpora SK1 in SK4 pri varni obravnavi vhodov.
- **Zaključeno, ko:** funkcije vrnejo normalizirane vrednosti ali določljive napake po pogodbi; neveljaven datum se ne normalizira v drug dan, prazen oziroma neveljaven `page` ni sprejet, zelo velika veljavna stran pa ni zamenjana z zadnjo stranjo. Funkcije ne dostopajo do baze ali okolijskih skrivnosti.

### T02 – Prisma pogoji, stanje prijav in podatki paginacije

- [x] T02: Pripraviti domenska pravila poizvedbe.

- **Odvisnosti:** T01.
- **Datoteke:** `backend/src/lib/tournamentSearch.js`.
- **Opis:** po skillu `dodaj-api-endpoint` sestaviti osnovni `notIn: ['DRAFT', 'CANCELLED']` in filtre z logičnim IN. Uporabiti natančen neobčutljiv šport, delni neobčutljiv kraj z dobesedno obravnavo LIKE posebnih znakov, datum ob UTC polnoči in OPEN/CLOSED po enem podanem `now`. Pripraviti konstanto 20, metapodatke strani in stabilni vrstni red `startDate ASC, id ASC`.
- **Povezava:** SK1, SK2, SK3, SK4.
- **Zaključeno, ko:** OPEN pomeni REGISTRATION_OPEN in rok strogo po `now`, CLOSED pa preostale vidne turnirje; rok natanko ob `now` je CLOSED. Polnost ne vpliva. Izračun paginacije ohrani zahtevano stran tudi pri nič zadetkih ali previsoki strani in se izogne prelivanju odmika.

### T03 – Implementacija GET /api/tournaments

- [x] T03: Povezati validacijo, Prisma in HTTP odziv.

- **Odvisnosti:** T01, T02.
- **Datoteke:** `backend/src/routes/tournaments.js`; uporaba `backend/src/lib/tournamentSearch.js`, obstoječih auth funkcij in serializacijskega vzorca brez nove registracije v `app.js`.
- **Opis:** uporabiti skill `dodaj-api-endpoint`; dodati GET `/` z `requireAuth` in dovoljenimi tremi vlogami. Z enim `now` in istim `where` izvesti `count` ter po potrebi `findMany` v bralni transakciji RepeatableRead. Pri obstoječi strani uporabiti `skip` in `take: 20`, pri previsoki oziroma nič zadetkih vrniti `[]` brez nepotrebne poizvedbe za vrstice. Vrniti dogovorjena polja turnirja, izračunani `registrationState` in `pagination`.
- **Povezava:** SK1–SK4.
- **Zaključeno, ko:** HTTP pogodba iz načrta deluje, vključno z 200 za prazen seznam, 400/401/403 in posredovanjem nepričakovanih napak v obstoječi error middleware. Pri 21 zadetkih zahteva `page=3` ohrani stran 3, total 21 in totalPages 2. DRAFT/CANCELLED nista vrnjena niti lastniku; `/mine`, `/open`, `/:id` in obstoječi upravljavski pregled niso spremenjeni.

### T04 – Enotni testi validacije in filtriranja

- [x] T04: Dodati backend teste pomožnih pravil.

- **Odvisnosti:** T01–T03.
- **Datoteke:** nova `backend/test/tournamentSearch.test.js`.
- **Opis:** uporabiti skill `pisanje-testov`, `node:test` in `node:assert/strict`. Pokriti posamezne filtre, vse pare in vse štiri skupaj, prazne vnose, robne presledke, velikost črk, LIKE posebne znake, točen datum in neveljavne dneve. Preveriti OPEN/CLOSED pred, ob in po fiksnem času ter neveljavne/ponovljene/neznane parametre in mejne številke strani.
- **Povezava:** SK1, SK2, SK3, SK4.
- **Zaključeno, ko:** testi preverjajo dejanska domenska pravila, sestavo Prisma pogojev in metapodatke za 0, 1, 20, 21 in 41 zadetkov, vključno z ohranitvijo previsoke strani. Podatki in čas so določljivi; testi ne potrebujejo baze ali pravih skrivnosti.

### T05 – HTTP testi dostopa, odziva in paginacije

- [x] T05: Dodati backend teste dejanske poti.

- **Odvisnosti:** T03, T04.
- **Datoteke:** nova `backend/test/tournaments.test.js`.
- **Opis:** po skillih `pisanje-testov` in `dodaj-api-endpoint` uporabiti dejanski Express app, cookie middleware in JWT preverjanje, vgrajeni fetch ter strežnik na `127.0.0.1` z začasnimi vrati. Pred uvozom app izolirano zamenjati Prisma modul; uporabiti samo izmišljeni testni JWT ključ. Pokriti vse tri vloge, manjkajoč/neveljaven/potekel JWT, blokiran račun, 400 in napako Prisma. Preveriti argumente poizvedb, vrstni red, filtriranje pred paginacijo in regresije sorodnih poti.
- **Povezava:** SK1–SK4.
- **Zaključeno, ko:** testi preverijo status in telo HTTP ter 0/1/20/21/41 zadetkov, stabilni dodatni ključ pri enakih datumih, previsoko in izginulo stran, pravilne total/totalPages in ohranjeni page. Prazen rezultat ni 404 ali 500. Osnutki/preklici so izključeni samo iz novega seznama; `/mine` ohranja lastne turnirje. Strežnik, module cache, mocki in testno procesno okolje se obnovijo tudi ob napaki. Omejitve dvojnikov glede pravega PostgreSQL ostanejo jasno navedene.

## Frontend

### T06 – Odjemalski zahtevki in prehodi stanja iskanja

- [x] T06: Pripraviti funkcije za filtre, URL in stran.

- **Rezultat (2026-12-01):** `tournamentSearch.js` normalizira štiri filtre, sestavi kodiran URL in kliče nespremenjeni `api()`. Nova oddaja/ponastavitev določita stran 1; navigacija ohrani uporabljene filtre. Vitest preverja tudi piškotke, napake in nespremenjeno previsoko stran; rezultati preverjanj so spodaj.

- **Odvisnosti:** T03–T05.
- **Datoteke:** nova `frontend/turnirHub/src/tournamentSearch.js`; ponovna uporaba `frontend/turnirHub/src/api.js` brez spreminjanja podpisa.
- **Opis:** normalizirati štiri filtre, z `URLSearchParams` sestaviti dogovorjene parametre in uporabiti `api()` s piškotki. Pripraviti majhne funkcije za novo iskanje, ponastavitev in menjavo strani, ki jih bo stran dejansko uporabljala. Ohraniti lastnosti napak `message`, `status` in `fields`.
- **Povezava:** SK2, SK3, SK4.
- **Zaključeno, ko:** novo iskanje in ponastavitev vedno določita stran 1, navigacija ohrani uporabljene filtre, posebni znaki so kodirani in odgovor s previsoko stranjo ne povzroči samodejne spremembe strani.

### T07 – Zaščitena stran /turnirji in navigacijska povezava

- [x] T07: Dodati dosegljivo vstopno točko pregleda.

- **Rezultat (2026-12-01):** `/turnirji` uporablja obstoječi `ProtectedRoute` za vse tri vloge; navigacija vsebuje »Turnirji«. `App.test.js` statično preverja dostop dovoljenih vlog, odsotnost obrazca pri neprijavljenem ter ohranitev organizatorjeve povezave. Dejanske preusmeritve ostajajo del T13.

- **Odvisnosti:** T06.
- **Datoteke:** nova `frontend/turnirHub/src/pages/Tournaments.jsx`, sprememba `frontend/turnirHub/src/App.jsx`; ponovna uporaba `ProtectedRoute.jsx` in auth konteksta brez sprememb.
- **Opis:** registrirati `/turnirji` za PLAYER, ORGANIZER in ADMIN ter povezavo »Turnirji« v navigaciji prijavljenih uporabnikov. Pripraviti stanje strani za obrazec, uporabljene filtre, stran, rezultat, nalaganje in napake; domače strani ne zamenjati.
- **Povezava:** SK1, podpora SK2–SK4; P1.
- **Zaključeno, ko:** vse tri vloge dosežejo pregled prek navigacije, neprijavljenega varovalo preusmeri na prijavo, obstoječe poti in organizatorjev pregled ostanejo dosegljivi po dosedanjih pravilih.

### T08 – Obrazec s štirimi filtri in ponastavitvijo

- [x] T08: Implementirati upravljanje filtrov.

- **Rezultat (2026-12-01):** Označeni vnosi Šport/Kraj/Datum začetka in select Vsa/Odprte/Zaprte, oddaja ter ponastavitev. Obrazec in uporabljeni filtri so ločeni; uporabljajo se obstoječi CSS razredi. Testi preverjajo kontrole, vrednosti in prehode logike; kliki niso dokazani s statičnim izrisom.

- **Odvisnosti:** T06, T07.
- **Datoteke:** nova `frontend/turnirHub/src/components/TournamentList.jsx`, `frontend/turnirHub/src/pages/Tournaments.jsx`; po potrebi omejeni dodatki v `frontend/turnirHub/src/index.css`.
- **Opis:** dodati označene vnose za šport, kraj, točen datum in select Vsa/Odprte/Zaprte, gumba »Išči« ter »Ponastavi filtre«. Ločiti vnos od uporabljenih filtrov; oddaja potrdi filtre. Ponastavitev počisti šport, kraj in datum ter stanje nastavi na ALL.
- **Povezava:** SK2, SK3, SK4.
- **Zaključeno, ko:** vsi štirje filtri delujejo hkrati, oddaja spremenjenih filtrov in ponastavitev začneta na strani 1, samo tipkanje še ne spremeni prikazanih rezultatov in ni dodatnega filtra naziva. Kontrole imajo ustrezne label in type.

### T09 – Pridobivanje podatkov in ločen prikaz stanj

- [x] T09: Implementirati seznam, nalaganje, napake in nič zadetkov.

- **Rezultat (2026-12-01):** Kartice uporabljajo vseh pet podatkov, `formatDate()` in izključno API `registrationState`. Cleanup efekta ignorira zastarele odgovore; rezultat je vezan na zahtevo, zato prejšnji rezultat med novim nalaganjem ni prikazan. Ločeni so 400 s polji, 403, omrežna/500 napaka in nič zadetkov. 401 preusmeri na prijavo s ciljno potjo in oznako `sessionExpired`; minimalna dopolnitev `Login.jsx` prepreči takojšnjo vrnitev zaradi zastarelega uporabnika v auth kontekstu. Auth kontekst in `ProtectedRoute` sta nespremenjena. Statični regresijski test preveri izris prijave ob tej oznaki; efekt in dejanska preusmeritev ostajata za T13.

- **Odvisnosti:** T07, T08.
- **Datoteke:** `frontend/turnirHub/src/pages/Tournaments.jsx`, `frontend/turnirHub/src/components/TournamentList.jsx`; uporaba obstoječega `formatDate()` iz `tournaments.js`.
- **Opis:** povezati API, ignorirati zastarele asinhrone odgovore in izrisati kartice s petimi zahtevanimi podatki. Stanje prijav prikazati iz API `registrationState`, brez spreminjanja skupnih statusnih oznak upravljavskega pregleda. Ločiti nalaganje, rezultat, 400 z napakami pri poljih, omrežno/500 napako, 401 in 403.
- **Povezava:** SK1, SK2, SK4; podpora SK3.
- **Zaključeno, ko:** `total=0` prikaže točno »Ni najdenih turnirjev« in ponastavitev, tudi pri prazni bazi; nalaganje ali napaka ne kažeta tega sporočila oziroma zastarelih rezultatov kot novih. 401 vodi na prijavo, 403 prikaže zavrnitev brez seznama. Ne dodajamo pollinga ali novih knjižnic.

### T10 – Navigacija in neobstoječa stran

- [x] T10: Implementirati prehode med stranmi in ločeno stanje previsoke strani.

- **Rezultat (2026-12-01):** Navigacija uporablja API metapodatke in uporabljene filtre; meje ter nalaganje preprečijo neveljavne prehode. Neobstoječa stran ohrani zahtevano številko in ponudi uporabnikov prehod na prvo stran. Pri total=0 ni navigacije »Stran 1 od 0«. Pokrito s testi zahtevkov, prehodov in izrisa.

- **Odvisnosti:** T06–T09.
- **Datoteke:** `frontend/turnirHub/src/pages/Tournaments.jsx`, `frontend/turnirHub/src/components/TournamentList.jsx`, po potrebi `frontend/turnirHub/src/tournamentSearch.js` in omejeni CSS.
- **Opis:** prikazati »Stran X od Y«, gumba »Prejšnja«/»Naslednja« ter onemogočiti neveljavne prehode in navigacijo med nalaganjem. Pri `total>0` in `page>totalPages` prikazati »Zahtevana stran ne obstaja« ter dejanje za vrnitev na stran 1 z ohranjenimi uporabljenimi filtri.
- **Povezava:** SK3, SK4; ohranjanje filtrov SK2.
- **Zaključeno, ko:** API zahtevana stran ostane nespremenjena; ni samodejnega preskoka na zadnjo ali prvo stran. Vrnitev na prvo stran sledi samo uporabnikovemu dejanju. Iskanje brez zadetkov je ločeno od neobstoječe strani, prikaza »Stran 1 od 0« ni, menjava strani ne uporabi še neoddanih sprememb obrazca.

### T11 – Frontend testi zahtevkov in stanja

- [x] T11: Dodati Vitest teste odjemalske logike.

- **Rezultat (2026-12-01):** `tournamentSearch.test.js` uporablja nadzorovan fetch in cleanup globalov. Pokriva normalizacijo, štiri kodirane filtre, datum brez pretvorbe, piškotke, ločen vnos/uporabljene filtre, prehode, ponastavitev, nič zadetkov, previsoko stran ter HTTP/omrežne napake. Testi so uspeli v varni kopiji; ne izvajajo React efektov ali klikov.

- **Odvisnosti:** T06–T10.
- **Datoteke:** nova `frontend/turnirHub/src/tournamentSearch.test.js`; vzorec iz obstoječega `api.test.js` brez nepotrebnega spreminjanja slednjega.
- **Opis:** uporabiti skill `pisanje-testov` in prestrezanje fetch. Preveriti štiri kodirane filtre, robne presledke, piškotke, prehode strani, oddajo novih filtrov in ponastavitev. Pokriti prazen odziv, previsoko stran ter omrežne in HTTP napake z ohranjenimi lastnostmi napake.
- **Povezava:** SK1–SK4, predvsem SK2–SK4.
- **Zaključeno, ko:** testi dokazujejo, da nova oddaja/ponastavitev določita stran 1, navigacija ohrani uporabljene filtre in previsoka stran ostane zahtevana. Vsak test obnovi globale, spies in čas; ne kliče pravega API. Testi pomožnih funkcij se ne predstavljajo kot dokaz delovanja klikov ali React efektov.

### T12 – Frontend testi izrisa

- [x] T12: Preveriti prikaz rezultatov in vseh uporabniških stanj.

- **Rezultat (2026-12-01):** `TournamentList.test.js` uporablja `createElement` in `renderToStaticMarkup`: pet podatkov, stanje iz API, štiri kontrole in poljske napake, 0/1/20/21/41 zadetkov, navigacijske meje, nalaganje, napake in neobstoječa stran. Dodan `App.test.js` za statični pregled poti, navigacije in regresije prijave. Brez novih knjižnic ali snapshotov; vseh 48 frontend testov (37 novih in 11 obstoječih) je uspelo v varni kopiji.

- **Odvisnosti:** T09–T11.
- **Datoteke:** nova `frontend/turnirHub/src/components/TournamentList.test.js`.
- **Opis:** po skillu `pisanje-testov` uporabiti Vitest, `React.createElement` in že razpoložljivi `react-dom/server`. Preveriti pet podatkov turnirja, oznake prijav, kontrole filtrov, prikaz strani, onemogočene gumbe, nalaganje, napake, nič zadetkov in neobstoječo stran. Brez velikih snapshotov in novih DOM knjižnic.
- **Povezava:** SK1–SK4.
- **Zaključeno, ko:** trditve preverijo konkretno vsebino izrisa, zahtevano sporočilo in ponastavitev pri `total=0` ter drugo sporočilo pri previsoki strani z obstoječimi zadetki. Statični izris ni predstavljen kot test klikov, efektov ali preusmeritev.

## Preverjanje celote

### T13 – Ročni preizkus interakcij in regresij

- [x] T13: Preveriti uporabniški potek v varnem razvojnem okolju — zaključeno za spodaj potrjeni delni ročni obseg.

- **Vir dokazila (2026-12-01):** Uporabnik je sporočil rezultate lastnega ročnega preizkusa v lokalni aplikaciji v brskalniku. Agent teh interakcij ni sam ponovil. Po izrecnem uporabnikovem navodilu za zaključevanje točke 2.5 je T13 označena kot zaključena za ta opravljeni obseg; oznaka ne pomeni preverbe vseh prvotno načrtovanih scenarijev.
- **Dejansko potrjeno:** `/turnirji` se pravilno odpre; prikažeta se objavljena turnirja **Test 1** in **Test 2**; kombinacija kraja **`mb`** in datuma **`2026-12-03`** vrne samo **Test 1**; ponastavitev filtrov ponovno prikaže oba turnirja; osnovni podatki in stanje prijav so prikazani pravilno; pri eni strani je prikazano **»Stran 1 od 1«**, gumba za navigacijo pa sta onemogočena.
- **Meje dokazila:** Uporabnik ni navedel uporabljene vloge ali preizkusa vseh treh vlog in neprijavljenega dostopa. Ročno niso potrjeni ločeni filtri športa/stanja prijav in vse njihove kombinacije, večstransko prehajanje z ohranjenimi filtri, izginula stran, nič zadetkov, potek seje in ponovna prijava, 400/403/500 oziroma omrežne napake, hitri zaporedni zahtevki ter regresija organizatorjevega pregleda. Za del teh primerov obstajajo spodaj navedeni avtomatizirani dokazi; testi logike in statičnega izrisa ne dokazujejo dejanskih klikov, efektov in preusmeritev. Mocki ne dokazujejo PostgreSQL LIKE primerjav ali izolacije prave baze; opisani lokalni preizkus ne pomeni celovitega integracijskega preizkusa baze. Agent ni zaganjal baze, Docker Compose ali migracij.

- **Odvisnosti:** T01–T12.
- **Datoteke:** preverjajo se `App.jsx`, `pages/Tournaments.jsx`, `components/TournamentList.jsx` in backend pot; status in ugotovitve se zapišejo v ta `tasks.md`, brez novega poročilnega dokumenta.
- **Opis:** po skillu `pisanje-testov` v dovoljenem okolju s testnimi odgovori in izmišljenimi uporabniki preveriti tri vloge in neprijavljen dostop, kombiniranje filtrov, ponastavitev, dejanske klike med stranmi, izginulo stran, potek seje in zaporedne zahtevke. Preveriti ohranjen organizatorjev pregled. Brez produkcijskega API, Docker Compose ali migracij.
- **Povezava:** SK1–SK4.
- **Zaključeno za točko 2.5, ko:** so po izrecnem uporabnikovem navodilu zabeleženi njegovi dejansko opravljeni uspešni preizkusi in jasno ločeni od preostalih ročno nepotrjenih scenarijev. Prvotni celotni obseg ročnega preizkusa ostaja zgoraj naveden kot načrt, ne kot trditev o izvedbi. Omejitve mockov ostajajo dokumentirane; ta zaključek ne dovoljuje zagona baze ali migracij.

### T14 – Končna preverjanja in poročilo

- [x] T14: Izvesti obvezna preverjanja končne implementacije — zaključeno z dokumentiranimi alternativami.

- **Končni rezultat (2026-12-01):** Pregledana so obstoječa dejanska dokazila: backend **45/45** testov, frontend **48/48** testov, oba linta in frontend build so uspešni po spodaj natančno opisanih neposrednih oziroma alternativnih postopkih. Štirje neposredni ukazi ostajajo blokirani z EPERM; njihovi rezultati niso preimenovani v uspeh. Po uporabnikovem navodilu je T14 zaključena na podlagi ustrezno dokumentiranih varnih alternativ, potrjene preverjene različice, obravnavanega delnega T13 in končnega pregleda skladnosti ter Git stanja.
- **Izvor in veljavnost rezultatov:** Rezultati npm preverjanj izvirajo iz predhodne implementacijske izvedbe v tem pogovoru. Pri tem dokumentacijskem zaključku niso bili ponovno zagnani in niso predstavljeni kot novi zagoni. Ponovni izračun SHA-256 manifesta osmih frontend datotek se ujema s spodaj zapisano preverjeno različico. Pregledani sta tudi trenutna backend implementacija in njena razlika glede na HEAD. V tem koraku se spreminja samo ta `tasks.md`, brez spremembe kode, testov, specifikacije ali načrta.

- **Odvisnosti:** T01–T12 in obravnavan rezultat T13; morebitna blokada T13 mora biti izrecno navedena.
- **Datoteke:** obstoječa `backend/package.json` in `frontend/turnirHub/package.json` samo za uporabo skript; relevantne implementacijske datoteke samo za odpravo napak v obsegu naloge; `tasks.md` za oznake in rezultate.
- **Opis:** po skillih `dodaj-api-endpoint` in `pisanje-testov` najprej neposredno v dovoljenem projektnem okolju poskusiti `npm run lint` in `npm test` v `backend/` ter `npm run lint`, `npm test` in `npm run build` v `frontend/turnirHub/`. Odpraviti napake, ki jih povzroči implementacija, brez slabljenja preverjanj. V tem koraku priprave seznama se noben od teh ukazov ne izvaja.
- **Povezava:** SK1–SK4 in ohranitev obstoječega vedenja.
- **Zaključeno, ko:** so dokumentirani ukazi, imeniki, preverjana različica ter uspešni rezultati vseh petih preverjanj, vključno z varnimi alternativami, ki jih uporabnik izrecno dopušča pri tem zaključku. Pri blokiranih neposrednih ukazih ostanejo navedeni natančni vzroki in ločena alternativna dokazila. Dostop do skrivnosti se ne zahteva; CI/CD in varnostne nastavitve ostanejo nespremenjene. Rezultati GitHub Actions CI niso del teh dokazil in jih pred morebitno združitvijo PR še ni mogoče šteti za opravljene.

## Evidenca izvajanja

T01–T12 so zaključene iz backend/frontend implementacijske izvedbe. Pri zaključevanju točke 2.5 sta zaključeni tudi T13 **za uporabnikov potrjeni delni ročni obseg** in T14 **z dokumentiranimi varnimi alternativami**. Vseh 14 oznak je označenih, kar ne pomeni izvedbe vseh ročnih scenarijev ali uspeha blokiranih neposrednih ukazov. V tem zaključnem koraku je spremenjen samo `tasks.md`; implementacija, testi, `spec.md`, `plan.md`, Prisma, CI/CD in produkcijske nastavitve niso spremenjeni. Nobena knjižnica ni nameščena.

### Preverjena različica in dokazila (2026-12-01)

Preverjena je končna delovna kopija v Node.js **v25.8.1**, npm **11.11.0** (CI uporablja Node.js 22; ta različica lokalno ni preverjena). SHA-256 manifesta osmih ustvarjenih/spremenjenih frontend datotek je `21bd1b3a3c4da83ce8ea4a102ebb0c2b71018d8ebad910191817eba9269c9838`. Manifest je sestavljen iz vrstic `relativna-pot:SHA256-vsebina` za `src/App.jsx`, `src/App.test.js`, `src/pages/Login.jsx`, `src/pages/Tournaments.jsx`, `src/components/TournamentList.jsx`, `src/components/TournamentList.test.js`, `src/tournamentSearch.js`, `src/tournamentSearch.test.js` v tem vrstnem redu, z LF ločili in velikimi črkami hashov posameznih datotek.

| Imenik | Ukaz | Neposredni rezultat |
| --- | --- | --- |
| `frontend/turnirHub/` | `npm run lint` | Blokirano, exit 1: ESLint `scandir` zaščitene `frontend/turnirHub/.env` vrne EPERM. |
| `frontend/turnirHub/` | `npm test` | Blokirano pred zagonom testov, exit 1: Vite samodejni `open` zaščitene `frontend/turnirHub/.env.local` vrne EPERM. |
| `frontend/turnirHub/` | `npm run build` | Blokirano pred buildom, exit 1: isti samodejni `open` `.env.local` vrne EPERM. |
| `backend/` | `npm run lint` | Blokirano, exit 1: ESLint `scandir` zaščitene `backend/.env` vrne EPERM. |
| `backend/` | `npm test` | Uspešno, exit 0: **45/45** testov. Brez prave baze. |

Varen alternativni postopek: v začasni `frontend/turnirHub/.us08-check/` so bile kopirane samo dovoljene datoteke iz `src/`, `public/`, `index.html`, `package.json`, `package-lock.json` in `eslint.config.js`. Konfiguracija Vite je bila kopirana z edino dodatno možnostjo `envDir: false`, ki izključi nalaganje okoljskih datotek. Originalna konfiguracija je nespremenjena; uporabljene so obstoječe odvisnosti iz nadrejenega `node_modules`, brez namestitve. SHA-256 primerjava je potrdila ujemanje vseh **37** kopiranih izvornih in podpornih datotek s končno delovno kopijo. Začasna kopija in njeni cache/build artefakti so po preverjanju odstranjeni. Varnostne omejitve niso bile spremenjene in dostop do skrivnosti ni bil zahtevan; vsebina okoljskih datotek ni bila prebrana.

| Alternativni imenik | Ukaz | Rezultat |
| --- | --- | --- |
| `frontend/turnirHub/.us08-check/` | `npm run lint` | Uspešno, exit 0, brez napak. |
| `frontend/turnirHub/.us08-check/` | `npm test` | Uspešno, exit 0: **48/48** testov v štirih datotekah. |
| `frontend/turnirHub/.us08-check/` | `npm run build` | Uspešno, exit 0: Vite **8.3.5**, 43 modulov, ustvarjen produkcijski `dist/` samo v začasni kopiji. |
| `backend/` | `node node_modules/eslint/bin/eslint.js "src/**/*.js" "test/**/*.js" "scripts/**/*.js" server.js eslint.config.mjs` | Uspešno, exit 0. Enaka obstoječa ESLint pravila, izrecno navedene kodne datoteke, brez pregledovanja korenskih skrivnosti. |

Uporabljen skill: [pisanje-testov](../../../.agents/skills/pisanje-testov/SKILL.md). Avtomatizirani dokazi obsegajo odjemalsko logiko, fetch pogodbo, statični React izris in obstoječe backend regresijske teste; ne dokazujejo klikov, efektov, brskalniških preusmeritev ali prave PostgreSQL integracije. Git objava, PR, commit, push, merge in deploy niso izvedeni.

### Končni pregled skladnosti in obsega za točko 2.5 (2026-12-01)

Pregledana je dejanska koda skupaj s potrjenima `spec.md` in `plan.md`. Konkretna funkcionalna napaka pri tem pregledu ni bila odkrita; funkcionalnosti niso bile spreminjane.

| Zahteva | Ugotovitev pregleda |
| --- | --- |
| P1 — dostop | GET `/api/tournaments` uporablja `requireAuth` in tri dovoljene vloge; `/turnirji` uporablja nespremenjeni `ProtectedRoute` za PLAYER/ORGANIZER/ADMIN. HTTP testi preverjajo dostop, statični frontend testi navigacijo/izris. Vseh vlog in preusmeritev uporabnik ni ročno potrdil. |
| P2 — datum | Backend strogo preveri dan in ga primerja ob UTC polnoči; frontend pošlje koledarski niz brez časovne pretvorbe in uporablja obstoječi `formatDate()`. Ročno potrjena kombinacija vsebuje datum `2026-12-03`. |
| P3 — stanje prijav | ALL/OPEN/CLOSED, rok strogo po enkrat določenem `now`, brez odvisnosti od polnosti. Frontend prikaže API `registrationState`, ne izračunava ga iz statusa ali lokalnega časa. Testi pokrivajo mejni rok. |
| P4 — šport/kraj | Normalizacija robnih presledkov, natančen neobčutljiv šport in delni neobčutljiv kraj na backendu, dobesedna obravnava LIKE posebnih znakov; frontend pošilja kodirane vrednosti prek `URLSearchParams`. Kraj `mb` skupaj z datumom je ročno potrjen; prava PostgreSQL semantika vseh posebnih znakov ni dokazana z mocki. |
| P5 — vidnost | Osnovni backend pogoj vedno izloči DRAFT/CANCELLED, tudi za organizatorja. Razlika obstoječega routerja dodaja novo pot, ne spreminja `/mine`, `/open` ali `/:id`; njihove regresije pokrivajo HTTP testi. |
| SK1–SK2 — seznam/filtri | Kartice vsebujejo vseh pet zahtevanih podatkov; na voljo so samo štirje dogovorjeni filtri, združeni na backendu. Obrazec je ločen od uporabljenih filtrov; uporabljen je obstoječi nespremenjeni `api()` s piškotki. Uporabnik je potrdil prikaz Test 1/Test 2, kombinirano filtriranje in ponastavitev. |
| SK3 — strani | Backend omeji stran na 20 in stabilno razvrsti `startDate ASC, id ASC`; count/findMany uporabljata isti filter v RepeatableRead. Previsoka stran ostane zahtevana; frontend ponudi izrecno vrnitev na prvo stran z uporabljenimi filtri. Testi pokrivajo 0/1/20/21/41 zadetkov; ročno potrjena je samo ena stran z onemogočenima gumboma. |
| SK4 in stanja napak | Pri total=0 je točno »Ni najdenih turnirjev« in ponastavitev, brez »Stran 1 od 0«. Nalaganje, 400 s polji, 403, omrežna/500 napaka in neobstoječa stran so ločeni; 401 vodi na ponovno prijavo z ohranjeno ciljno potjo. Cleanup in vezava odziva na zahtevo preprečujeta prikaz zastarelih odgovorov. Kritični izrisi in prehodi imajo teste; vsi brskalniški scenariji niso ročno potrjeni. |

Majhna razširitev glede na seznam datotek v načrtu je že dokumentirani popravek `Login.jsx` z regresijskim `App.test.js`, ki omogoči ponovno prijavo ob 401 kljub zastarelemu uporabniku v pomnilniku. Drugih dodatnih funkcionalnosti, knjižnic ali sprememb arhitekture ni.

### Git pregled in priprava za PR

- `git status --short`: implementacijske spremembe so še v delovni kopiji. Sledene spremembe so `backend/src/routes/tournaments.js`, `frontend/turnirHub/src/App.jsx` in `frontend/turnirHub/src/pages/Login.jsx`. Nove implementacijske datoteke so `backend/src/lib/tournamentSearch.js`, `backend/test/tournamentSearch.test.js`, `backend/test/tournaments.test.js`, `frontend/turnirHub/src/tournamentSearch.js`, `frontend/turnirHub/src/tournamentSearch.test.js`, `frontend/turnirHub/src/pages/Tournaments.jsx`, `frontend/turnirHub/src/components/TournamentList.jsx`, `frontend/turnirHub/src/components/TournamentList.test.js` in `frontend/turnirHub/src/App.test.js`.
- Mapa `docs/specs/001-pregled-iskanje-turnirjev/` je nesledena; zato običajni `git diff` ne pokaže njene vsebine. V tem koraku je urejen samo `tasks.md`. SHA-256 `spec.md` je pred in po zaključku `8F85B9099B85D71C2675E989F581F56BBC7FFAAF473FFEEBBF855E5453984CF9`, za `plan.md` pa `9B05FC7573B50E3550256B557C971B65BBB6CBAF67F16F3853217C0576C4716A`; zgodovinske primerjave teh dveh nesledenih dokumentov glede na HEAD ni.
- `git diff --check` ne poroča napak; tudi index nima pripravljenih sprememb. Dopolnilni `git diff --no-index --check -- /dev/null <datoteka>` ne poroča napak belin v devetih novih implementacijskih datotekah in treh dokumentih `spec.md`/`plan.md`/`tasks.md`. Pri tem no-index exit 1 označuje pričakovano razliko od prazne datoteke, ne napake belin.
- `git diff --quiet HEAD -- <zaščitene poti in nastavitve odvisnosti>` je uspešen: Prisma shema/migracije, `.github/workflows/`, Dockerfile-i, Docker Compose, morebitne Render/Vercel konfiguracije, izvorna Vite konfiguracija ter oba para `package.json`/`package-lock.json` nimajo sledenih razlik glede na HEAD. Ciljni `git status` prav tako ne pokaže novih datotek v preverjenih zaščitenih poteh. Skrivnosti niso bile brane ali primerjane po vsebini.
- Git opozarja, da ne more pregledati `private/` in `secrets/`; teh imenikov agent ni pregledoval niti spreminjal. V delovni kopiji so tudi že prisotni nesledeni `AGENTS.md`, `.agents/skills/` in `.codex/` (konfiguracija/hooki/pravila); pri pripravi PR je treba zavestno izbrati njegov obseg, ne samodejno vključiti vseh nesledenih datotek. Te datoteke v tem zaključnem koraku niso bile spreminjane.
- **Pripravljenost:** implementacija je pripravljena za odpiranje Pull Requesta z navedenimi ročnimi in okoljskimi omejitvami ter priloženimi alternativnimi dokazili. Obvezni CI lint/build/test na Node.js 22 pred združitvijo ostajajo potrebni; lokalna dokazila so na Node.js 25.8.1. PR ni odprt, nič ni dodano v index in ni izveden commit/push/merge/deploy.
