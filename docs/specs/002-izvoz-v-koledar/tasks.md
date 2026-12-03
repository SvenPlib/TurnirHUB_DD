# US-15 – Izvoz v koledar: naloge

Podlaga: [potrjena specifikacija](spec.md), [odobren tehnični načrt](plan.md) in potrjene P1–P7, vključno s posodobljeno P6 (HTTP 204 brez datoteke). T01–T11 so izvedene v spodaj opisanem obsegu; T12–T13 ostajata odprti. Poti so relativne na koren projekta.

## Ročno preverjanje T12–T13 – poročilo uporabnika

Zapis temelji na uporabnikovem poročilu ob zaključevanju dokumentacije; agent teh ročnih preizkusov ni ponavljal. Okolje: lokalna razvojna baza in aplikacija; turnir »test zadnji«, tekma »Test vs test«. Datum izvedbe, brskalnik, uporabljena vloga in različice koledarskih odjemalcev niso navedeni. Datum dogodka spodaj ni datum izvedbe preizkusa.

| Preizkus | Dejansko potrjeni rezultat |
|---|---|
| Odprtje aplikacije | Aplikacija se odpre; na strani »Moje ekipe« je prikazan gumb »Izvozi v koledar«. |
| Tekme brez scheduledAt | Prikaže se točno »Ni tekem z določenim časom za izvoz.«. HTTP status in odsotnost prenosa v tem primeru nista posebej poročana. |
| Neprazen izvoz | Uporabnik je testni tekmi v lokalni razvojni bazi nastavil scheduledAt in nato prek gumba uspešno prenesel `turnirhub-tekme.ics`. HTTP status ni posebej poročan. |
| Outlook | Pravilno prepozna dogodek, naslov, datum, čas, trajanje in lokacijo. To je dodatno preverjanje združljivosti in ne nadomesti Apple Calendar. |
| Google Calendar | Uspešen uvoz prenesene datoteke: »Test vs test«, 10. 12. 2026 ob 15.00 UTC, lokacija »mb«. Ločena potrditev trajanja v Googlu ni navedena. |
| Apple Calendar | Ni preverjen: uporabnik nima dostopa do naprave oziroma aplikacije Apple. |

**T12 je delno preverjena in ostaja odprta.** Potrjeni so prikaz gumba, sporočilo pri manjkajočih časih in dejanski prenos po nastavitvi časa. Nepreverjeni oziroma posebej nepotrjeni ostajajo obe dovoljeni vlogi PLAYER/ORGANIZER, natanko en gumb, onemogočenje in ponovno omogočenje gumba med/po prenosu, ponovitev poskusa, odsotnost datoteke pri praznem izvozu, ločene napake 401/403/500 in drugi scenariji napak, zavrnitev ADMIN ter ohranitev drugih funkcij »Moje ekipe«. Manjka tudi podatek o uporabljenem brskalniku. Avtomatizirani testi teh primerov ne pomenijo opravljenega ročnega preverjanja.

**T13 je delno preverjena in ostaja odprta. SK4 je delno preverjen zaradi manjkajočega Apple Calendar.** Google Calendar je preverjen z datoteko dejanske lokalne tekme; Outlook je dodatno preverjen. Ni poročila o uvozu dvodogodkovnega vzorca T10, preverjanju števila in odsotnosti izločenih tekem, šumnikov/posebnih znakov in dolgega besedila v odjemalcih ter celotnem pregledu 60-minutnega trajanja v Google Calendar. Manjkajo podatki o datumu izvedbe in različicah odjemalcev. Zahteva po uspešnem uvozu v oba zahtevana odjemalca zato ni v celoti izpolnjena.

Funkcionalnost je pripravljena za odprtje PR za pregled z navedenimi omejitvami; T12, T13 in SK4 se ne predstavljajo kot v celoti zaključeni. Običajno generirane tekme nimajo časa; uspešen izvoz zahteva scheduledAt, določanje časa prek UI pa ni del US-15. Predhodni rezultati avtomatiziranih preverjanj spodaj ostajajo ohranjeni.

Ob tej dokumentacijski dopolnitvi sta ponovno uspela backend in frontend `npm run lint -- --ignore-pattern '**/.env*'` (izhoda 0). Backend `npm test -- --test-reporter=dot` je uspel (74 pik, izhod 0); frontend prek `startVitest('test', [], { run: true }, { envDir: false })` in ctx.close() prav tako (67 testov v šestih datotekah, izhod 0). Frontend build ni bil ponovljen, ker se spreminja samo tasks.md in sprememba ne vpliva na build. Predhodni uspešni build T11 ostaja zabeležen spodaj.

## Pregled T10–T11 in dopolnjeno stanje ročnih preverjanj

Pregled implementacije ni odkril napake, ki bi zahtevala spremembo produktne kode. Dodan je test HTTP vzorca, ki poveže izbor tekem, pravi middleware in serializacijo v eni zahtevi; ne uporablja baze. Obstoječa pričakovanja niso oslabljena. Prejšnja poročila pod tem razdelkom so zgodovinska.

| Zahteva | Dokazilo in rezultat |
|---|---|
| SK1 | `calendarExport.test.js` na backendu: obe dovoljeni vlogi, trenutna članstva, obe OR veji, brez podvojenih dogodkov in brez tujih tekem. Frontend istoimenski test preveri GET na isti endpoint s credentials include in shranjevanje prejetega Blob. Uporabnik je potrdil dejanski prenos lokalne testne tekme; celoten ročni obseg T12 ostaja odprt. |
| SK2 | `calendar.test.js`: točna polja, UID, stabilnost, UTC in 60 minut. Novi HTTP vzorec preveri tudi prejeti bajtni zapis dveh dogodkov, šumnike/ločila, dolge vrstice in prehod leta. |
| SK3 | Backend HTTP testi preverijo čas null, bye z nastavljenim časom, neznane ekipe, CANCELLED tekme in DRAFT/CANCELLED turnirje; primerni pretekli in prihodnji dogodki ostanejo vključeni. |
| SK4 | **Delno preverjen:** oblika ICS in UTF-8 sta avtomatizirano preverjeni; uporabnik je uspešno uvozil lokalno testno tekmo v Google Calendar. Outlook pravilno prepozna dogodek. Apple Calendar ni preverjen zaradi nedostopnosti naprave/aplikacije; T13 ostaja odprta. |
| SK5 | Backend vrne 401 brez seje, za neveljaven/potekel JWT in manjkajočega uporabnika. Frontend 401 ne obravnava kot prenos ali prazen rezultat. ADMIN in blokiran uporabnik prejmeta 403. |
| P1 | PLAYER/ORGANIZER, trenutna TeamMember članstva, kapetan samo kot član in zavrnitev ADMIN: preverjeno v HTTP ter statičnih testih dostopa. |
| P2–P3 | Vključena preteklost/prihodnost brez dodatnih časovnih filtrov, vse zahtevane izključitve in neznane ekipe: preverjeno v relacijskem dvojniku in kodi poizvedbe. |
| P4–P5 | Privzeto trajanje samo v ICS, brez zapisov v bazo; UTC brez lokalnega pasu prizorišča: generator in HTTP vzorec. |
| P6 | Backend 204 brez telesa/datotečnih glav in brez generatorja; odjemalec vrne false brez json/blob ali shranjevanja. Uporabnik je v aplikaciji potrdil točno sporočilo »Ni tekem z določenim časom za izvoz.«. Ostale ročne omejitve so navedene pri T12. |
| P7 | En gumb na Moje ekipe, ločena stanja, disabled in sočasni ref guard, finally obnovitev ter ohranjeni JSON klici prek nespremenjenega api.js. Statični izris preverjen; uporabnik je potrdil klik in prenos, vseh stanj gumba pa ni posebej preveril. T12 ostaja odprta. |

Pogodba med deli je usklajena: GET `/api/teams/calendar.ics`; 200 pomeni text/calendar UTF-8 in prenos, 204 pomeni informacijo brez datoteke, 401/403/500 pomenijo JSON napako in zavrnjen prenos. Testi vključujejo tudi ne-JSON in omrežne napake. Odjemalec preveri status in tip pred Blob. Rezultati testov z neodvisnimi pričakovanji, relacijskim dvojnikom in nadzorovanimi fetch/document/URL preverjajo vedenje na mejah; ne dokazujejo izvajanja Prisma v PostgreSQL, klikov v brskalniku ali združljivosti odjemalcev za uvoz. To niso opravljene T12/T13.

Varen vzorec za T13: `C:/Users/Sven/AppData/Local/Temp/turnirhub-us15-aOBsu6/turnirhub-tekme.ics`; v istem imeniku je `expected.json` s pričakovanima UID, naslovoma, lokacijama, začetkoma/koncema in ID-ji izpuščenih tekem. Ustvarjen je bil prek dejanske HTTP poti v testu z izmišljenimi podatki, brez fixture poti v aplikaciji, migracij, seeda ali dostopa do produkcije. Test preveri, da iz osmih vhodnih tekem ostaneta samo dve ter da so vrstice, UTF-8 in vsebina pravilni. Izvorni bajti odziva so shranjeni nespremenjeno. Začasni imenik lahko OS počisti; vzorec se lahko ponovno ustvari z izrecnim testnim opt-in `US15_WRITE_SAMPLE=1`, običajni testi pa ne pišejo datotek. Ponovitev je bila izvedena z Node spawnSync in test-name-pattern `^T10:`; 1/1 test je prestal. Vzorca še nihče ni uvozil v koledarski aplikaciji.

Preverjanja T11 (vsi izhodi 0):

- Backend: `npm test -- --test-reporter=tap`: 74 uspešnih, 0 neuspešnih, 0 preskočenih.
- Frontend: `startVitest('test', [], { run: true }, { envDir: false })` prek `vitest/node`, nato ctx.close(): vseh 67 testov v šestih datotekah uspešnih, brez padcev.
- Backend in frontend: vsak `npm run lint -- --ignore-pattern '**/.env*'` uspe. Ignorirane so samo zaščitene okoljske datoteke; pravila za izvorno kodo in projektna ESLint konfiguracija so nespremenjeni.
- Frontend: Vite `build({ envDir: false })` uspe (44 modulov); build ne nalaga lokalnih .env vrednosti in ni produkcijski deploy ali preverjanje produkcijske konfiguracije.
- Ciljani backend zagon `node --test test/calendar.test.js test/calendarExport.test.js`: 29/29 uspešnih.

Varni ekvivalenti vseh petih zahtevanih preverjanj so zaključeni brez odpiranja zaščitenih .env datotek ali spreminjanja varnostnih pravil. Za frontend Vite override envDir:false izključi nalaganje okoljske datoteke; vsebinsko se izvedejo celotni testi in build. T12/T13 ostajata odprti in sta delno ročno preverjeni, kot je opisano zgoraj.

Trenutno preverjanje T07–T09: testni odjemalec je najprej padel zaradi manjkajočega modula; po implementaciji prestane vseh 14 testov prenosa. Statični testi strani in dostopa so pred dodatkom gumba imeli tri pričakovane padce; po implementaciji vseh 25 ciljanih testov v calendarExport.test.js, MyTeams.test.js in App.test.js prestane. Celotni frontend ima 67 uspešnih testov v šestih datotekah, brez padcev. Ciljani `npx eslint src/calendarExport.js src/calendarExport.test.js src/pages/MyTeams.jsx src/pages/MyTeams.test.js src/App.test.js` prestane. Build prek `build({ envDir: false })` iz Vite uspe. Vitest je bil zagnan prek `startVitest('test', filtri, { run: true }, { envDir: false })` in zaprt z ctx.close(); prazni filtri pomenijo celotno zbirko. Nastavitev envDir je Vite override v četrtem argumentu: začetni poskus v tretjem argumentu ni izključil nalaganja .env in je bil blokiran, brez prebrane vsebine. Končna preverjanja ne nalagajo .env, projektna konfiguracija in varnostna pravila pa so nespremenjeni. Testi prenosa uporabljajo nadzorovane fetch/document/URL, prikaz je preverjen statično; interakcije v pravem brskalniku ostajajo za T12, dejanski uvoz za T13. T10–T13 niso izvedene ali označene; spodnja poročila T01–T06 so zgodovinska.

Trenutno preverjanje T05–T06: pred implementacijo so bili dodani štirje testi zasebnosti; od 18 HTTP testov jih je 11 pričakovano padlo s 404, sedem testov obstoječe zaščite pa je prestalo. Po implementaciji `GET /api/teams/calendar.ics` vseh 28 ciljanih testov (`node --test test/calendar.test.js test/calendarExport.test.js`) prestane, vključno z vseh osem prej neuspešnimi HTTP testi. `npx eslint src/routes/teams.js test/calendarExport.test.js` prestane. Celotni backend `npm test -- --test-reporter=tap` ima 73 uspešnih, 0 neuspešnih in 0 preskočenih testov. Obstoječa pričakovanja testov niso oslabljena: dodani so štirje primeri zasebnosti, preverjanje omejenega select in podpora query nizu v testnem HTTP pomočniku. Testi uporabljajo pomnilniški dvojnik, zato ne dokazujejo izvajanja relacijskega filtra v pravi bazi. Splošnega lintanja in frontend preverjanj zaradi že ugotovljenih omejitev zaščitenih .env poti v tem backend koraku nismo ponavljali; T11 ostaja odprta. T07–T13 niso izvedene, spec.md in plan.md sta nespremenjena.

Naslednji zapis T01–T04 je zgodovinski rezultat pred T06; spodaj opisani padci so v trenutnem stanju odpravljeni.

Preverjanje T01–T04: začetni `node --test test/calendar.test.js` je pričakovano padel z MODULE_NOT_FOUND; po T03 vseh 10 testov generatorja prestane. Skupni ciljani zagon `node --test test/calendar.test.js test/calendarExport.test.js` ima 16 uspešnih in 8 pričakovano neuspešnih testov. T04 je dokončana kot priprava testov: 6 testov zaščite prestane, 8 testov za 200/204/500 prejme 404 do implementacije endpointa v T06. Ti testi niso preskočeni ali oslabljeni; API vedenje še ni implementirano ali potrjeno. Celotni backend `npm test -- --test-reporter=dot` ima istih 8 pričakovanih padcev. Ciljani `npx eslint src/lib/calendar.js test/calendar.test.js test/calendarExport.test.js` prestane. Oba splošna ukaza `npm run lint` sta blokirana pri pregledu zaščitene .env poti; frontend `npm test` je blokiran pri samodejnem nalaganju zaščitene .env.local. Vsebine teh datotek niso bile prebrane; varnostna pravila niso spremenjena. Frontend build ni izveden, ker ta korak nanj ne vpliva. T11 s temi delnimi preverjanji ni zaključena.

Naloge se izvajajo po vrstnem redu; testi se pripravijo pred pripadajočo implementacijo. Pri testnih nalogah pred implementacijo je pričakovan neuspeh zaradi manjkajočega vedenja, ne zaradi napačnega testa. Za zaključek funkcionalnosti morajo pozneje prestati tudi ti testi. Ne dodajamo knjižnic, sprememb sheme, migracij, CI/CD ali novih funkcionalnosti. Ne beremo .env in ne spreminjamo produkcijske baze.

- [x] T01 Pripraviti osnovne teste ICS generatorja.
  **Datoteke:** `backend/test/calendar.test.js` (nova).
  **Opis:** node:test in node:assert; izmišljene tekme in fiksen čas izdelave. Preveriti VCALENDAR/VEVENT, VERSION, PRODID, DTSTAMP, naslov domača–gostujoča, lokacijo, UID `match-<uuid>@turnirhub`, UTC ter DTEND 60 minut po DTSTART. Pokriti ponovitev izvoza in spremembe časa/imena brez spremembe UID, različne UUID, prehod dneva/leta/poletnega časa, opustitev milisekund ter zavrnitev praznega seznama generatorju.
  **Zaključek:** pričakovane vrednosti so neodvisne od produkcijskega generatorja, testni podatki so določljivi in vsak navedeni primer ima trditev; začetni neuspeh je dokumentiran.
  **Povezava:** SK2, SK4; P4–P6; plan C.

- [x] T02 Pripraviti preverjanje pravilnega UTF-8/ICS zapisa.
  **Datoteke:** `backend/test/calendar.test.js`.
  **Opis:** dopolniti T01 s šumniki in večbajtnimi znaki na meji vrstice, dolgim besedilom, vejicami, podpičji, poševnico nazaj ter CRLF/CR/LF. Preveriti ubežanje TEXT, CRLF in zaključni CRLF, odsotnost BOM, največ 75 UTF-8 oktetov na fizično vrstico z nadaljevalnim presledkom, neprekinjen večbajtni znak in pravilno sestavljanje prepognjenih vrstic. Poskus vbrizga BEGIN:VEVENT ne sme ustvariti dodatne komponente.
  **Zaključek:** testi preverjajo bajtne omejitve in rekonstruirano vsebino, ne le prisotnosti nizov; pokrit je točen rob 75 oktetov in njegovo preseganje.
  **Povezava:** SK2, SK4; plan C in E. **Odvisnost:** T01.

- [x] T03 Implementirati ICS generator brez novih knjižnic.
  **Datoteke:** `backend/src/lib/calendar.js` (nova).
  **Opis:** čista CommonJS funkcija za neprazen seznam tekem in nadzorovan čas izdelave; serializacija, UTC, stabilni UID, 60-minutno trajanje, ubežanje in prepogibanje po načrtu. Neveljaven oziroma prazen vhod se zavrne; nobenih zapisov v bazo ali izmišljenih dogodkov.
  **Zaključek:** T01 in T02 prestaneta; za vsako vhodno tekmo nastane natanko en VEVENT in generator ne spreminja vhodnih podatkov.
  **Povezava:** SK2, SK4; P4–P6; plan C. **Odvisnost:** T01–T02.

- [x] T04 Pripraviti HTTP teste zaščite, izbora in odgovorov izvoza.
  **Datoteke:** `backend/test/calendarExport.test.js` (nova).
  **Opis:** lokalni Express strežnik na naključnih vratih, pravi JWT middleware z izmišljenim ključem in izoliran dvojnik Prisma. Pokriti PLAYER/ORGANIZER, ADMIN 403, brez seje/poteklo/neveljavno sejo/manjkajočega uporabnika 401 in blokiran račun 403. Pokriti pretekle/prihodnje tekme, deduplikacijo ob članstvu v obeh ekipah, vsa vključena stanja ter izločanje CANCELLED tekem, DRAFT/CANCELLED turnirjev, časa null, bye z določenim časom in neznanih ekip. Preveriti 200 z ICS in datotečnimi glavami; brez primernih tekem 204 brez telesa/datotečnih glav in brez klica generatorja. Napaka poizvedbe ali serializacije ostane JSON 500. V nobenem primeru ni zapisov v bazo.
  **Zaključek:** vsak scenarij ima določene pričakovane statuse in vsebino; vključeni so uporabnik brez ekip, ekipa brez tekem in nabor samih izločenih tekem. Dvojnik ovrednoti relevantne pogoje in ne vrača vedno vnaprej filtriranega uspeha; strežnik, moduli in testno okolje se počistijo tudi ob padcu.
  **Povezava:** SK1–SK5 (avtomatizirana podpora SK4); P1–P6; plan A, B, E. **Odvisnost:** T03.

- [x] T05 Posebej preveriti, da backend ne razkriva tujih tekem.
  **Datoteke:** `backend/test/calendarExport.test.js`.
  **Opis:** dopolniti T04 z dvema uporabnikoma in ločenimi članstvi. Preveriti domačo in gostujočo vejo, odstranitev članstva in novo trenutno članstvo tudi za pretekle tekme. Podtaknjen uporabniški/ekipni ID ali vloga v query ne sme spremeniti preverjene identitete ali omogočiti tujega izvoza. Preveriti omejen select in odsotnost e-pošte oziroma drugih kontaktov v odzivu.
  **Zaključek:** izvoz prvega uporabnika vsebuje samo vnaprej določene dovoljene UID; test bi zaznal izpust članskega filtra v katerikoli OR veji. Kapetanstvo samo ne nadomesti TeamMember, ADMIN nima dostopa niti ob članstvu.
  **Povezava:** SK1, SK5; P1; spec FZ1, FZ6; plan B. **Odvisnost:** T04.

- [x] T06 Implementirati GET `/api/teams/calendar.ics`.
  **Datoteke:** `backend/src/routes/teams.js`.
  **Opis:** statična pot pred `/:id`, z obstoječo JWT in vlogo zaščitenega routerja. Ena Prisma Match poizvedba s trenutnimi članstvi, filtri in omejenim select po načrtu; vrstni red scheduledAt/id. Neprazen izbor serializirati pred pošiljanjem 200, s text/calendar UTF-8, attachment in private/no-store. Prazen izbor zaključiti s 204 pred generatorjem. Napake posredovati obstoječi JSON obravnavi.
  **Zaključek:** T04–T05 prestaneta; pot ni zajeta kot ekipni ID in obstoječe ekipne poti ostanejo delujoče. Ni novih priklopov v app.js, sheme, migracij ali sprememb middleware.
  **Povezava:** SK1–SK5; P1–P6; plan A–C. **Odvisnost:** T03–T05.

- [x] T07 Pripraviti frontend teste prenosa in napak.
  **Datoteke:** `frontend/turnirHub/src/calendarExport.test.js` (nova).
  **Opis:** Vitest in prestrežen fetch; preveriti pot, credentials include, odgovor 200 text/calendar, Blob, ime datoteke, klik, odstranitev povezave in sprostitev object URL. Za 204 brez Content-Type in telesa ne sme biti klica json/blob, object URL ali klika. Ločeno preveriti JSON 401/403/500, ne-JSON in omrežno napako, napačen medijski tip ter napako shranjevanja; ohraniti message/status/fields, kadar obstajajo, in obnoviti vse dvojnike.
  **Zaključek:** testi razlikujejo datoteko, razločen rezultat brez tekem in napako; noben neuspeh ne sproži lažnega prenosa. Ni potrebe po novi DOM knjižnici.
  **Povezava:** SK1, SK5; P6; plan D–E. **Odvisnost:** T06.

- [x] T08 Implementirati namenski frontend prenos ICS.
  **Datoteke:** `frontend/turnirHub/src/calendarExport.js` (nova).
  **Opis:** uporabiti obstoječo API osnovo in credentials include brez branja JWT. Odgovor 204 obravnavati pred branjem telesa; samo 200 text/calendar prenesti prek Blob/object URL in začasne povezave. Napake obravnavati ločeno in zagotoviti čiščenje virov.
  **Zaključek:** T07 prestane; `api.js` ostane nespremenjen, JSON klici ekip pa še vedno uporabljajo obstoječi api().
  **Povezava:** SK1, SK5; P6; plan D. **Odvisnost:** T07.

- [x] T09 Dodati gumb na strani Moje ekipe in statične teste dostopa.
  **Datoteke:** `frontend/turnirHub/src/pages/MyTeams.jsx`, `frontend/turnirHub/src/pages/MyTeams.test.js` (nova), `frontend/turnirHub/src/App.test.js`.
  **Opis:** en gumb »Izvozi v koledar« za vse ekipe, tudi ob praznem seznamu; ločena stanja prenosa, napake in informacije. Med prenosom gumb onemogočiti, ob novem poskusu sporočila počistiti in stanje obnoviti v finally. Pri 204 prikazati točno »Ni tekem z določenim časom za izvoz.« brez prenosa. Statično preveriti en gumb in dostop PLAYER/ORGANIZER ter zavrnitev ADMIN/anonimnega uporabnika.
  **Zaključek:** statični testi prestanejo; ni izbire posamezne ekipe ali dodatnih filtrov, obstoječi obrazec in njegove napake so ohranjeni. Interakcije v brskalniku ostanejo predmet T12, ne trditev statičnih testov.
  **Povezava:** SK1, SK5; P1, P6–P7; plan D–E. **Odvisnost:** T08.

- [x] T10 Preveriti pokritost vseh sprejemnih kriterijev in pripraviti varen vzorec.
  **Datoteke:** `backend/test/calendar.test.js`, `backend/test/calendarExport.test.js`, `frontend/turnirHub/src/calendarExport.test.js`, `frontend/turnirHub/src/pages/MyTeams.test.js`, `frontend/turnirHub/src/App.test.js`; začasna `.ics` zunaj repozitorija.
  **Opis:** povezati obstoječe teste z nespremenjenimi SK1–SK5 in P1–P7 ter odpraviti ugotovljene vrzeli brez podvajanja testov. Iz dejanske HTTP izvozne poti s pomnilniškim naborom pridobiti neprazen vzorec za T13: dve primerni tekmi z UTC scheduledAt, šumniki/ločili in dolgim besedilom ter izločeni primeri. Ne dodajati fixture poti v aplikacijo ali spreminjati baze.
  **Zaključek:** vsak kriterij ima navedeno dokazilo oziroma še odprto ročno preverjanje. Vzorec vsebuje samo pričakovane dogodke. Jasno je zapisano, da dvojnik ne dokazuje izvajanja Prisma v PostgreSQL in da SK4 zahteva T13; ni neodobrene priprave baze, seeda ali migracij.
  **Povezava:** SK1–SK5; plan E. **Odvisnost:** T03, T06, T08–T09.

- [x] T11 Izvesti obvezne lint, teste in build.
  **Datoteke:** implementacijske in testne datoteke iz T03–T09; `backend/package.json` in `frontend/turnirHub/package.json` samo kot vira ukazov, brez predvidenih sprememb.
  **Opis:** v backend/ izvesti `npm run lint` in `npm test`; v frontend/turnirHub/ izvesti `npm run lint`, `npm test` in `npm run build`. Odpraviti napake spremembe brez slabitve preverjanj ali nameščanja knjižnic.
  **Zaključek:** vseh pet ukazov uspešno konča in rezultati so zabeleženi; če česa ni mogoče izvesti, naloga ostane odprta z razlogom. Ne spreminja se CI/CD.
  **Povezava:** tehnična zahteva AGENTS.md §6; plan E. **Odvisnost:** T10.

- [ ] T12 **ROČNO – preveriti uporabniški tok v brskalniku.**
  **Stanje:** delno preverjena; dejanski rezultati in preostale vrzeli so navedeni v razdelku »Ročno preverjanje T12–T13 – poročilo uporabnika«. Celotni pogoji zaključka še niso izpolnjeni.
  **Datoteke:** `frontend/turnirHub/src/pages/MyTeams.jsx`, `frontend/turnirHub/src/calendarExport.js` (predmeta pregleda); začasni testni podatki, brez novih produktnih datotek.
  **Opis:** v varnem izoliranem okolju preveriti PLAYER/ORGANIZER, en gumb, onemogočenje med prenosom in ponovno omogočenje, dejansko shranjeno datoteko pri 200 ter točno sporočilo pri 204 brez datoteke. Preveriti ponovitev poskusa, ločene napake 401/403/500, odsotnost dostopa ADMIN in ohranitev drugih funkcij Moje ekipe. Če okolje zahteva Docker Compose ali pisanje v razvojno bazo, najprej pridobiti odobritev po AGENTS.md; ne uporabljati produkcije.
  **Zaključek:** dejanski rezultati, uporabljeno okolje in brskalnik so zabeleženi. Brez izvedenega pregleda naloga ostane neopravljena; helper testi je ne nadomestijo.
  **Povezava:** SK1, SK5; P1, P6–P7; plan D–E. **Odvisnost:** T11 in varno dostopno testno okolje.

- [ ] T13 **ROČNO – uvoziti vzorec v Google Calendar in Apple Calendar.**
  **Stanje:** delno preverjena; Google Calendar uspešen za lokalno testno tekmo, Outlook dodatno preverjen, Apple Calendar nedostopen. Celotni pogoji zaključka še niso izpolnjeni; SK4 ostaja delno preverjen. Podrobnosti so v zgornjem poročilu uporabnika.
  **Datoteke:** začasni vzorec `.ics` iz T10; testni podatki v `backend/test/calendarExport.test.js` kot referenca pričakovanih dogodkov. Brez sprememb produkcijskih datotek.
  **Opis:** isto neprazno datoteko uvoziti v ločena testna koledarja obeh aplikacij. Preveriti število dogodkov, naslove, lokacije, šumnike/posebne znake, pravilne trenutke začetka in 60-minutno trajanje ter odsotnost izločenih tekem. Zabeležiti datum, odjemalec/različico in rezultate za vsako aplikacijo. Prazne datoteke se ne ustvarja; 204 je preverjen v T04, T07 in T12.
  **Zaključek:** oba dejanska uvoza uspešno preverjena. Dostop do računov/odjemalcev je predpogoj; uvoz izvede uporabnik ali agent po izrecnem dovoljenju za zunanja računa. Nedostopen Apple/Google odjemalec pomeni odprto nalogo in delno nepreverjen SK4, ne avtomatičnega uspeha.
  **Povezava:** SK4 in preverjanje SK2; P4–P5; plan E. **Odvisnost:** T10–T11 in dostop do obeh koledarskih aplikacij.

Naloge ne vključujejo commita, pusha, mergea ali deploya. Ta dokument sam ne dovoljuje zaščitenih operacij. Trenutni dokumentacijski korak beleži uporabnikove delne ročne rezultate T12–T13; implementacija, spec.md in plan.md ostanejo nespremenjeni.
