# US-08 – Pregled in iskanje turnirjev

Status: specifikacija s potrjenimi odločitvami P1–P5; pripravljena za tehnično načrtovanje.

## Namen in uporabniška vloga

- Funkcionalnost: F8 – Pregled in iskanje turnirjev (razširitev obstoječega MVP).
- Primarna vloga: Igralec (PLAYER).
- Zgodba: Kot igralec želim iskati turnirje po športu, datumu, kraju in stanju prijav, da hitro najdem turnir, na katerega se lahko prijavim.
- Namen: omogočiti pregled objavljenih turnirjev, zoženje rezultatov s štirimi dokumentiranimi filtri in pregled rezultatov po straneh.

## Viri in arhitekturne omejitve

Izhodišča so `AGENTS.md`, `README.md`, F8 v `docs/02-funkcionalnosti-in-obseg.md`, US-08 v `docs/05-uporabniske-zgodbe.md`, `docs/04-arhitektura-in-tehnoloski-sklad.md`, `docs/07-pregled-projekta.md` ter podatkovni model in njegovi popravki v dokumentih 03 in 03.1. Opis seznama v `docs/06-wireframes.md` je vizualna usmeritev; ne razširja obsega US-08 s čakalno listo ali številom prijavljenih ekip.

Upoštevajo se ADR 0001 (PostgreSQL), 0002 (React in ločen REST API), 0003 (Prisma), 0005 (JWT v httpOnly piškotku). Ohranita se tudi ADR 0004 (sprotni izračun lestvice) in 0008 (transakcije pri kritičnih zapisih); US-08 ne spreminja teh operacij.

## Obstoječe stanje in vrzeli

Ugotovitve temeljijo na statičnem pregledu kode, ne na preizkusu aplikacije z bazo.

| Kriterij | Že obstaja | Manjka |
| --- | --- | --- |
| SK1 | `backend/src/routes/tournaments.js` ima zaščitena seznama `/mine` (lastni turnirji, tudi DRAFT) in `/open` (REGISTRATION_OPEN z nepoteklim rokom). `backend/src/lib/tournamentRules.js` s funkcijo `publicTournament()` vrača vse potrebne osnovne podatke. `frontend/turnirHub/src/pages/MyTournaments.jsx` prikazuje ime, šport, kraj, datum in status lastnih turnirjev. | Splošni seznam objavljenih turnirjev za igralca in ustrezen uporabniški prikaz; pot GET `/api/tournaments` ni implementirana. Organizatorjev seznam ni seznam US-08. |
| SK2 | `/open` uporablja fiksen pogoj za odprte prijave. | Parametrizirani filtri po športu, kraju, datumu in stanju prijav ter njihovo kombiniranje v API in UI; ni obrazca za te filtre. |
| SK3 | Obstoječa seznama imata razvrščanje po datumu začetka. | Omejitev največ 20 rezultatov na stran, podatki za navigacijo in prehajanje med stranmi. Poizvedbi `/mine` in `/open` nimata omejitve strani. |
| SK4 | `MyTournaments.jsx` in `frontend/turnirHub/src/pages/TeamDetail.jsx` imata obvestili za svoja prazna seznama. | Sporočilo US-08 »Ni najdenih turnirjev« in ponastavitev vseh filtrov. |

`frontend/turnirHub/src/App.jsx` nima strani za splošni pregled turnirjev; `pages/Home.jsx` prikazuje pozdrav. `TeamDetail.jsx` uporablja `/open` samo za izbor turnirja pri prijavi ekipe.

### Avtentikacija in vidnost

- `/mine` zahteva prijavljenega organizatorja; `/open` zahteva prijavo.
- GET `/api/tournaments/:id` uporablja `optionalAuth`: podrobnosti turnirjev, ki niso DRAFT, so na API dostopne tudi brez prijave. DRAFT vidi samo njegov prijavljeni organizator, drugi prejmejo 404.
- `backend/src/routes/schedule.js` omogoča anonimno branje tekem in lestvice za turnirje, ki niso DRAFT.
- Frontend pot `/turnirji/:id/razpored` je v `App.jsx` zaščitena s `components/ProtectedRoute.jsx`, ki neprijavljenega preusmeri na prijavo. Javni API zato ne pomeni že implementiranega javnega uporabniškega vmesnika.
- Pravila JWT, blokiranih računov in vlog določa `backend/src/middleware/auth.js`. Klici frontenda uporabljajo obstoječi `api()` iz `frontend/turnirHub/src/api.js`, ki pošilja piškotke in posreduje `error`, `status` ter `fields`.

### Podatkovna izvedljivost

Spremembe Prisma sheme in migracije niso potrebne. `backend/prisma/schema.prisma` že vsebuje `Tournament.name`, `sport`, `location`, `startDate` (podatkovni tip date), `status` in `registrationDeadline`. Filtriranje in stranjenje sta izvedljiva nad obstoječimi podatki s Prisma. Novo shranjeno polje za stanje prijav ni potrebno. Pomen filtrov in izključitev DRAFT ter CANCELLED določajo potrjene odločitve P2–P5.

Obstoječi testi v `backend/test/` pokrivajo razporede in lestvice; `frontend/turnirHub/src/api.test.js` prestreza fetch in preverja komunikacijski ovoj. Ti testi ne dokazujejo delovanja US-08, tudi kadar uporabljajo niz `/api/tournaments`.

## Funkcionalne zahteve

- FZ1: Prijavljen uporabnik lahko odpre pregled objavljenih turnirjev. Vsak rezultat vsebuje ime, šport, kraj, datum začetka in stanje prijav. DRAFT in CANCELLED sta izključena iz splošnega seznama za vse vloge, tudi za organizatorja teh turnirjev. Njegov obstoječi upravljavski pregled se ne spreminja.
- FZ2: Na voljo so samo filtri po športu, kraju, datumu in stanju prijav. Vsak lahko ostane prazen oziroma brez omejitve. Vsi izbrani filtri veljajo hkrati (logični IN); prazni filtri ne omejujejo rezultatov. Šport uporablja natančno, kraj pa delno ujemanje brez razlikovanja velikih in malih črk; pri obeh se odstranijo začetni in končni presledki v vnosu. Datum se natančno ujema s koledarskim datumom začetka. Stanje prijav ima možnosti »Vsa«, »Odprte« in »Zaprte«: odprte so REGISTRATION_OPEN z nepoteklim rokom, zaprte so ostali prikazani turnirji. Podrobnosti določajo potrjene odločitve P2–P4.
- FZ3: Filtriranje se upošteva pred razdelitvijo rezultatov na strani. Stran vsebuje največ 20 turnirjev; uporabnik lahko pregleda vse strani ujemajočih se rezultatov. Prehod med stranmi ohrani filtre, sprememba ali ponastavitev filtrov začne na prvi strani. Pri nespremenjenih podatkih je vrstni red stabilen tudi pri enakih datumih začetka.
- FZ4: Uspešno iskanje brez zadetkov prikaže točno besedilo »Ni najdenih turnirjev« in možnost ponastavitve filtrov. Ponastavitev počisti vse štiri filtre in ponovno prikaže prvo stran brez filtrov.
- FZ5: Nalaganje in napaka pri pridobivanju podatkov sta ločena od uspešnega praznega rezultata. Napaka se ne predstavlja kot »Ni najdenih turnirjev«.
- FZ6: Dostop do pregleda in njegovega API zahteva prijavljenega uporabnika z vlogo PLAYER, ORGANIZER ali ADMIN ter upošteva obstoječo avtentikacijo in pravila blokiranih računov. Anonimni dostop ni del US-08. Filtri ali neposreden klic API ne smejo omogočiti prikaza DRAFT ali CANCELLED v splošnem seznamu. Lastništvo in obstoječe pravice upravljanja turnirjev se ne spreminjajo.

## Izvirni sprejemni kriteriji

SK1: Seznam prikazuje samo objavljene turnirje (ne DRAFT) z imenom, športom, krajem, datumom začetka in stanjem prijav.

SK2: Filtri za šport, kraj, datum in stanje prijav se lahko kombinirajo.

SK3: Seznam je razdeljen na strani po največ 20 turnirjev.

SK4: Če noben turnir ne ustreza filtrom, sistem prikaže sporočilo "Ni najdenih turnirjev" in možnost ponastavitve filtrov.

## Preverjanje kriterijev in robni primeri

Naslednji primeri operacionalizirajo izvirne kriterije in potrjene odločitve P1–P5; ne nadomeščajo izvirnih kriterijev. Izključitev CANCELLED je potrjena dopolnitev pravila prikaza iz SK1.

- SK1: Ob mešanici vseh stanj seznam ter odgovor API ne vsebujeta DRAFT ali CANCELLED za nobeno od treh vlog, tudi ko je uporabnik njun organizator. REGISTRATION_OPEN, REGISTRATION_CLOSED, IN_PROGRESS in FINISHED se lahko prikažejo; vsi prikazani turnirji imajo vseh pet zahtevanih podatkov. Obstoječi upravljavski pregled organizatorja še vedno prikazuje njegove turnirje po dosedanjih pravilih, tudi DRAFT in CANCELLED.
- SK2: Preveri se vsak filter posebej, kombinacije parov in vseh štirih filtrov. Turnir, ki ne ustreza kateremukoli aktivnemu filtru, se ne vrne. Prazni filtri in stanje »Vsa« ne omejujejo sicer prikazanih turnirjev. Vnos športa ` nogomet ` ustreza športu `Nogomet`, ne pa `Mali nogomet`; vnos kraja ` ljubl ` ustreza lokaciji `Ljubljana`. Vnos s samimi presledki ne omejuje rezultatov. Filter datuma vrne samo turnirje z izbranim koledarskim datumom začetka, ne s sosednjima datumoma in brez premika zaradi časovnega pasu.
- SK3: Preverijo se množice z 0, 1, 20, 21 in 41 zadetki. Nobena stran ne presega 20 turnirjev; pri nespremenjenih podatkih ni podvajanja ali izpuščanja med stranmi, tudi pri enakih datumih začetka. Filtri veljajo na vseh straneh; sprememba filtra na poznejši strani začne na prvi strani.
- SK4: Kombinacija brez zadetkov prikaže zahtevano sporočilo in ponastavitev. Ponastavitev izprazni vse filtre in vrne prvo stran. Enako prazno stanje je smiselno tudi, če ni nobenega objavljenega turnirja; ponastavitev je na voljo tudi takrat.
- Preverijo se neveljaven datum (npr. 31. februar), neznana vrednost stanja prijav ter neveljavna številka strani. Neveljaven vhod ne sme povzročiti strežniške napake ali prikaza DRAFT in CANCELLED v splošnem seznamu; natančna obravnava bo določena v tehničnem načrtu.
- Preveri se stran, ki po spremembi podatkov ne obstaja več, in prepreči zamenjava tega primera s celotnim seznamom brez zadetkov.
- Stanje »Odprte« vrne samo REGISTRATION_OPEN z rokom strogo po trenutku preverjanja. Potekli rok in rok natanko ob trenutku preverjanja sodita v »Zaprte«, tudi če status ostane REGISTRATION_OPEN. REGISTRATION_CLOSED, IN_PROGRESS in FINISHED sodijo v »Zaprte«. DRAFT in CANCELLED nista vključena niti pri »Vsa« niti pri »Zaprte«. Poln turnir REGISTRATION_OPEN z nepoteklim rokom še vedno sodi v »Odprte«; prikaz ni zagotovilo, da konkretna ekipa izpolnjuje pogoje US-04.
- Preveri se uspešen dostop vseh treh prijavljenih vlog (PLAYER, ORGANIZER, ADMIN). Neprijavljenega frontend preusmeri na prijavo, API seznama pa zavrne s 401. Potekla ali neveljavna seja pri API vrne 401, blokiran uporabnik pa 403 po obstoječih pravilih. Javno branje obstoječih podrobnosti, tekem in lestvice se ne spremeni.

## Potrjene odločitve

- P1 – Dostop: pregled turnirjev je dostopen prijavljenim uporabnikom PLAYER, ORGANIZER in ADMIN. Anonimni dostop ni del US-08; javni frontend iz US-12 ostane ločen.
- P2 – Datum: filter uporablja natančno ujemanje koledarskega datuma začetka s `startDate`, brez pretvorbe v lokalni trenutek in brez datumskega razpona.
- P3 – Stanje prijav: možnosti so »Vsa«, »Odprte« in »Zaprte«. »Vsa« ne omejuje sicer prikazanih turnirjev. »Odprte« pomeni `status = REGISTRATION_OPEN` in `registrationDeadline > trenutni čas`; »Zaprte« so ostali prikazani turnirji. Potekli rok ali rok natanko ob trenutku preverjanja pomeni zaprte prijave tudi, če status še ostane REGISTRATION_OPEN. Polnost ne spreminja te kategorije, ker gre za ločen pogoj prijave iz US-04. Statusi posamezne prijave PENDING/APPROVED niso stanja prijav turnirja.
- P4 – Šport in kraj: šport uporablja natančno ujemanje, kraj pa delno ujemanje, oboje brez razlikovanja velikih in malih črk. Pri obeh filtrih se iz vnosa odstranijo odvečni začetni in končni presledki. `location` ostane prosto besedilo; ne uvajamo geokodiranja ali nove entitete.
- P5 – Vidnost splošnega seznama: izključena sta DRAFT in CANCELLED. S tem je preprečen tudi prikaz preklicanih osnutkov, saj model ne hrani zgodovine objave in dovoljuje prehod DRAFT → CANCELLED. Prikažejo se lahko REGISTRATION_OPEN, REGISTRATION_CLOSED, IN_PROGRESS in FINISHED. Obstoječi upravljavski pregled organizatorja in obstoječa pravila dostopa do posameznega turnirja se ne spreminjajo. Izključitev CANCELLED je potrjena dopolnitev prikaza ob nespremenjenem besedilu izvirnega SK1; sprememba sheme ni potrebna.

## Omejitve in zunaj obsega

- Brez iskanja po nazivu, dodatnih filtrov, uporabniško nastavljivega razvrščanja, priljubljenih turnirjev ali shranjevanja iskanj.
- Brez implementacije US-09 (čakalna lista), US-12 (javni frontend turnirja), obvestil ali dodatne statistike in števcev ekip iz wireframe opisa.
- Brez sprememb pravil prijavljanja ekip, življenjskega cikla turnirja, lastništva, vlog ali obstoječega javnega API za posamezni turnir.
- Brez sprememb Prisma sheme, migracij, CI/CD, Docker in produkcijskih nastavitev. Nove knjižnice za opisani obseg niso potrebne.
- Ta korak posodobi samo `spec.md`. `plan.md`, `tasks.md`, izvorna koda, novi testi in Pull Request sledijo šele v poznejših korakih; pred implementacijo je treba uskladiti tehnični načrt.
