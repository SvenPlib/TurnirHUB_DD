# Navodila za agente – TurnirHUB_DD

## 1. Pregled projekta in tehnologij

TurnirHUB je platforma za organizacijo amaterskih športnih turnirjev.
MVP obsega registracijo in prijavo, upravljanje turnirjev in ekip, prijave ekip,
generiranje razporedov, potrjevanje rezultatov ter lestvice in napredovanje.

- Frontend: React, Vite, React Router; JavaScript, JSX in običajen CSS.
- Backend: Node.js, Express REST API, Prisma ORM in PostgreSQL.
- Avtentikacija: JWT v httpOnly piškotku, bcrypt, preverjanje vlog in lastništva.
- Lokalno okolje: Docker Compose; CI in Docker uporabljata Node.js 22.
- Frontend in backend sta ločena npm projekta s svojima `package-lock.json`.

## 2. Struktura in odgovornosti

| Pot                                                            | Odgovornost                                           |
| -------------------------------------------------------------- | ----------------------------------------------------- |
| `backend/server.js`                                            | Zagon HTTP strežnika                                  |
| `backend/src/app.js`                                           | Express, middleware in registracija poti              |
| `backend/src/routes/`                                          | HTTP poti, validacija in poslovna logika po domenah   |
| `backend/src/middleware/`                                      | Avtentikacija in dovoljenja                           |
| `backend/src/lib/`                                             | Prisma odjemalec, JWT, pravila, razporedi in lestvice |
| `backend/prisma/`                                              | Podatkovna shema in migracije                         |
| `backend/test/`                                                | Enotni testi backenda                                 |
| `backend/scripts/`                                             | Demo podatki in dodeljevanje uporabniških vlog        |
| `frontend/turnirHub/src/pages/`                                | Strani aplikacije                                     |
| `frontend/turnirHub/src/components/`                           | Ponovno uporabne komponente in zaščita poti           |
| `frontend/turnirHub/src/auth/`                                 | Avtentikacijski kontekst, Provider in hook            |
| `frontend/turnirHub/src/api.js`                                | Skupna funkcija za HTTP zahtevke                      |
| `frontend/turnirHub/src/assets/`, `frontend/turnirHub/public/` | Viri frontenda                                        |
| `docs/` in `docs/adr/`                                         | Zahteve, model, arhitektura, MVP, wireframes, ADR     |
| `docs/specs/`                                                  | Specifikacije, načrti in naloge novih funkcionalnosti |
| `.agents/skills/`                                              | Ponovljivi agentni postopki (skills)                  |
| `.github/workflows/`                                           | Obstoječi CI/CD postopek                              |
| `scripts/create-issues.sh`                                     | Ustvarjanje GitHub issues in oznak                    |

## 3. Ukazi in delovni imeniki

Ukaze izvajaj v ustreznem imeniku; koren repozitorija nima `package.json`.

| Namen                 | Frontend: `frontend/turnirHub/` | Backend: `backend/`                        |
| --------------------- | ------------------------------- | ------------------------------------------ |
| Namestitev odvisnosti | `npm ci`                        | `npm ci`                                   |
| Lokalni razvoj        | `npm run dev` (Vite)            | `npm run dev` (Node watch)                 |
| Običajni zagon        | Ni skripte `start`              | `npm start`                                |
| Lint                  | `npm run lint`                  | `npm run lint`                             |
| Build                 | `npm run build`                 | Ni skripte `build`                         |
| Testi                 | `npm test` (Vitest)             | `npm test` (`node --test`)                 |
| Pokritost             | `npm run test:coverage`         | `node --test --experimental-test-coverage` |
| Predogled builda      | `npm run preview`               | Ni ustrezne skripte                        |

Frontend build ustvari `frontend/turnirHub/dist/`.
Backend CI priprava uporablja `npx prisma generate` in `node --check server.js`;
preverjanje sintakse zajame samo `server.js` in ni samostojen backend build.
Neposredni zagon potrebuje pravilne okoljske spremenljivke; backend korenske
`.env` ne nalaga samodejno. Ukaz `npm ci` ni potreben, če so odvisnosti že pripravljene.

Dokumentirani lokalni zagon iz korena je `docker compose up --build`.
**Pred zagonom zahtevaj izrecno potrditev:** storitev `api` ob zagonu izvede
`npx prisma generate`, `npx prisma migrate deploy` in `npm run dev`.
Storitve: `web` (5173), `api` (3000), `db` (5432); zdravje API-ja: `/api/health`.

## 4. Obvezno branje pred spremembami

- `README.md`: lokalni zagon, ukazi in CI/CD; preberi pred delom na projektu.
- `docs/02-funkcionalnosti-in-obseg.md`: MVP in meje obsega.
- `docs/05-uporabniske-zgodbe.md`: pred spremembo preberi relevantne US in kriterije sprejema.
- `docs/adr/*.md`: pred posegom preberi arhitekturne odločitve, povezane z nalogo.
- `docs/04-arhitektura-in-tehnoloski-sklad.md`: pred spremembo arhitekture ali integracij.
- `docs/03-podatkovni-model.md`, `docs/03.1-podatkovni-model-popravki.md`:
  pred spremembo podatkovnih modelov; upoštevaj popravke po implementaciji.
- `backend/prisma/schema.prisma`: veljavni podatkovni model; branje je dovoljeno.
- `docs/07-pregled-projekta.md`: pred razširitvijo MVP preveri dejansko implementacijo.
- `docs/specs/<oznaka>-<ime>/`: pri novi funkcionalnosti upoštevaj `spec.md`,
  nato `plan.md` in `tasks.md`; pred implementacijo uskladi načrt z uporabnikom.

Dokumentacija opisuje tudi načrtovane funkcije; njihovo implementacijo preveri v kodi.
Ohrani ADR o sprotnem izračunu lestvice, JWT v piškotku in transakcijah.
Omemba Tailwinda v dokumentaciji ne pomeni, da je dejansko nameščen.

## 5. Konvencije kode, poimenovanja in testov

- Backend uporablja CommonJS (`require`, `module.exports`), frontend ES Modules
  (`import`, `export`); ne spreminjaj sistema modulov brez razloga.
- Ohrani obstoječo strukturo `routes`, `middleware` in `lib`; ne dodajaj
  nepotrebnih plasti `controllers`, `services` ali `repositories`.
- React uporablja funkcijske komponente, hooks, Context in React Router.
- Komponente in strani: PascalCase in `.jsx`; funkcije in spremenljivke: camelCase.
- Konstante in vrednosti enum: UPPER_SNAKE_CASE.
- Prisma modeli: PascalCase; polja: camelCase; SQL imena: snake_case z mapiranji.
- API poti: angleške pod `/api`; frontend poti in uporabniška besedila: slovenska.
- Ohrani slog okoliške kode in običajni zamik dveh presledkov;
  ne uvajaj množičnega preoblikovanja narekovajev ali podpičij.
- Za frontend API klice uporabi obstoječo funkcijo `api()` s
  `credentials: "include"`; ohrani obstoječo obravnavo `error`, `status`, `fields`.
- Avtorizacijo, vloge in lastništvo preverjaj na backendu, ne le v UI.
- Testi: `*.test.js`, opisna (večinoma slovenska) imena.
- Backend testi: `backend/test/`, `node:test`, `node:assert`.
- Frontend testi: ob kodi v `src/`, Vitest; obstoječi `api.test.js` prestreza fetch.
- Ob spremembi vedenja dodaj teste, tudi za robne primere; trenutni testi
  večinoma pokrivajo razporede, lestvice in funkcijo `api()`.

## 6. Obvezna preverjanja pred zaključkom

Pred zaključkom sprememb sam izvedi:

1. V `backend/`: `npm run lint` in `npm test`.
2. V `frontend/turnirHub/`: `npm run lint` in `npm test`.
3. Če sprememba vpliva na frontend build: `npm run build` v frontend imeniku.

Odpravi napake, ki jih povzroči sprememba; preverjanj ne izklapljaj ali slabi.
Ohrani CI/CD in obvezna preverjanja `lint`, `build` in `test` na PR.
Poročaj o izvedenih ukazih in rezultatih ter neizvedenih preverjanjih z razlogom.
Če uporabnik za konkretno nalogo prepove izvajanje ukazov, upoštevaj prepoved
in ne predstavljaj neizvedenih preverjanj kot uspešnih.

## 7. Varnostne omejitve in zahtevane potrditve

Brez uporabnikove izrecne potrditve:

- Ne spreminjaj `backend/prisma/schema.prisma` ali `backend/prisma/migrations/`.
- Ne spreminjaj `.github/workflows/`, Dockerfile-ov, `docker-compose.yaml`,
  konfiguracije Render/Vercel ali produkcijskih nastavitev.
- Ne beri, izpisuj ali spreminjaj `.env` datotek, gesel, tokenov in zasebnih
  ključev; ne vključuj jih v odgovore, dnevnike, teste ali Git.
- Ne izvajaj migracij, seed skript, deploya, brisanja podatkov, `git push --force`
  ali drugih destruktivnih ukazov; ne zaganjaj Docker Compose brez odobritve.
- Ne izvajaj skript za spreminjanje vlog ali ustvarjanje GitHub issues in oznak.
- Ne izvajaj `git push`, združevanja PR-jev ali objave sprememb v zunanje
  sisteme brez izrecne potrditve uporabnika.

Omeji spremembe na nalogo. Za poseg v zaščitene datoteke ali nevarne operacije
najprej pojasni potrebo, obseg in tveganja ter pridobi izrecno potrditev.
