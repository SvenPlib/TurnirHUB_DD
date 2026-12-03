---
name: dodaj-api-endpoint
description: Uporabi, kadar je treba dodati ali razširiti Express REST API končno točko v projektu TurnirHUB_DD, od pregleda zahtev do implementacije, testov in poročanja.
---

# Dodajanje ali razširitev API končne točke

Vse spodnje poti so relativne na koren repozitorija. Upoštevaj `AGENTS.md`
in obseg uporabnikove zahteve.

## 1. Preglej zahteve in odločitve

- Preberi `README.md` in `docs/02-funkcionalnosti-in-obseg.md`.
- V `docs/05-uporabniske-zgodbe.md` poišči relevantno uporabniško zgodbo
  in kriterije sprejema; iz njih določi pričakovano vedenje in robne primere.
- Preberi relevantne odločitve v `docs/adr/`, zlasti ADR 0005 za JWT
  v httpOnly piškotku, ADR 0008 za kritične operacije v transakcijah
  in ADR 0004, če posegaš v sprotni izračun lestvice.
- Pri novi funkcionalnosti preglej ustrezne `docs/specs/<oznaka>-<ime>/spec.md`,
  `plan.md` in `tasks.md` ter pred implementacijo uskladi načrt z uporabnikom.
  Pred razširitvijo MVP preveri `docs/07-pregled-projekta.md` in dejansko kodo.

## 2. Preglej obstoječo implementacijo

- Preglej sorodne poti v `backend/src/routes/` in njihove priklope
  v `backend/src/app.js`. Preveri predpone, vrstni red poti in middleware.
- Preglej `backend/src/middleware/auth.js`, relevantne funkcije
  v `backend/src/lib/` in obstoječe teste v `backend/test/`.
- Po potrebi preberi `backend/prisma/schema.prisma`, da preveriš dejanska
  imena polj, relacije in omejitve; branje ne dovoljuje spreminjanja sheme.

## 3. Določi pogodbo končne točke

- Zapiši HTTP metodo in celotno angleško pot pod `/api`.
- Določi parametre poti, query parametre in telo zahtevka: tipe, obvezna
  polja, dovoljene vrednosti, omejitve in privzete vrednosti.
- Določi dostop: javna pot ali zahtevana prijava, dovoljene vloge
  in povezava uporabnika z virom, na primer kapetan ekipe ali organizator turnirja.
- Določi obliko uspešnega odziva in ustrezne HTTP statuse ter napake za
  neveljavne podatke, manjkajočo prijavo, zavrnjen dostop, neobstoječ vir
  in konflikt stanja, kjer so relevantni. Sledi sorodnim potem in kriterijem sprejema.
- Ohrani obstoječo obliko JSON napak z `error` in po potrebi `fields`;
  uporabniška sporočila naj bodo slovenska.

## 4. Implementiraj validacijo in dovoljenja

- Pred uporabo preveri tipe in vrednosti vhodnih podatkov, tudi identifikatorje,
  manjkajoča polja, prazne nize, meje števil in dovoljene prehode stanj.
  Ponovno uporabi obstoječa domenska pravila iz `backend/src/lib/`.
- Za zaščitene poti uporabi obstoječa `requireAuth` in `requireRole`, kjer
  sta potrebna. Ohrani JWT v httpOnly piškotku.
- Lastništvo oziroma povezavo z virom preveri na backendu iz prijavljenega
  uporabnika in podatkov baze; ne zaupaj uporabniškemu ID-ju ali vlogi iz zahtevka.
- Upoštevaj vidnost virov in zasebnost podatkov pri sestavljanju odziva.

## 5. Implementiraj in registriraj pot

- Razširi ustrezni domenski router v `backend/src/routes/`; nov modul dodaj
  le, če ga zahteva domena. Uporabi CommonJS (`require`, `module.exports`),
  `express.Router()`, obstoječega Prisma odjemalca in slog okoliške kode.
- Ohrani strukturo `routes`, `middleware` in `lib`; ne uvajaj novih ogrodij
  ali nepotrebnih plasti `controllers`, `services` ali `repositories`.
- Kritične povezane spremembe in preverjanja izvedi v isti Prisma transakciji
  skladno z ADR 0008. Napake obravnavaj po obstoječem vzorcu.
- Če ustvariš nov router ali potrebuješ nov priklop, dodaj `require` in
  `app.use(...)` v `backend/src/app.js` pred obstoječo obravnavo 404.
  Pri razširitvi že priklopljenega routerja dodatna registracija ni potrebna.

## 6. Dodaj ali prilagodi teste

- Teste shrani v `backend/test/*.test.js` in uporabi `node:test` ter
  `node:assert` z opisnimi, praviloma slovenskimi imeni.
- Pokrij uspešen zahtevek, neveljavne in mejne vhode, neobstoječ vir ter
  relevantne primere neprijavljenega uporabnika, napačne vloge in tujega vira.
- Preveri HTTP status, obliko odziva in pomembne učinke na podatke.
  Sami testi pomožnih funkcij ne nadomestijo preverjanja vedenja poti.
- Pri transakcijski operaciji preveri uspeh in razveljavitev ob napaki.
  Testi ne smejo spreminjati produkcijskih podatkov ali zahtevati
  neodobrenih migracij oziroma seed skript.

## 7. Preveri in poročaj

- V imeniku `backend/` izvedi `npm run lint` in `npm test`.
- Izvedi tudi druga obvezna preverjanja po `AGENTS.md`, vključno s frontend
  lint in testi ter frontend buildom, kadar sprememba vpliva nanj.
- Odpravi napake, ki jih povzroči sprememba; preverjanj ne izklapljaj ali slabi.
- Če uporabnik za konkretno nalogo prepove preverjanja, jih ne izvajaj.
- Poročaj o metodi in poti, spremembah, validaciji, dovoljenjih, dodanih testih,
  izvedenih ukazih in rezultatih. Navedi neizvedena preverjanja z razlogi.

## Omejitve

- Brez izrecne potrditve ne spreminjaj `backend/prisma/schema.prisma`,
  `backend/prisma/migrations/`, `.github/workflows/`, Dockerfile-ov,
  `docker-compose.yaml` ali konfiguracije gostovanja in produkcije.
- Če je zaščitena sprememba nujna, najprej pojasni potrebo, obseg in tveganja
  ter pridobi izrecno potrditev. Dodajanje končne točke je samo po sebi ne daje.
- Upoštevaj omejitve `AGENTS.md` glede skrivnosti, migracij, seed skript,
  Docker Compose, destruktivnih operacij in objav v zunanje sisteme.
- Omeji spremembe na zahtevano končno točko in njene potrebne teste.
