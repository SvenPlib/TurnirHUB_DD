const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');

const NOW = new Date('2030-01-01T12:00:00.000Z');
const TEST_KEY = 'izmisljeni-kljuc-samo-za-izolirani-test';
const OWNER = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const prismaPath = require.resolve('../src/lib/prisma');
const initialModules = new Set(Object.keys(require.cache));
const previousPrisma = require.cache[prismaPath];
let server;
let baseUrl;
let rows;
let user;
let calls;
let failAt;

function tournament(number, overrides = {}) {
  return {
    id: `10000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
    organizerId: OWNER,
    name: `Turnir ${number}`,
    sport: 'Nogomet',
    location: 'Ljubljana',
    startDate: new Date('2030-02-03T00:00:00.000Z'),
    registrationDeadline: new Date(+NOW + 1000),
    status: 'REGISTRATION_OPEN',
    format: 'ROUND_ROBIN',
    maxTeams: 2,
    minPlayersPerTeam: 1,
    pointsWin: 3,
    pointsDraw: 1,
    pointsLoss: 0,
    ...overrides,
  };
}

// Ozko omejen podatkovni dvojnik za uporabljene Prisma pogoje, ne prava baza.
// Pričakovani ID-ji v testih so določeni neodvisno od funkcij produkcijske kode.
function matches(row, where) {
  return Object.entries(where).every(([key, condition]) => {
    if (key === 'AND') return condition.every((item) => matches(row, item));
    if (key === 'OR') return condition.some((item) => matches(row, item));
    const value = row[key];
    if (condition instanceof Date) return +value === +condition;
    if (typeof condition !== 'object') return value === condition;
    return Object.entries(condition).every(([operator, expected]) => {
      if (operator === 'mode') return true;
      if (operator === 'notIn') return !expected.includes(value);
      if (operator === 'not') return value !== expected;
      if (operator === 'gt') return value > expected;
      if (operator === 'lte') return value <= expected;
      if (operator === 'equals') {
        const literal = expected.replace(/\\([\\%_])/g, '$1');
        return condition.mode === 'insensitive'
          ? value.toLowerCase() === literal.toLowerCase() : value === expected;
      }
      if (operator === 'contains') {
        // Preverimo ubežanje; dvojnik ne dokazuje PostgreSQL LIKE obnašanja.
        const literal = expected.replace(/\\([\\%_])/g, '$1');
        return value.toLowerCase().includes(literal.toLowerCase());
      }
      assert.fail(`Nepodprt testni operator: ${operator}`);
    });
  });
}

function modelFor(snapshot, inTransaction) {
  return {
    async count({ where }) {
      assert.equal(inTransaction, true);
      calls.count.push(where);
      if (failAt === 'count') throw new Error('Izmišljena napaka count');
      return snapshot.filter((row) => matches(row, where)).length;
    },
    async findMany(args) {
      calls.findMany.push(args);
      if (failAt === 'findMany') throw new Error('Izmišljena napaka findMany');
      if (inTransaction) {
        assert.equal(args.where, calls.count.at(-1));
        assert.deepEqual(args.orderBy, [{ startDate: 'asc' }, { id: 'asc' }]);
        assert.equal(args.take, 20);
        assert.ok(Number.isSafeInteger(args.skip) && args.skip >= 0);
        assert.deepEqual(args.select, {
          id: true, name: true, sport: true, location: true,
          startDate: true, status: true, registrationDeadline: true,
        });
      }
      const order = Array.isArray(args.orderBy) ? args.orderBy : [args.orderBy];
      const found = snapshot.filter((row) => matches(row, args.where)).sort((a, b) => {
        for (const item of order) {
          const [key, direction] = Object.entries(item)[0];
          const result = a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0;
          if (result) return direction === 'desc' ? -result : result;
        }
        return 0;
      });
      const start = args.skip || 0;
      return found.slice(start, args.take === undefined ? undefined : start + args.take)
        .map((row) => args.select
          ? Object.fromEntries(Object.keys(args.select).map((key) => [key, row[key]])) : row);
    },
    async findUnique({ where }) {
      return snapshot.find((row) => row.id === where.id) || null;
    },
  };
}

const prisma = {
  user: {
    async findUnique({ where }) {
      return user && user.id === where.id ? user : null;
    },
  },
  tournament: {
    findMany: (args) => modelFor(rows, false).findMany(args),
    findUnique: (args) => modelFor(rows, false).findUnique(args),
  },
  async $transaction(callback, options) {
    assert.deepEqual(options, { isolationLevel: 'RepeatableRead' });
    calls.transactions++;
    return callback({ tournament: modelFor([...rows], true) });
  },
};

before(async () => {
  // node --test izvaja datoteko v lastnem procesu; ne beremo podedovanih skrivnosti.
  process.env.JWT_SECRET = TEST_KEY;
  require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: prisma };
  const app = require('../src/app');
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  try {
    if (server) await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  } finally {
    for (const key of Object.keys(require.cache)) {
      if (!initialModules.has(key)) delete require.cache[key];
    }
    if (previousPrisma) require.cache[prismaPath] = previousPrisma;
    else delete require.cache[prismaPath];
    delete process.env.JWT_SECRET;
  }
});

beforeEach((t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  rows = [];
  user = { id: OWNER, role: 'PLAYER', displayName: 'Testni igralec', isBlocked: false };
  calls = { count: [], findMany: [], transactions: 0 };
  failAt = null;
});

function token(options = {}) {
  return jwt.sign({ role: user?.role || 'PLAYER' }, TEST_KEY, {
    subject: OWNER, expiresIn: '1h', ...options,
  });
}

async function get(path = '', cookie = token()) {
  const response = await fetch(`${baseUrl}/api/tournaments${path}`, {
    headers: cookie === null ? {} : { Cookie: `token=${cookie}` },
  });
  return { status: response.status, body: await response.json() };
}

function ids(body) {
  return body.tournaments.map((row) => row.id);
}

test('SK1: tri vloge dobijo le vidne turnirje in dogovorjena javna polja', async () => {
  rows = ['DRAFT', 'CANCELLED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'IN_PROGRESS', 'FINISHED']
    .map((status, i) => tournament(i + 1, { status }));
  for (const role of ['PLAYER', 'ORGANIZER', 'ADMIN']) {
    user.role = role;
    const result = await get();
    assert.equal(result.status, 200);
    assert.deepEqual(ids(result.body), rows.slice(2).map((row) => row.id));
    assert.deepEqual(result.body.pagination, { page: 1, pageSize: 20, total: 4, totalPages: 1 });
    assert.deepEqual(result.body.tournaments[0], {
      id: rows[2].id, name: 'Turnir 3', sport: 'Nogomet', location: 'Ljubljana',
      startDate: '2030-02-03', status: 'REGISTRATION_OPEN', registrationState: 'OPEN',
    });
    for (const row of result.body.tournaments.slice(1)) assert.equal(row.registrationState, 'CLOSED');
  }
});

test('SK1: dejanski JWT in uporabnik iz baze določata dostop', async () => {
  assert.equal((await get('', null)).status, 401);
  assert.equal((await get('', 'neveljaven')).status, 401);
  assert.equal((await get('', token({ expiresIn: -1 }))).status, 401);
  const valid = token();
  user = null;
  assert.equal((await get('', valid)).status, 401);
  user = { id: OWNER, role: 'PLAYER', isBlocked: true };
  const blocked = await get('', valid);
  assert.equal(blocked.status, 403);
  assert.match(blocked.body.error, /blokiran/);
  user = { id: OWNER, role: 'UNKNOWN', isBlocked: false };
  assert.equal((await get('', valid)).status, 403);
  assert.equal(calls.transactions, 0);
});

test('SK2: vsi filtri posamezno, pari in skupaj vrnejo neodvisno določene zadetke', async () => {
  rows = [
    tournament(1),
    tournament(2, { sport: 'Mali nogomet' }),
    tournament(3, { location: 'Maribor' }),
    tournament(4, { startDate: new Date('2030-02-04T00:00:00.000Z') }),
    tournament(5, { status: 'REGISTRATION_CLOSED' }),
    tournament(6, { status: 'DRAFT' }),
    tournament(7, { status: 'CANCELLED' }),
  ];
  const entries = [['sport', ' nOgOmEt '], ['location', ' lJuBl '],
    ['date', '2030-02-03'], ['registrationState', 'OPEN']];
  for (let mask = 0; mask < 16; mask++) {
    const params = new URLSearchParams(entries.filter((entry, i) => mask & (1 << i)));
    const result = await get(`?${params}`);
    const expected = [rows[0].id];
    // Turnir 4 ima poznejši datum, zato je za turnirjem 5.
    for (const i of [0, 1, 3, 2]) if (!(mask & (1 << i))) expected.push(rows[i + 1].id);
    assert.equal(result.status, 200);
    assert.deepEqual(ids(result.body), expected, `kombinacija ${mask}`);
    assert.equal(result.body.pagination.total, expected.length);
  }
});

test('SK2: prazni filtri ne omejujejo, posebni znaki kraja ostanejo dobesedni', async () => {
  rows = [tournament(1, { location: 'Dvorana 50%_\\Ljubljana' }), tournament(2)];
  assert.equal((await get('?sport=%20&location=&date=&registrationState=')).body.pagination.total, 2);
  const result = await get(`?${new URLSearchParams({ location: ' 50%_\\ljubl ' })}`);
  assert.deepEqual(ids(result.body), [rows[0].id]);
  assert.equal(calls.count.at(-1).location.contains, '50\\%\\_\\\\ljubl');
});

test('SK2: posebni znaki športa ne postanejo vzorec za širše ujemanje', async () => {
  rows = [tournament(1, { sport: 'No%_\\gomet' }), tournament(2)];
  const result = await get(`?${new URLSearchParams({ sport: ' no%_\\GOMET ' })}`);
  assert.equal(result.status, 200);
  assert.deepEqual(ids(result.body), [rows[0].id]);
  assert.deepEqual(calls.count.at(-1).sport, {
    equals: 'no\\%\\_\\\\GOMET', mode: 'insensitive',
  });
});

test('SK1/SK2: odprte in zaprte prijave imajo isti mejni čas v filtru in odzivu', async () => {
  rows = [
    tournament(1, { registrationDeadline: new Date(+NOW - 1) }),
    tournament(2, { registrationDeadline: new Date(+NOW) }),
    tournament(3, { registrationDeadline: new Date(+NOW + 1), maxTeams: 2 }),
    tournament(4, { status: 'IN_PROGRESS' }),
    tournament(5, { status: 'FINISHED' }),
    tournament(6, { status: 'REGISTRATION_CLOSED' }),
    tournament(7, { status: 'DRAFT' }),
    tournament(8, { status: 'CANCELLED' }),
  ];
  const open = await get('?registrationState=OPEN');
  assert.deepEqual(ids(open.body), [rows[2].id]);
  assert.equal(open.body.tournaments[0].registrationState, 'OPEN');
  assert.equal(+calls.count.at(-1).AND[0].registrationDeadline.gt, +NOW);
  const closed = await get('?registrationState=CLOSED');
  assert.deepEqual(ids(closed.body), [1, 2, 4, 5, 6].map((n) => tournament(n).id));
  assert.ok(closed.body.tournaments.every((row) => row.registrationState === 'CLOSED'));
  assert.equal(+calls.count.at(-1).OR[1].registrationDeadline.lte, +NOW);
});

test('SK2/SK3: HTTP validacija zavrne neveljavne in ponovljene query parametre', async () => {
  const cases = [
    ['date=2030-02-31', 'date'], ['date=2030-01-01T00:00:00Z', 'date'],
    ['registrationState=PENDING', 'registrationState'], ['page=', 'page'],
    ['page=0', 'page'], ['page=-1', 'page'], ['page=1.5', 'page'], ['page=Infinity', 'page'],
    ['page=9007199254740992', 'page'], ['status=DRAFT', 'status'], ['limit=100', 'limit'],
    ['pageSize=100', 'pageSize'], ['name=Turnir', 'name'], ['sport[x]=Nogomet', 'sport[x]'],
  ];
  for (const key of ['sport', 'location', 'date', 'registrationState', 'page']) {
    cases.push([`${key}=1&${key}=2`, key]);
  }
  for (const [query, field] of cases) {
    const result = await get(`?${query}`);
    assert.equal(result.status, 400, query);
    assert.equal(result.body.error, 'Neveljavni parametri iskanja');
    assert.ok(Object.hasOwn(result.body.fields, field), query);
  }
  assert.equal(calls.transactions, 0);
});

test('SK3/SK4: 0/1/20/21/41 zadetkov, vrstni red in največ 20 na stran', async () => {
  for (const total of [0, 1, 20, 21, 41]) {
    // Obrnjen vhod z enakimi datumi razkrije manjkajoči dodatni ključ id.
    rows = Array.from({ length: total }, (value, i) => tournament(i + 1)).reverse();
    const allIds = [];
    const pages = Math.ceil(total / 20);
    for (let page = 1; page <= Math.max(1, pages); page++) {
      const result = await get(`?page=${page}&sport=nogomet`);
      assert.equal(result.status, 200);
      assert.deepEqual(result.body.pagination, { page, pageSize: 20, total, totalPages: pages });
      assert.equal(result.body.tournaments.length, Math.min(20, Math.max(0, total - (page - 1) * 20)));
      if (total) assert.equal(calls.findMany.at(-1).skip, (page - 1) * 20);
      allIds.push(...ids(result.body));
    }
    assert.deepEqual(allIds, Array.from({ length: total }, (value, i) => tournament(i + 1).id));
    const previousReads = calls.findMany.length;
    for (const page of [pages + 1, Number.MAX_SAFE_INTEGER]) {
      const result = await get(`?page=${page}`);
      assert.equal(result.status, 200);
      assert.deepEqual(result.body, {
        tournaments: [], pagination: { page, pageSize: 20, total, totalPages: pages },
      });
    }
    assert.equal(calls.findMany.length, previousReads);
  }
});

test('SK3: filtriranje je pred stranjenjem in izginula stran se ne prilagaja', async () => {
  rows = Array.from({ length: 41 }, (value, i) => tournament(i + 1));
  rows.push(tournament(50, { sport: 'Košarka' }));
  let result = await get('?sport=nogomet&page=3');
  assert.deepEqual(ids(result.body), [tournament(41).id]);
  assert.equal(result.body.pagination.total, 41);
  rows = rows.filter((row) => row.id !== tournament(41).id);
  result = await get('?sport=nogomet&page=3');
  assert.deepEqual(result.body, {
    tournaments: [], pagination: { page: 3, pageSize: 20, total: 40, totalPages: 2 },
  });
});

test('SK4: nič zadetkov ohrani zahtevano stran in ponastavljen zahtevek vrne rezultate', async () => {
  rows = [tournament(1)];
  const empty = await get('?sport=Odbojka&location=Maribor&date=2030-02-04&registrationState=CLOSED&page=3');
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body, {
    tournaments: [], pagination: { page: 3, pageSize: 20, total: 0, totalPages: 0 },
  });
  assert.deepEqual(ids((await get()).body), [rows[0].id]);
});

test('SK4: napaka count ali findMany vrne splošno 500, ne uspešnega praznega rezultata', async (t) => {
  rows = [tournament(1)];
  const logged = t.mock.method(console, 'error', () => {});
  for (const operation of ['count', 'findMany']) {
    failAt = operation;
    const result = await get();
    assert.equal(result.status, 500);
    assert.deepEqual(result.body, { error: 'Napaka na strežniku' });
  }
  assert.equal(logged.mock.callCount(), 2);
});

test('regresija: /mine in /open ohranita obstoječe pogoje in avtentikacijo', async () => {
  rows = [
    tournament(1, { status: 'DRAFT' }), tournament(2, { status: 'CANCELLED' }),
    tournament(3), tournament(4, { registrationDeadline: NOW }),
    tournament(5, { organizerId: OTHER }),
  ];
  user.role = 'ORGANIZER';
  const mine = await get('/mine');
  assert.equal(mine.status, 200);
  assert.deepEqual(ids(mine.body), rows.slice(0, 4).map((row) => row.id));
  assert.deepEqual(calls.findMany.at(-1), { where: { organizerId: OWNER }, orderBy: { startDate: 'desc' } });
  assert.equal(mine.body.pagination, undefined);
  const open = await get('/open');
  assert.equal(open.status, 200);
  assert.deepEqual(ids(open.body), [rows[2].id, rows[4].id]);
  assert.deepEqual(calls.findMany.at(-1), {
    where: { status: 'REGISTRATION_OPEN', registrationDeadline: { gt: NOW } },
    orderBy: { startDate: 'asc' },
  });
  assert.equal((await get('/mine', null)).status, 401);
  assert.equal((await get('/open', null)).status, 401);
  user.role = 'PLAYER';
  assert.equal((await get('/mine')).status, 403);
  assert.equal((await get('/open')).status, 200);
  assert.equal(calls.transactions, 0);
});

test('regresija: /:id ostane javen za ne-DRAFT in zaseben za osnutek', async () => {
  rows = [tournament(1, { status: 'DRAFT' }), tournament(2, { status: 'CANCELLED' }), tournament(3)];
  for (const row of rows.slice(1)) {
    const result = await get(`/${row.id}`, null);
    assert.equal(result.status, 200);
    assert.equal(result.body.tournament.id, row.id);
    assert.equal(result.body.tournament.registrationState, undefined);
  }
  assert.equal((await get(`/${rows[0].id}`, null)).status, 404);
  assert.equal((await get(`/${rows[0].id}`)).status, 200);
  user.id = OTHER;
  const otherToken = jwt.sign({}, TEST_KEY, { subject: OTHER, expiresIn: '1h' });
  assert.equal((await get(`/${rows[0].id}`, otherToken)).status, 404);
  assert.equal((await get('/neveljaven-id', null)).status, 404);
  assert.equal((await get(`/${tournament(99).id}`, null)).status, 404);
});
