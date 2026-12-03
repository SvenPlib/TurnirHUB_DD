# US-15 – Izvoz v koledar

- Funkcionalnost: F15 – Izvoz v koledar.
- Uporabniška vloga: Igralec / Kapetan.
- Git veja: `feature/us15-izvoz-koledar`.
- Status: P1–P7 so potrjene odločitve.

## Namen

Kot igralec želim tekme svoje ekipe izvoziti v .ics datoteko, da jih uvozim v Google ali Apple koledar in ne zamudim nobene tekme.

Izvoz zajame tekme vseh ekip, katerih član je prijavljeni uporabnik. Gre za enkratni prenos trenutnega stanja, skladno z ADR 0009, ne za naročnino ali samodejno sinhronizacijo.

## Viri in obstoječe stanje

Pregled temelji na `AGENTS.md`, `README.md`, `docs/02-funkcionalnosti-in-obseg.md`, `docs/05-uporabniske-zgodbe.md`, `docs/04-arhitektura-in-tehnoloski-sklad.md`, `docs/03.1-podatkovni-model-popravki.md`, pregledu projekta ter ADR 0002 (ločen frontend in API), 0003 (Prisma), 0005 (JWT), 0008 (transakcije) in 0009 (izvoz koledarja). Dokumentacija ne pomeni dokaza implementacije; stanje je preverjeno tudi v kodi.

### Podatki

- `backend/prisma/schema.prisma`: `Match.scheduledAt` je neobvezen `DateTime?`, mapiran v stolpec `scheduled_at`. Model ne hrani trajanja, konca tekme ali ločenega časovnega pasu prizorišča.
- `Match` ima stabilen UUID, povezavo na turnir, domačo in gostujočo ekipo ter stanje. Obe ekipi sta lahko prazni, dokler nista znana zmagovalca prejšnjih krogov.
- `Tournament.location` vsebuje lokacijo. `Tournament.startDate` je datum turnirja in ni nadomestilo za čas začetka posamezne tekme.
- Članstva so v `TeamMember` s sestavljenim ključem `(teamId, userId)` in časom `joinedAt`. Model nima zgodovine končanih članstev. Kapetan je ob ustvarjanju ekipe dodan tudi kot član.
- `backend/src/routes/teams.js` že izbira uporabnikove ekipe po članstvu za `/api/teams/mine`.
- Prosti prehod je pri trenutnem izločilnem razporedu tekma prvega kroga z domačo ekipo in brez gostujoče ekipe. Prazno mesto v poznejšem krogu pomeni čakanje na zmagovalca, ne nujno prostega prehoda.

### Backend in frontend

- V `backend/src/app.js` in obstoječih poteh ni poti za izvoz koledarja ali sestavljanje ICS.
- `backend/src/routes/schedule.js` generira tekme brez nastavitve `scheduledAt`; javna preslikava razporeda tega polja tudi ne vrača. V pregledanih poteh ni funkcionalnosti za določanje časa tekme.
- `backend/src/routes/matches.js` ureja rezultate, potrjevanje in napredovanje, ne izvoza koledarja.
- Obstoječi `requireAuth` v `backend/src/middleware/auth.js` je uporaben za izvoz: uporablja JWT v httpOnly piškotku, preveri uporabnika in blokado; manjkajoča ali neveljavna seja vrne 401, blokiran račun 403.
- Frontend nima gumba za izvoz. `pages/MyTeams.jsx` prikazuje uporabnikova članstva, `pages/TeamDetail.jsx` podrobnosti ekipe, `pages/TournamentSchedule.jsx` pa razpored.
- `frontend/turnirHub/src/api.js` pošilja piškotke, vendar uspešne odgovore vedno bere kot JSON. Prenos ICS potrebuje podporo za datotečni odgovor ob ohranitvi obstoječe avtentikacije in obravnave napak. Natančna izvedba sodi v tehnični načrt.

### Izvedljivost

Za opisani obseg niso potrebne spremembe Prisma sheme ali migracije. Članstva, čas, ekipe, lokacija in identifikator tekme že obstajajo. ADR `docs/adr/0009-izvoz-koledarja-kot-ics-datoteka.md` izrecno določa enkratni izvoz z obstoječo JWT-zaščito brez spremembe modela; kot primer stabilnega UID navaja `match-<id>@turnirhub`.

Dejanske napolnjenosti baze s časi tekem ta pregled ne potrjuje: baza ni bila pregledana ali spremenjena. Običajno generirane tekme imajo čas prazen; če ni primernih tekem, API vrne HTTP 204 No Content brez datoteke.

## Funkcionalne zahteve

- FZ1: Izvoz je dovoljen PLAYER in ORGANIZER po trenutnih članstvih TeamMember; kapetan je član. ADMIN nima dostopa (403). Backend izbira tekme vseh ekip po preverjeni identiteti, brez izvoza za druge uporabnike.
- FZ2: Vsaka vključena tekma predstavlja en dogodek, tudi če je uporabnik član obeh sodelujočih ekip. Dogodek vsebuje naslov `Ekipa A vs Ekipa B` v vrstnem redu domača–gostujoča, začetek iz `scheduledAt`, lokacijo turnirja in stabilen UID, vezan na identiteto tekme. Ponovni izvoz iste tekme ohrani UID tudi ob spremembi časa ali imena ekipe.
- FZ3: Izpustijo se prosti prehodi, tekme brez scheduledAt in tekme brez znane domače ali gostujoče ekipe. Začetka se ne nadomešča z datumom turnirja.
- FZ4: Veljavna datoteka iCalendar mora omogočati uvoz v Google Calendar in Apple Calendar ter pravilno obravnavati šumnike, ločila, prelome in dolgo besedilo. scheduledAt je določen trenutek, izvožen v UTC brez predpostavke lokalnega pasu prizorišča. Konec dogodka je 60 minut po začetku, samo za izvoz, brez sprememb baze.
- FZ5: Neposreden anonimni klic izvoza vrne 401 brez koledarskih podatkov. Uporabijo se obstoječa pravila veljavnosti seje in blokade računa. Frontend napake ne sme shraniti kot navidezno uspešno `.ics` datoteko.
- FZ6: Izvoz je bralna operacija brez sprememb tekem, članstev ali drugih podatkov. Ne vsebuje gesel, žetonov ali kontaktnih podatkov članov.
- FZ7: Vključijo se pretekle in prihodnje tekme ob upoštevanju FZ3. Izključijo se CANCELLED tekme ter turnirji DRAFT in CANCELLED, brez dodatnih časovnih filtrov. Če obstaja vsaj ena primerna tekma, API vrne veljavno .ics datoteko. Če primernih tekem ni, vrne HTTP 204 No Content brez telesa. Frontend prikaže »Ni tekem z določenim časom za izvoz.«, ne ustvari in ne prenese datoteke. Napake 401, 403 in 500 ostanejo ločene od primera brez tekem. En gumb »Izvozi v koledar« na strani »Moje ekipe« izvozi tekme vseh ekip.

## Izvirni sprejemni kriteriji US-15

SK1: Prijavljen uporabnik lahko prenese .ics datoteko s tekmami vseh ekip, katerih član je.

SK2: Vsak dogodek vsebuje naslov "Ekipa A vs Ekipa B", začetek (scheduled_at), lokacijo turnirja in stabilen UID.

SK3: Tekme s prostim prehodom in tekme brez določenega časa so izpuščene.

SK4: Datoteko se lahko uspešno uvozi v Google Calendar in Apple Calendar.

SK5: Neprijavljen uporabnik izvoza ne more uporabiti (napaka 401).

## Preverljivi scenariji in robni primeri

Scenariji so zahteve za poznejše preverjanje po potrjenih P1–P7, ne že izvedeni testi.

| Primer | Priprava in preverljiv rezultat | Kriterij |
|---|---|---|
| Več ekip | Uporabnik je navaden član ekipe A in kapetan ekipe B. Obe imata časovno določene tekme; izvoz zajame tekme obeh ekip, ne samo kapetanove. | SK1 |
| Domača in gostujoča ekipa | Uporabnikova ekipa nastopa enkrat doma in enkrat v gosteh; vključeni sta obe tekmi. | SK1 |
| Tuja ekipa | Tekme, pri katerih nobena ekipa nima članstva prijavljenega uporabnika, niso vključene. Poskus vplivanja na identiteto izvoza ne razkrije tujih tekem. | SK1, SK5 |
| Podvojeno članstvo v tekmi | Uporabnik je član obeh sodelujočih ekip; tekma ustvari natanko en dogodek. | SK1, SK2 |
| Vsebina dogodka | Preveri naslov, lokacijo, UID, začetek v UTC in konec natanko 60 minut pozneje, tudi ob prehodu dneva ali leta. Baza ostane nespremenjena. | SK2 |
| Stabilnost UID | Dva izvoza iste tekme ter ponovni izvoz po spremembi časa ohranijo isti UID; različni tekmi imata različna UID. | SK2 |
| Prosti prehod | Tekma s prostim prehodom se izpusti tudi, če ji testni podatki določijo čas. | SK3 |
| Prazen čas | Tekma z obema ekipama in praznim časom se izpusti; datum začetka turnirja ne ustvari dogodka. | SK3 |
| Čakanje na zmagovalca | Tekme brez domače, gostujoče ali obeh ekip se izpustijo tudi z določenim časom in v poznejših krogih. | SK2, SK3 |
| Prazni rezultati | Upravičeni uporabnik brez ekip, ekipa brez tekem in ekipe brez časovno določenih tekem dobijo HTTP 204 No Content brez telesa. Frontend prikaže »Ni tekem z določenim časom za izvoz.«; ne ustvari Blob, object URL ali datoteke in ne sproži prenosa. Napake 401, 403 in 500 niso ta primer. | SK1, SK3 |
| Besedilo | Imena in lokacije s č, š, ž, vejico, podpičjem, poševnico nazaj, prelomi vrstic in dolgim UTF-8 besedilom po uvozu ohranijo pomen; ne nastanejo dodatni dogodki ali polja. | SK2, SK4 |
| Čas in poletni čas | Zimski in poletni začetki ter prehodi poletnega časa ohranijo isti trenutek po uvozu. Izvoz je v UTC in trajanje 60 minut. | SK2, SK4 |
| Dostop | Brez piškotka, s poteklo ali neveljavno sejo API vrne 401. Blokiran račun prejme obstoječi 403. Noben tak odgovor ne vsebuje koledarja. | SK5 |
| Članstva in vloge | PLAYER in ORGANIZER imata dostop po trenutnem članstvu, kapetan kot član. ADMIN prejme 403 tudi ob članstvu. Odstranjeno članstvo ne daje dostopa, novo trenutno članstvo zajame tudi ustrezne pretekle tekme. | SK1 |
| Prenos v UI | En gumb »Izvozi v koledar« na strani »Moje ekipe« izvozi tekme vseh ekip. ADMIN nima dostopa. Napaka prenosa ni uspešen koledar. | SK1, SK5 |
| Stanja in preteklost | Z znanima ekipama in časom se vključijo pretekle in prihodnje tekme SCHEDULED, AWAITING_CONFIRMATION, CONFIRMED in DISPUTED. Izključijo se CANCELLED tekme in turnirji DRAFT ter CANCELLED; ostala stanja turnirja niso dodatna omejitev. | SK1 |
| Dejanski uvoz | V oba testna koledarja Google Calendar in Apple Calendar uvozi isto datoteko; preveri število, naslove, lokacije, trenutke začetka, 60-minutno trajanje in odsotnost izpuščenih tekem. Zabeleži odjemalec, datum in rezultat. | SK4 |

### Preverjanje brez časov v običajnem razporedu

Poznejši avtomatizirani testi uporabijo izolirane testne podatke z izrecnim `scheduledAt`: vsaj eno veljavno tekmo, eno brez časa in prosti prehod z nastavljenim časom. Za ročni uvoz se uporabi datoteka, pridobljena skozi izvozni tok z nadzorovanimi podatki v izoliranem testnem okolju. Način priprave okolja se določi v načrtu; produkcijskih podatkov se ne spreminja. Morebitno pisanje v razvojno bazo zahteva ločeno dovoljenje po AGENTS.md.

Odgovor 204 za običajni razpored brez primernih tekem dokazuje obravnavo praznega rezultata, ne pa uspešnega izvoza dogodkov ali izpolnitve SK4. Sam sintaktični test ICS prav tako ne nadomesti dejanskega uvoza v oba zahtevana koledarja.

## Potrjene odločitve

Uporabnik je potrdil P1–P7. Izvirni sprejemni kriteriji ostajajo nespremenjeni.

- **P1 – Članstva in vloge (potrjeno):** trenutna članstva TeamMember; PLAYER in ORGANIZER kot člana ekip, kapetan kot član. ADMIN nima dostopa.
- **P2 – Časovni obseg (potrjeno):** pretekle in prihodnje tekme z določenim časom; izključene CANCELLED tekme in turnirji DRAFT ter CANCELLED. Brez dodatnih časovnih filtrov.
- **P3 – Neznana ekipa (potrjeno):** izpusti tekme brez znane domače ali gostujoče ekipe.
- **P4 – Trajanje (potrjeno):** 60 minut samo za koledarski dogodek, brez sprememb baze.
- **P5 – Časovni pas (potrjeno):** scheduledAt je že določen trenutek; izvoz v UTC, brez predpostavke lokalnega pasu prizorišča.
- **P6 – Prazen izvoz (potrjeno, posodobljeno):** vsaj ena primerna tekma pomeni veljavno .ics datoteko. Brez primernih tekem API vrne HTTP 204 No Content; frontend prikaže »Ni tekem z določenim časom za izvoz.« in ne ustvari ali prenese datoteke. Napake 401, 403 in 500 so ločene od primera brez tekem. S tem se izognemo nestandardnemu praznemu VCALENDAR ali izmišljenim dogodkom, saj RFC 5545 zahteva najmanj eno koledarsko komponento.
- **P7 – Vstopna točka (potrjeno):** en gumb »Izvozi v koledar« na strani »Moje ekipe« za tekme vseh ekip.

## Omejitve, tveganja in zunaj obsega

- Brez naročnine na koledar, javne povezave z osebnim žetonom, OAuth povezovanja z Google/Apple ali samodejne sinhronizacije. Spremembe se prenesejo šele z novim izvozom.
- Stabilen UID je zahtevan, vendar ne zagotavlja, da vsak koledarski odjemalec pri ponovnem ročnem uvozu prepreči podvojitve. To ni obljuba sinhronizacije.
- Brez določanja ali urejanja časov tekem, sprememb generiranja razporeda, implementacije US-10, obvestil, opomnikov, ponavljajočih dogodkov, izbire ekip ali dodatnih filtrov.
- Brez sprememb sheme, migracij, CI/CD, Docker ali produkcijskih nastavitev. Obstoječa avtentikacija in pravice drugih poti se ohranijo.
- Tveganja so prazni časovni podatki, ohranitev trenutka pri izvozu v UTC ter dostopnost obeh odjemalcev za ročno preverjanje. Neizveden SK4 se poroča kot nepreverjen.
- To je samo specifikacija. Tehnične podrobnosti sledijo v načrtu ob upoštevanju potrjenih P1–P7. Ta korak ne ustvarja plan.md, tasks.md, kode, testov ali PR ter ne izvaja migracij, deploya, commita, pusha ali mergea.
