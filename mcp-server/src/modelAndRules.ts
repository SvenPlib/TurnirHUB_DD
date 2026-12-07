export const resourceUri = 'turnirhub://docs/model-and-rules';
export const modelAndRules = `# TurnirHUB: model in pravila

- User ima prikazno ime, vlogo PLAYER, ORGANIZER ali ADMIN ter stanje blokade.
- Team ima ime, šport in captainId. TeamMember povezuje uporabnika in ekipo; kapetan je tudi član.
- Tournament ima format ROUND_ROBIN ali SINGLE_ELIMINATION ter stanja DRAFT, REGISTRATION_OPEN, REGISTRATION_CLOSED, IN_PROGRESS, FINISHED, CANCELLED.
- Registration povezuje ekipo s turnirjem in statusom prijave.
- Match pripada turnirju, ima neobvezni ekipi ter neobvezni scheduledAt. Lestvica se izračuna sproti iz potrjenih tekem CONFIRMED.

## Dostop in ustvarjanje
REST API je vir avtorizacije. Poti ekip dovoljujejo PLAYER in ORGANIZER, izključujejo ADMIN; ta adapter zahteva namenski PLAYER. Ogled ekipe zahteva članstvo. Ustvarjalec postane kapetan in član.
Ime po trim zahteva 1–60 znakov, šport neprazen niz brez omejenega seznama.
create_team najprej preveri moje ekipe po imenu in športu po trim, z razlikovanjem velikosti črk. Eno ujemanje vrne created:false tudi za navadnega člana; več ujemanj vrne AMBIGUOUS_TEAM brez ustvarjanja. Brez ujemanj ustvari ekipo s created:true.
Pomnilniška vrsta prepreči sočasno podvajanje v istem procesu; med procesi ali brskalnikom tega ne zagotavlja. POST se ne ponavlja samodejno. Ob outcomeUnknown uporabi list_my_teams pred novim ustvarjanjem.
`;
