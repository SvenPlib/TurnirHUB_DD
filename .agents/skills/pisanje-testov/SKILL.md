---
name: pisanje-testov
description: Uporabi pri dodajanju, spreminjanju ali popravljanju testov za frontend oziroma backend projekta TurnirHUB_DD; zajema izbiro primerov, izolacijo, node:test, node:assert, Vitest in preverjanje rezultatov.
---

# Pisanje in vzdrževanje testov

Poti so relativne na koren repozitorija. Upoštevaj `AGENTS.md`, obseg naloge
in morebitno uporabnikovo prepoved izvajanja ukazov.

## 1. Preglej zahteve in obstoječe teste

- Preberi `README.md`, `docs/02-funkcionalnosti-in-obseg.md` ter relevantno
  uporabniško zgodbo in kriterije sprejema v `docs/05-uporabniske-zgodbe.md`.
  Preglej povezane ADR v `docs/adr/`, kadar določajo testirano vedenje.
- Preberi testirano kodo, sorodne teste in `package.json` ustreznega projekta.
  Pri novi funkcionalnosti upoštevaj pripadajoče specifikacije in načrt
  v `docs/specs/` skladno z `AGENTS.md`.
- Backend testi so v `backend/test/`: `schedule.test.js` in
  `ci-additional.test.js` preverjata razporede, slednji tudi lestvice,
  `standings.test.js` pa izračun lestvic.
- Frontend ima `frontend/turnirHub/src/api.test.js` ob modulu `api.js`;
  uporablja Vitest in prestreza `fetch` brez pravega API strežnika.
- Pri popravljanju testa ugotovi, ali je vzrok napaka testa, regresija kode
  ali dogovorjena sprememba zahtev. Pričakovanj ne prilagajaj napačnemu vedenju.

## 2. Izberi testne primere

- Vsak primer poveži s kriterijem sprejema ali konkretnim tveganjem regresije.
  Preverjaj opazno vedenje in pomembne domenske lastnosti.
- Pokrij uspešen scenarij ter relevantne neuspehe: neveljavne podatke,
  manjkajoč vir, zavrnjen dostop ali napako odvisnosti.
- Izberi smiselne robne primere: prazen seznam, en element, najmanjšo in največjo
  dovoljeno vrednost, manjkajoče polje, `null`, podvojene podatke ali izenačenje.
  Uporabi le primere, ki so pomembni za testirano funkcijo in njeno pogodbo.
- Za razporede preverjaj pare ekip, kola in proste prehode; za lestvice potrjene
  rezultate, točkovanje in razvrščanje ob izenačenju skladno s pravili.
- Za API komunikacijo preveri podatke uspešnega odziva in lastnosti napake
  `message`, `status`, `fields`, kadar so relevantne. Loči HTTP napako od
  zavrnjene omrežne zahteve in neveljavnega JSON.
- Ob popravljanju napake dodaj ali prilagodi regresijski primer, ki napako
  reproducira. Ohrani veljavne obstoječe primere in ne podvajaj istih preverjanj.

## 3. Napiši backend teste

- Datoteke poimenuj `*.test.js` in jih shrani v `backend/test/`.
  Uporabi CommonJS, `require('node:test')` in `require('node:assert')`
  oziroma obstoječo različico `require('node:assert/strict')`.
- Sledi vzorcem v sorodnih testih: pripravi vhod, pokliči funkcijo in preveri
  pričakovani rezultat. Ohrani opisna, praviloma slovenska imena testov.
- Za strukture uporabi ustrezne primerjave podatkov; izjeme preveri z
  `assert.throws`, zavrnjene Promise pa z `await assert.rejects`.
- Pri HTTP vedenju preveri status, odziv in pomembne učinke ter relevantno
  avtentikacijo, vlogo in lastništvo. Sam test pomožne funkcije ne dokazuje
  pravilnosti zaščite poti. Uporabi obstoječa sredstva brez novega ogrodja.
- Pri kritičnih transakcijskih poteh preveri tudi neuspeh sredi operacije
  in odsotnost delnih sprememb; mock sam ne dokazuje razveljavitve v pravi bazi.

## 4. Napiši frontend teste

- Datoteke `*.test.js` shrani ob testirano kodo v
  `frontend/turnirHub/src/`, skladno z vzorcem `api.test.js`.
- Uporabi ES Modules in Vitest: `describe`, `it`, `expect`, `vi` ter potrebne
  hooks uvozi iz `vitest`. Ohrani slog okoliške kode in slovenska imena testov.
- Pri testih `api()` prestrezi `fetch` z `vi.stubGlobal('fetch', vi.fn())`.
  Pripravi odziv z lastnostmi `ok`, `status` in `json`, ki jih primer potrebuje.
  Preveri tudi ustrezno metodo, telo zahtevka in `credentials: 'include'`.
- Asinhrone klice vedno počakaj; neuspehe preveri z
  `await expect(...).rejects`, kadar funkcija vrne zavrnjen Promise.
- Pred testi komponent preveri dejansko testno okolje in razpoložljive
  odvisnosti. Ne predpostavljaj nameščenih DOM orodij ali Testing Library.
  Novih testnih ogrodij ne uvajaj brez utemeljene potrebe in uskladitve obsega.

## 5. Izoliraj teste

- Vsak test naj pripravi svoje podatke in deluje neodvisno od vrstnega reda
  ali predhodnega zagona. Ne uporabljaj produkcijskih podatkov ali storitev.
- Mockaj zunanje odvisnosti na njihovi meji, kadar je to potrebno: HTTP,
  dostop do baze, čas ali naključnost. Testirane poslovne logike ne nadomesti
  z mockom, ki samo vrne pričakovani rezultat.
- Na backendu uporabi mehanizme `node:test` za mockanje, kjer so primerni;
  ročne zamenjave obnovi s cleanup hookom tudi ob padcu testa.
- Na frontendu po `vi.stubGlobal` uporabi `afterEach` in
  `vi.unstubAllGlobals()`, kot v `api.test.js`. Po potrebi obnovi tudi spies
  z `vi.restoreAllMocks()` ter pravi čas z `vi.useRealTimers()`.
- Počisti ustvarjene vire, začasne podatke in odprte strežnike. Globalnih
  mockov in spremenljivega stanja ne deli med sočasnimi testi.
- Uporabi določljive podatke, fiksen čas ali nadzorovano naključnost, kadar
  vplivajo na rezultat; ne čakaj na resnične zakasnitve.
- Integracijski test baze je dopusten le v posebej izoliranem testnem okolju.
  Če varno okolje ni pripravljeno, navedi omejitev; ne poveži se s produkcijo
  in ne izvajaj migracij ali seed skript v okviru tega postopka.

## 6. Izvedi preverjanja in poročaj

- Če uporabnik izvajanja ni prepovedal, v `backend/` izvedi `npm run lint` in
  `npm test` (`node --test`). V `frontend/turnirHub/` izvedi `npm run lint`
  in `npm test` (`vitest run`), kot zahteva `AGENTS.md`.
- Če sprememba vpliva na frontend build, izvedi še `npm run build` v
  `frontend/turnirHub/`. Koren repozitorija nima `package.json`.
- Odpravi napake, ki jih povzroči sprememba. Ne izklapljaj preverjanj,
  ne preskakuj padajočih testov in ne slabi trditev zaradi uspešnega zagona.
- Če so ukazi prepovedani ali preverjanje ni izvedljivo, ga ne predstavljaj
  kot uspešnega. Ne nameščaj odvisnosti zgolj za obhod uporabnikovih omejitev.
- Poročaj o spremenjenih testnih datotekah, pokritih scenarijih, izvedenih
  ukazih, njihovih rezultatih ter neizvedenih preverjanjih z razlogi.
  Navedi omejitve mockov in manjkajoče integracijsko ali komponentno preverjanje.

## Meje postopka

- Ne spreminjaj produkcijske baze, Prisma sheme, migracij ali CI/CD konfiguracije.
- Ne zaganjaj deploya, Docker Compose ali drugih zaščitenih operacij brez
  izrecne odobritve po `AGENTS.md`; ta skill takšne odobritve ne daje.
- Ne beri ali spreminjaj `.env` in drugih skrivnosti. Uporabi izmišljene
  testne podatke brez dejanskih poverilnic.
- Ohrani obstoječa ogrodja, module, poimenovanje in organizacijo kode.
  Produkcijske kode ne spreminjaj samo zato, da bi napačen test uspel;
  potreben popravek izvedi le v okviru uporabnikove zahteve.
