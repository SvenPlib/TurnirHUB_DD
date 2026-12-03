const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseTournamentQuery,
  buildTournamentWhere,
  registrationState,
  tournamentPagination,
} = require('../src/lib/tournamentSearch');

const NOW = new Date('2030-01-01T12:00:00.000Z');

test('SK2: prazni filtri in robni presledki imajo določene privzete vrednosti', () => {
  const parsed = parseTournamentQuery({ sport: '  ', location: '', date: '', registrationState: '' });
  assert.deepEqual(Object.keys(parsed.fields), []);
  assert.equal(parsed.page, 1);
  assert.deepEqual(parsed.filters, {
    sport: '', location: '', startDate: null, registrationState: 'ALL',
  });
  assert.deepEqual(buildTournamentWhere(parsed.filters, NOW), {
    status: { notIn: ['DRAFT', 'CANCELLED'] },
  });
});

test('SK2: normalizacija ohrani velikost črk za Prisma insensitive in točen koledarski datum', () => {
  const parsed = parseTournamentQuery({ sport: ' NOGOMET ', location: ' ljubl ', date: '2028-02-29', page: '2' });
  assert.deepEqual(Object.keys(parsed.fields), []);
  assert.equal(parsed.filters.sport, 'NOGOMET');
  assert.equal(parsed.filters.location, 'ljubl');
  assert.equal(parsed.filters.startDate.toISOString(), '2028-02-29T00:00:00.000Z');
  assert.equal(parsed.page, 2);
});

test('SK2: neveljavni dnevi in datum z uro so zavrnjeni', () => {
  for (const date of ['2026-02-31', '2027-02-29', '2030-13-01', '2030-00-01',
    '2030-01-00', '2030-1-1', '0000-01-01', '2030-01-01T00:00:00Z', 'neveljavno']) {
    assert.ok(parseTournamentQuery({ date }).fields.date, date);
  }
});

test('SK2/SK3: neznani, nenizovni in ponovljeni parametri so zavrnjeni', () => {
  for (const key of ['sport', 'location', 'date', 'registrationState', 'page']) {
    for (const value of [null, 1, {}, ['a', 'b']]) {
      assert.ok(parseTournamentQuery({ [key]: value }).fields[key]);
    }
  }
  for (const key of ['status', 'limit', 'pageSize', 'name', '__proto__']) {
    assert.ok(Object.hasOwn(parseTournamentQuery({ [key]: 'DRAFT' }).fields, key));
  }
  assert.ok(parseTournamentQuery({ registrationState: 'PENDING' }).fields.registrationState);
});

test('SK3: stran zahteva pozitivno varno celo število', () => {
  for (const page of ['', ' ', '0', '-1', '1.5', 'Infinity', 'NaN', '1e3', '9007199254740992']) {
    assert.ok(parseTournamentQuery({ page }).fields.page, page);
  }
  for (const page of ['1', '2', String(Number.MAX_SAFE_INTEGER)]) {
    const parsed = parseTournamentQuery({ page });
    assert.deepEqual(Object.keys(parsed.fields), []);
    assert.equal(parsed.page, Number(page));
  }
});

test('SK1/SK2: vsi podnabori filtrov ohranijo osnovno vidnost in pogoje IN', () => {
  const query = { sport: 'Nogomet', location: 'ljubl', date: '2030-02-03', registrationState: 'OPEN' };
  const entries = Object.entries(query);
  for (let mask = 0; mask < 16; mask++) {
    const selected = Object.fromEntries(entries.filter((entry, i) => mask & (1 << i)));
    const { filters } = parseTournamentQuery(selected);
    const where = buildTournamentWhere(filters, NOW);
    assert.deepEqual(where.status, { notIn: ['DRAFT', 'CANCELLED'] });
    assert.deepEqual(where.sport, selected.sport ? { equals: 'Nogomet', mode: 'insensitive' } : undefined);
    assert.deepEqual(where.location, selected.location ? { contains: 'ljubl', mode: 'insensitive' } : undefined);
    assert.deepEqual(where.startDate, selected.date ? new Date('2030-02-03T00:00:00.000Z') : undefined);
    assert.deepEqual(where.AND, selected.registrationState
      ? [{ status: 'REGISTRATION_OPEN', registrationDeadline: { gt: NOW } }] : undefined);
  }
});

test('SK2: posebni znaki kraja so ubežani za dobesedni LIKE', () => {
  const { filters } = parseTournamentQuery({ location: '  50%_\\dvorana  ' });
  assert.deepEqual(buildTournamentWhere(filters, NOW).location, {
    contains: '50\\%\\_\\\\dvorana', mode: 'insensitive',
  });
});

test('SK1/SK2: zaprte prijave ohranijo vidnost in vključijo mejni rok', () => {
  const { filters } = parseTournamentQuery({ registrationState: 'CLOSED' });
  assert.deepEqual(buildTournamentWhere(filters, NOW), {
    status: { notIn: ['DRAFT', 'CANCELLED'] },
    OR: [{ status: { not: 'REGISTRATION_OPEN' } }, { registrationDeadline: { lte: NOW } }],
  });
  for (const delta of [-1, 0, 1]) {
    const t = { status: 'REGISTRATION_OPEN', registrationDeadline: new Date(+NOW + delta), maxTeams: 2 };
    assert.equal(registrationState(t, NOW), delta > 0 ? 'OPEN' : 'CLOSED');
  }
  for (const status of ['REGISTRATION_CLOSED', 'IN_PROGRESS', 'FINISHED']) {
    assert.equal(registrationState({ status, registrationDeadline: new Date(+NOW + 1000) }, NOW), 'CLOSED');
  }
});

test('SK2: natančen šport obravnava znake ILIKE dobesedno', () => {
  const { filters } = parseTournamentQuery({ sport: '  No%_\\gomet ' });
  assert.deepEqual(buildTournamentWhere(filters, NOW).sport, {
    equals: 'No\\%\\_\\\\gomet', mode: 'insensitive',
  });
});

test('SK3/SK4: metapodatki za 0/1/20/21/41 zadetkov ohranijo tudi previsoko stran', () => {
  for (const [total, totalPages] of [[0, 0], [1, 1], [20, 1], [21, 2], [41, 3]]) {
    for (const page of [1, 3, Number.MAX_SAFE_INTEGER]) {
      assert.deepEqual(tournamentPagination(page, total), { page, pageSize: 20, total, totalPages });
    }
  }
});
