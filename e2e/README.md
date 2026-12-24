# Izolirano E2E okolje

Zahteve: Node.js 22, pripravljene odvisnosti v `backend/`,
`frontend/turnirHub/` in `e2e/` ter Chromium in FFmpeg za nameščeni Playwright.
Obstoječa odvisnost `@playwright/test` ostaja nespremenjena.
Pet poslovnih E2E-testov v tem koraku še ni implementiranih; `npm test`
do njihovega dodajanja pričakovano sporoči `No tests found`.

## 1. Poznejši ročni zagon PostgreSQL 16

Naslednjih ukazov infrastruktura ne izvaja samodejno. Zaženi jih šele,
ko želiš pripraviti testno okolje. Iz korena repozitorija:

```powershell
docker run --detach --rm --name turnirhub-e2e-db --publish 127.0.0.1:5440:5432 --env POSTGRES_USER=e2e --env POSTGRES_PASSWORD=e2e_local_only --env POSTGRES_DB=turnirhub_e2e --tmpfs /var/lib/postgresql/data postgres:16-alpine
docker exec turnirhub-e2e-db pg_isready -U e2e -d turnirhub_e2e
```

Počakaj na uspešen `pg_isready`. Instanca ima lasten začasen podatkovni
imenik, brez razvojnega volumna in povezave z Render/Vercel. Poverilnice
so javne izmišljene vrednosti samo za to lokalno instanco.
V GitHub Actions bo mogoče enakovreden PostgreSQL service preslikati na
port 5440 na runnerju; workflow v tem koraku ni spremenjen.

## 2. Priprava obstoječih migracij

V `e2e/` ročno izvedi:

```powershell
npm run check
npm run db:prepare
```

Drugi ukaz generira backendov Prisma Client in izvede `prisma migrate deploy`
izključno na testni bazi. Ne izvaja seeda ali ponastavljanja baze. Uporablja
začasno kopijo obstoječe sheme/migracij; izvornih datotek ne spreminja.
Prisma teče v začasnem imeniku, z eksplicitno shemo in omejenim okoljem,
zato ne nalaga projektnih `.env` datotek. CLI in generator sta iz že
nameščenih backend odvisnosti; ni uporabe `npx` ali samodejne namestitve.

Privzeti URL je `postgresql://e2e:e2e_local_only@localhost:5440/turnirhub_e2e`.
Neobvezni `E2E_DATABASE_URL` lahko spremeni samo gostitelja v `127.0.0.1`.
Drugi protokoli, gostitelji, porti, baze, računi, parametri URL in fragmenti
so zavrnjeni pred dostopom do podatkov. Običajni `DATABASE_URL` se ignorira.
Port 5440 mora pripadati zgoraj ustvarjeni namenski instanci; sam URL ne
more dokazati identitete strežnika, ki posluša na lokalnem portu.

## 3. Poznejši zagon testov

```powershell
npm test
npm run test:headed
npm run report
```

Porta 3000 in 5173 morata biti prosta. Playwright vedno zažene svoj backend
in frontend ter obstoječega strežnika ne uporabi. Backend uporablja dejanski
`backend/server.js`, namenski URL baze, testni JWT ključ in `NODE_ENV=test`.
Frontend se najprej zgradi v `e2e/.frontend-dist/`, nato se streže z Vite
preview. Namenski zaganjalnik ohrani React plugin, nastavi `configFile:false`
in `envDir:false` ter lokalni API; razvojni Vite config in `.env` se ne nalagata.
To omogoča izolacijo brez sprememb poslovne kode ali njene konfiguracije.
Pripravljenost preverjata `/api/health` in `/prijava`.
Health endpoint ne preverja baze; priprava migracij mora zato uspeti prej.

Konfiguracija: samo Chromium, en delavec, brez ponovitev, video ohranjen ob
neuspehu, screenshot samo ob neuspehu. Izhodi:

- `playwright-report/`: HTML poročilo;
- `reports/results.json`: strojno berljivo poročilo;
- `test-results/`: rezultati, videi in slike neuspelih testov.

## Podporni moduli za prihodnjih pet testov

Testi v `tests/*.test.js` bodo uvozili `{ test, expect }` iz
`../support/fixtures.cjs`. Fixture `testData` ponuja `createUser`, `createTeam`,
`createTournament`, `createRegistration` in `createMatch`; pripravi samo
predpogoje, preverjana poslovna dejanja morajo potekati prek brskalnika.
`createUser({ role: 'ORGANIZER' })` podpira tudi `PLAYER` in `ADMIN` ter vrne
testne prijavne podatke. Geslo je v bazi zapisano z bcrypt (10 rounds).
`login(page, user)` iz `support/login.cjs` izpolni dejanski prijavni obrazec.
Uporabnik mora biti pred klicem odjavljen oziroma v svežem kontekstu.

Vsaka fixture ima enolične e-poštne naslove in lastne uporabnike, ekipe ter
turnirje. Po testu v transakciji odstrani turnirje/ekipe svojih uporabnikov
(tudi ustvarjene prek UI), nato svoje uporabnike in zapre povezavo tudi ob
napaki. Ne briše celotnih tabel. Račun, ustvarjen samo prek UI registracije,
ni samodejno sledljiv fixture; odstrani se z uničenjem začasne instance.
Ob prekinitvi procesa lahko podatki ostanejo do ustavitve instance.

## Ustavitev po testiranju

```powershell
docker stop turnirhub-e2e-db
```

S tem se testni kontejner odstrani in njegovi začasni podatki izgubijo.
Razvojnega Compose okolja ti ukazi ne spreminjajo.

## Preverjanje brez baze

`npm run check` preveri sintakso, nalaganje konfiguracije in podpornih modulov,
dovoljene/zavrnjene URL-je ter odstranjevanje podedovanih nastavitev.
Ne zaganja aplikacij, brskalnika, Dockerja, migracij ali priprave podatkov
in se ne poveže z bazo. Ne dokazuje delovanja migracij ali E2E scenarijev.
