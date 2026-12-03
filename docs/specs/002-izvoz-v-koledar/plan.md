# US-15 – Izvoz v koledar: tehnični načrt

Status: načrt za pregled pred implementacijo. Vir zahtev je potrjeni `spec.md`, vključno s P1–P7 in nespremenjenimi SK1–SK5. Ta korak ustvari samo ta dokument.

## A. Arhitektura in pogodba API

Predvidena pot: **GET `/api/teams/calendar.ics`**. Doda se v obstoječi router `backend/src/routes/teams.js` pred `GET /:id`, da statičnega imena ne prevzame dinamična pot. Router je že priklopljen v `app.js`; nove registracije ni treba dodati.

Obstoječi `router.use(requireAuth, requireRole('PLAYER', 'ORGANIZER'))` zaščiti tudi izvoz. Identiteta izvira iz preverjenega JWT v httpOnly piškotku; uporabniški ID, ekipni ID ali vloga iz zahtevka se ne uporabljajo. ADMIN prejme 403, anonimna ali neveljavna seja 401, blokiran račun obstoječi 403. Kapetan nima dodatnih izvoznih pravic: šteje trenutno članstvo TeamMember. Upravičeni uporabnik brez ekip prejme HTTP 204 No Content po P6.

Zahtevek nima parametrov poti, telesa ali podprtih filtrov. Query parametri ne smejo spreminjati identitete ali izbora tekem. Vsaj ena primerna tekma pomeni odgovor 200, `Content-Type: text/calendar; charset=utf-8`, `Content-Disposition: attachment; filename="turnirhub-tekme.ics"` in `Cache-Control: private, no-store`. Telo je ICS, ne JSON. Prazen izbor vrne HTTP 204 No Content brez telesa, brez Content-Type text/calendar in brez Content-Disposition attachment; Cache-Control ostane private, no-store. Ob praznem izboru se ICS ne generira. Ob napaki poizvedbe ali serializacije se pred pošiljanjem datoteke pokliče obstoječa obravnava napak in vrne JSON `{ error }`; napake 401, 403 in 500 ostanejo ločene od odgovora 204. Celotna vsebina se sestavi pred pošiljanjem odziva.

Ohranijo se Express routes/lib, CommonJS backend, ES Modules frontend, obstoječi Prisma odjemalec in React funkcijske komponente. Ni novih controllers/services/repositories, avtentikacijskih mehanizmov ali sprememb CORS. Izvoz je ena bralna poizvedba, zato transakcija za povezane spremembe iz ADR 0008 ni potrebna.

### Predvidene datoteke za poznejšo implementacijo

| Datoteka | Poseg |
|---|---|
| `backend/src/routes/teams.js` | Dodati zaščiteno statično pot, poizvedbo in odziv. |
| `backend/src/lib/calendar.js` | Nov čist generator ICS: ubežanje, UTC, trajanje in prepogibanje vrstic. |
| `backend/test/calendar.test.js` | Novi enotni testi generatorja. |
| `backend/test/calendarExport.test.js` | Novi HTTP testi poti, prijave, izbora in napak z izoliranim dvojnikom Prisma. |
| `frontend/turnirHub/src/calendarExport.js` | Nov namenski odjemalec za prenos datoteke in funkcija za shranjevanje Blob. |
| `frontend/turnirHub/src/pages/MyTeams.jsx` | En gumb, stanje prenosa in ločeno sporočilo napake. |
| `frontend/turnirHub/src/calendarExport.test.js` | Novi Vitest testi fetch, napak in prenosa z nadzorovanimi brskalniškimi API. |
| `frontend/turnirHub/src/pages/MyTeams.test.js` | Novi testi statičnega prikaza gumba; omejitev interakcijskih testov opisana spodaj. |
| `frontend/turnirHub/src/App.test.js` | Razširiti obstoječe statične teste dostopa do `/ekipe` za PLAYER, ORGANIZER in ADMIN. |

`app.js`, middleware, shema, migracije, `api.js`, package datoteke in CI/CD predvidoma ostanejo nespremenjeni. Ne spreminja se razporeda ali API za vnos časov.

## B. Izbor tekem s Prisma

Uporabi se en `prisma.match.findMany` z naslednjimi pogoji:

- `scheduledAt: { not: null }`;
- `homeTeamId: { not: null }` in `awayTeamId: { not: null }`;
- `status: { not: 'CANCELLED' }`;
- `tournament: { is: { status: { notIn: ['DRAFT', 'CANCELLED'] } } }`;
- `OR` med relacijama `homeTeam` in `awayTeam`: vsaka veja preveri `is: { members: { some: { userId: req.user.id } } }`.

Ta relacijski filter preveri trenutna članstva v isti poizvedbi. Ni dodatnega filtra po datumu, joinedAt, kapetanstvu ali statusu prijave ekipe. Vključene so pretekle in prihodnje tekme; potrjene in sporne tekme niso izključene. Poznejše tekme z neznano ekipo in prosti prehodi odpadejo že zaradi obeh obveznih ekip, tudi če imajo testno določen čas.

Uporabi se omejen `select`: `id`, `scheduledAt`, `homeTeam.name`, `awayTeam.name` in `tournament.location`. Ne nalagamo članov, e-pošte ali poverilnic. Stabilni vrstni red: `scheduledAt asc`, nato `id asc`. Poizvedba na Match z OR vrne vsako tekmo enkrat tudi ob članstvu v obeh ekipah; seznamov domačih in gostujočih tekem ne združujemo. Dodatna deduplikacijska poizvedba ni potrebna. Pri nepričakovano neveljavnih podatkih generator sproži napako, ne tihega praznega uspeha.

## C. Generiranje ICS

Uporabi se majhen lasten generator brez nove knjižnice: omejen obseg enkratnih dogodkov v UTC ne potrebuje ponavljanj, lokalnih časovnih pasov ali vabil. Standardna podlaga je [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545), zlasti razdelki 3.1, 3.3.11, 3.4 in 3.6.1. Knjižnice se ne namešča. Ob prihodnji razširitvi na ponavljanja ali časovne pasove se odločitev ponovno oceni.

Generator sprejme neprazen seznam izbranih tekem in čas izdelave, ki je v testih izrecno določen. Koledar vsebuje BEGIN/END VCALENDAR, VERSION 2.0 in stalen PRODID, npr. `-//TurnirHUB//Calendar Export//SL`. Za vsako tekmo nastane natanko en VEVENT z UID, DTSTAMP, DTSTART, DTEND, SUMMARY in LOCATION. METHOD, ATTENDEE, ORGANIZER in alarmi se ne dodajajo.

- UID: `match-<uuid>@turnirhub`, skladno z ADR 0009. Ni vezan na čas prenosa, ime, trenutnega uporabnika ali vrstni red. Različni uporabniki za isto tekmo dobijo isti UID.
- DTSTAMP: trenutek izdelave v UTC; ni del UID.
- DTSTART: `scheduledAt` kot UTC v obliki `YYYYMMDDTHHMMSSZ`, brez ločil in milisekund. Model lahko hrani milisekunde; iCalendar DATE-TIME jih ne izraža, zato se pri izvozu opusti del sekunde. Ne uvajamo lokalnega pasu ali VTIMEZONE za dogodke.
- DTEND: začetni trenutek + 3.600.000 ms, v istem UTC zapisu. Baza se ne spreminja. Prehod polnoči, leta ali poletnega časa ne spremeni 60-minutnega intervala.
- SUMMARY: domača ekipa + ` vs ` + gostujoča ekipa. LOCATION: lokacija turnirja.
- TEXT vrednosti: najprej ubežati poševnico nazaj kot `\\`, normalizirati CRLF/CR/LF v ubežan `\n`, vejico v `\,` in podpičje v `\;`. Dvopičja v TEXT se ne ubeža. Surov prelom iz uporabniškega besedila ne sme ustvariti nove lastnosti ali komponente.
- Serializacija uporablja UTF-8 brez BOM in CRLF med fizičnimi vrsticami ter na koncu datoteke. Po ubežanju se logične vrstice prepognejo na največ 75 UTF-8 oktetov; nadaljevanje se začne z enim presledkom, ki šteje v omejitev. Iteriranje po Unicode kodnih točkah in `Buffer.byteLength` prepreči prelom večbajtnega znaka. Unfolding odstrani samo CRLF in začetni nadaljevalni presledek.

### Prazen rezultat: potrjena odločitev P6

Če poizvedba ne vrne primernih tekem, pot pred klicem generatorja zaključi odgovor s HTTP 204 No Content brez telesa. Generator je namenjen nepraznim seznamom; neposreden klic s praznim seznamom naj zavrne vhod in ne izdela praznega VCALENDAR. Ne dodaja se izmišljenih dogodkov ali drugih komponent. Razlog je zahteva RFC 5545 po najmanj eni koledarski komponenti. Frontend prikaže »Ni tekem z določenim časom za izvoz.« brez ustvarjanja ali prenosa datoteke. To ni napaka 401, 403 ali 500.

## D. Frontend in prenos

`MyTeams.jsx` dobi en gumb »Izvozi v koledar«, dosegljiv tudi pri praznem seznamu ekip za upravičeni vlogi. Obstoječa zaščita `/ekipe` že omejuje stran na PLAYER/ORGANIZER; backend ostane odločilen za dostop. Med prenosom je gumb onemogočen. Uporabijo se ločena stanja `exporting`, `exportError` in informativno sporočilo za odgovor 204; ob novem poskusu se prejšnji sporočili počistita, brez spremembe napak obrazca za ustvarjanje ekipe.

Namenski `calendarExport.js` izvede fetch na isto API osnovo kot `api.js` (`VITE_API_URL` ali obstoječi localhost fallback), z `credentials: 'include'` in Accept text/calendar. Izjema od JSON ovoja je omejena na datoteko: `api.js` ostane nespremenjen, obstoječi klici ekip pa ga še vedno uporabljajo. JWT se ne bere in ne dodaja v URL ali localStorage.

Najprej preveri `response.status === 204`: vrne razločen rezultat brez tekem (npr. null), brez branja JSON ali Blob in brez preverjanja medijskega tipa. Stran prikaže točno sporočilo »Ni tekem z določenim časom za izvoz.« in ne sproži shranjevanja. Za ostale odgovore preveri `response.ok`: ob neuspehu prebere JSON napako, če je na voljo, in sestavi Error z `message`, `status`, `fields` po obstoječem vzorcu; pri ne-JSON napaki uporabi slovensko splošno sporočilo. Omrežna napaka prav tako ne sproži shranjevanja. Datotečni odgovor 200 mora imeti medijski tip text/calendar; drugačen uspešen odgovor je napaka, ne datoteka. Šele nato prebere Blob.

Samo za datotečni odgovor 200 ustvari object URL, začasno povezavo z `download="turnirhub-tekme.ics"`, sproži klik in odstrani povezavo. Object URL sprosti po začetku prenosa tudi pri napaki shranjevanja. Datotečno ime je stalno, zato ni potrebe po branju Content-Disposition prek CORS. Stanje prenosa se ponastavi v finally. Pri 204 se ne ustvari Blob, object URL, povezava ali datoteka in ne sproži klik. Napake 401, 403 in 500 se obravnavajo kot napake, ne kot sporočilo o manjkajočih tekmah.

## E. Testiranje in preverjanje

Uporabi se node:test/node:assert na backendu in Vitest na frontendu, brez novih testnih knjižnic. Upoštevata se projektna skilla `dodaj-api-endpoint` in `pisanje-testov`. Pričakovani rezultati so ročno določeni iz podatkov, ne iz istega generatorja ali filtra, ki ga preverjamo.

### Backend

| Kriterij | Avtomatizirano preverjanje |
|---|---|
| SK1 | HTTP 200 z vsaj eno primerno tekmo za PLAYER in ORGANIZER; več trenutnih članstev, domače/gostujoče tekme, isti par članskih ekip brez dvojnikov, tuje tekme izključene, prazna članstva z odgovorom 204, odstranjena in nova članstva. ADMIN 403. |
| SK2 | Točni SUMMARY, LOCATION, UID, DTSTART in DTEND; UID ostane isti po ponovitvi in spremembi časa/imena ter med uporabniki; različni UUID imajo različne UID. Interval 60 minut in UTC, tudi čez dan/leto in prehode poletnega časa. |
| SK3 | Izločanje časa null, prostega prehoda z nastavljenim časom, ene ali obeh neznanih ekip. Matrika stanj tekem in turnirjev po P2; preteklost ni filter. |
| SK4 | Struktura VCALENDAR/VEVENT, obvezna polja, CRLF, UTF-8, ubežanje, preprečitev vbrizganih komponent, unfolding in meja 75 oktetov s šumniki ter večbajtnimi znaki na meji. To podpira, ne nadomesti dejanskega uvoza. |
| SK5 | Pravi middleware z izmišljenim JWT ključem: brez piškotka, potekel/neveljaven JWT in manjkajoč uporabnik vrnejo 401; blokiran račun in ADMIN 403. Brez koledarskega telesa ob zavrnitvi. |

HTTP testi zaženejo obstoječi Express app na lokalnih naključnih vratih z nadzorovanim dvojnikom Prisma, kot obstoječi `tournaments.test.js`; po testih zaprejo strežnik in obnovijo module ter testno okolje. Dvojnik preveri oziroma ovrednoti relevantne relacijske pogoje; ne vrača vedno vnaprej filtriranega uspešnega seznama. Preveri se tudi glave odziva, JSON 500 pri napaki poizvedbe in odsotnost zapisovalnih klicev. Testi z dvojnikom ne dokazujejo dejanskega PostgreSQL/Prisma relacijskega izvajanja; omejitev se poroča.

Za generator se preveri natančen pričakovani izhod za majhen primer, strukturne lastnosti za več dogodkov ter povratno sestavljanje ubežanega in prepognjenega besedila. HTTP test praznega izbora preveri status 204, prazno telo in odsotnost datotečnih glav ter da generator ni klican. Enotni test generatorja preveri zavrnitev praznega seznama namesto izdelave praznega VCALENDAR. Isti 204 velja pri uporabniku brez ekip, ekipi brez tekem in naboru samih izločenih tekem. Pri napaki poizvedbe ostane JSON 500, ne 204.

### Frontend

Prestreže se fetch ter preveri pot, credentials, Blob in shranjevanje datotečnega odgovora 200. Posebej se preveri 204 brez Content-Type in brez telesa: odjemalec ne kliče json/blob, ne ustvari object URL ali povezave in ne sproži prenosa; vrne razločen rezultat brez tekem. Pri JSON 401/403/500, ne-JSON napaki, napačnem medijskem tipu in omrežni napaki ni klika ali object URL; napaka ohrani status/fields, kadar obstajata. Nadzorovani dvojniki document/URL preverijo ime datoteke, odstranitev povezave in sprostitev URL. Vsi globalni dvojniki se obnovijo.

Obstoječe frontend odvisnosti nimajo DOM testnega okolja. Statični React izris preveri en gumb na strani in zaščito vlog; helper testi preverijo dejanski prenosni tok brez brskalnika. Ti testi ne dokazujejo klika in stanj React v živem DOM. Zato ročno preverjanje izrecno zajame disabled gumb med prenosom, ponovno omogočanje ob napaki/uspehu, prikaz napake, prikaz točnega sporočila »Ni tekem z določenim časom za izvoz.« pri 204 brez prenosa ter delovanje ostalih funkcij strani. Sporočilo brez tekem ne sme prikriti napak 401, 403 ali 500. Ne dodajamo testnih odvisnosti ali ne predstavljamo statičnega izrisa kot interakcijski test.

### Varni podatki in ročni uvoz

1. Uporabijo se izmišljeni uporabniki, ekipe in tekme v pomnilniškem dvojniku, z izrecnimi časi UTC. Najmanj dve primerni tekmi, ena brez časa, časovno določen bye, neznana ekipa in preklicani primeri. To ne zahteva baze, migracije ali seeda.
2. Za ročni uvoz se pridobi datoteka prek dejanske HTTP izvozne poti in middleware z istim testnim pomnilniškim naborom. V poznejši izvedbi je mogoče izvoz izrecno shraniti v začasni imenik za ročni pregled; ne v produkcijsko bazo ali repozitorij. Ne dodaja se izvozne poti za fixture v aplikacijo.
3. Datoteko se uvozi v ločena testna koledarja Google Calendar in Apple Calendar. Preveri se točno število dogodkov, besedilo s šumniki/ločili, lokacije, trenutke začetka in trajanje. Uvozi ne smejo vsebovati izpuščenih tekem. Ponovni izvoz ohrani UID, brez obljube deduplikacije odjemalca.
4. Zabeleži se datum, odjemalec/različica in rezultat obeh uvozov ter posebej preverjanje 204 in sporočila brez prenosa pri praznem izboru. Prazne datoteke se ne ustvarja ali uvaža. Če Apple odjemalec ali račun ni dosegljiv, je SK4 delno nepreverjen. Uvoz v zunanja računa izvede uporabnik ali agent po izrecnem dovoljenju.
5. Za pravi integracijski preizkus Prisma je potrebna ločena, odobrena testna baza; ni pogoj za pomnilniške teste in se je ne pripravi z neodobreno migracijo ali branjem .env. Docker Compose in seed ostaneta zaščitena.

### Ukazi v implementacijskem koraku

- `backend/`: `npm run lint`, `npm test`.
- `frontend/turnirHub/`: `npm run lint`, `npm test`, `npm run build`.

Najprej se lahko izvedejo ciljane nove testne datoteke, nato vsi zgornji obvezni ukazi. Ni backend build skripte. Namestitev odvisnosti ni predvidena. Ta načrt teh ukazov še ne izvaja in uspeha ne trdi.

## Odločitve in omejitve pred implementacijo

Upošteva se posodobljena potrjena P6: prazen izbor vrne 204 brez datoteke; ostale odločitve P1–P7 ostanejo nespremenjene. Shema in migracije niso potrebne. Neskladje praznega VCALENDAR z RFC je odpravljeno, saj se takšna datoteka ne ustvarja. Tehnična izbira je generator brez novih knjižnic in ločen datotečni odjemalec ob nespremenjenem api.js. Interakcijsko preverjanje in dejanski uvoz zahtevata ročno preverjanje; tega ne nadomestijo mocki. Pri branju spec.md ni bilo zaznanih poškodovanih šumnikov; specifikacija ostane nespremenjena.

Ni naročnine, sinhronizacije, opomnikov, filtrov, urejanja časov, sprememb varnostnih pravil ali CI/CD. Ta korak ne ustvarja tasks.md, kode ali testov in ne izvaja migracij, deploya, commita, pusha ali mergea.
