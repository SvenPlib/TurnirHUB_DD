const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');
const { mkdtempSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const USER = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const KEY = 'izmisljeni-kljuc-za-calendar-test';
const NOW = new Date('2030-01-01T12:00:00Z');
const prismaPath = require.resolve('../src/lib/prisma');
const calendarPath = require.resolve('../src/lib/calendar');
const initialModules = new Set(Object.keys(require.cache));
const previousPrisma = require.cache[prismaPath];
const previousCalendar = require.cache[calendarPath];
const { generateCalendar } = require(calendarPath);
let server;
let baseUrl;
let rows;
let user;
let calls;
let failAt;

function team(id) {
  return { id, name: `Ekipa ${id}`, members: [{ userId: USER }] };
}

function match(number, overrides = {}) {
  return {
    id: `10000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
    scheduledAt: new Date('2030-02-03T14:30:00Z'),
    status: 'SCHEDULED', round: 1,
    homeTeamId: 'A', awayTeamId: 'B', homeTeam: team('A'), awayTeam: team('B'),
    tournament: { status: 'IN_PROGRESS', format: 'ROUND_ROBIN', location: 'Ljubljana' },
    ...overrides,
  };
}

// Majhen relacijski dvojnik ovrednoti pogoje prejete poizvedbe, ne produkcijskega
// filtra. Nepodprte pogoje zavrne. To ni integracijski test PostgreSQL/Prisma.
function matches(value, where) {
  return Object.entries(where).every(([key, condition]) => {
    if (key === 'OR') return condition.some((part) => matches(value, part));
    if (key === 'AND') return condition.every((part) => matches(value, part));
    const actual = value?.[key];
    if (condition === null || typeof condition !== 'object') return actual === condition;
    if (Object.hasOwn(condition, 'not')) return actual !== condition.not;
    if (Object.hasOwn(condition, 'notIn')) return !condition.notIn.includes(actual);
    if (Object.hasOwn(condition, 'is')) return actual != null && matches(actual, condition.is);
    if (Object.hasOwn(condition, 'some')) return actual.some((item) => matches(item, condition.some));
    assert.fail(`Nepodprt pogoj: ${key}`);
  });
}

function selectRow(row, select) {
  assert.ok(select, 'Poizvedba mora omejiti izbrane podatke');
  return Object.fromEntries(Object.entries(select).map(([key, choice]) => [
    key, choice === true ? row[key] : row[key] == null ? null : selectRow(row[key], choice.select),
  ]));
}

const prisma = {
  user: { async findUnique({ where }) { return user?.id === where.id ? user : null; } },
  match: {
    async findMany(args) {
      calls.queries++;
      if (failAt === 'query') throw new Error('Izmisljena napaka poizvedbe');
      assert.deepEqual(args.orderBy, [{ scheduledAt: 'asc' }, { id: 'asc' }]);
      assert.deepEqual(args.select, {
        id: true, scheduledAt: true,
        homeTeam: { select: { name: true } },
        awayTeam: { select: { name: true } },
        tournament: { select: { location: true } },
      });
      return rows.filter((row) => matches(row, args.where))
        .sort((a, b) => +a.scheduledAt - +b.scheduledAt || a.id.localeCompare(b.id))
        .map((row) => selectRow(row, args.select));
    },
  },
};
// Vsak morebitni zapisovalni klic je napaka, ne neopažen stranski učinek.
for (const model of ['match', 'team', 'teamMember', 'tournament', 'registration', 'user']) {
  prisma[model] ||= {};
  for (const method of ['create', 'createMany', 'update', 'updateMany', 'delete', 'deleteMany', 'upsert']) {
    prisma[model][method] = () => { calls.writes++; throw new Error('Pisanje ni dovoljeno'); };
  }
}

before(async () => {
  process.env.JWT_SECRET = KEY;
  require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: prisma };
  require.cache[calendarPath] = {
    id: calendarPath, filename: calendarPath, loaded: true,
    exports: { generateCalendar(...args) {
      calls.generator++;
      if (failAt === 'serialize') throw new Error('Izmisljena napaka serializacije');
      return generateCalendar(args[0], args[1] || NOW);
    } },
  };
  server = require('../src/app').listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}/api/teams/calendar.ics`;
});

after(async () => {
  try {
    if (server) await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  } finally {
    for (const key of Object.keys(require.cache)) if (!initialModules.has(key)) delete require.cache[key];
    if (previousPrisma) require.cache[prismaPath] = previousPrisma;
    else delete require.cache[prismaPath];
    if (previousCalendar) require.cache[calendarPath] = previousCalendar;
    else delete require.cache[calendarPath];
    delete process.env.JWT_SECRET;
  }
});

beforeEach(() => {
  rows = [match(1)];
  user = { id: USER, role: 'PLAYER', displayName: 'Testni igralec', isBlocked: false };
  calls = { queries: 0, generator: 0, writes: 0 };
  failAt = null;
});
afterEach(() => { assert.equal(calls.writes, 0); });

function token(options = {}) {
  return jwt.sign({}, KEY, { subject: USER, expiresIn: '1h', ...options });
}
async function get(cookie = token(), query = '') {
  const response = await fetch(baseUrl + query, { headers: cookie === null ? {} : { Cookie: `token=${cookie}` } });
  const bytes = Buffer.from(await response.arrayBuffer());
  return { status: response.status, headers: response.headers, text: bytes.toString('utf8'), bytes };
}
function ids(text) {
  return [...text.replace(/\r\n /g, '').matchAll(/^UID:match-(.+)@turnirhub\r?$/gm)].map((item) => item[1]);
}

for (const role of ['PLAYER', 'ORGANIZER']) {
  test(`SK1/SK2: ${role} prejme ICS vseh ekip, brez podvojenih tekem`, async () => {
    user.role = role;
    rows = [match(2, { homeTeam: { ...team('C'), members: [] }, homeTeamId: 'C',
      scheduledAt: new Date('2029-01-01T12:00:00Z') }), match(1)];
    const result = await get();
    assert.equal(result.status, 200);
    assert.match(result.headers.get('content-type'), /^text\/calendar;\s*charset=utf-8$/i);
    assert.equal(result.headers.get('content-disposition'), 'attachment; filename="turnirhub-tekme.ics"');
    assert.equal(result.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(ids(result.text), [match(2).id, match(1).id]);
    assert.ok(result.text.includes('SUMMARY:Ekipa A vs Ekipa B\r\n'));
    assert.ok(result.text.includes('LOCATION:Ljubljana\r\n'));
    assert.ok(result.text.includes('DTSTART:20300203T143000Z\r\n'));
    assert.ok(result.text.includes('DTEND:20300203T153000Z\r\n'));
  });
}

test('SK3/P2/P3: izloči neustrezne tekme in ne omeji veljavnih stanj ali preteklosti', async () => {
  rows = ['SCHEDULED', 'AWAITING_CONFIRMATION', 'CONFIRMED', 'DISPUTED']
    .map((status, i) => match(i + 1, { status }));
  for (const [i, status] of ['REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'FINISHED'].entries()) {
    rows.push(match(i + 5, { tournament: { status, location: 'Kraj' } }));
  }
  rows.push(match(8, { status: 'CANCELLED' }), match(9, { scheduledAt: null }),
    match(10, { homeTeamId: null, homeTeam: null }),
    match(11, { awayTeamId: null, awayTeam: null,
      tournament: { status: 'IN_PROGRESS', format: 'SINGLE_ELIMINATION', location: 'Kraj' } }),
    match(12, { round: 2, homeTeamId: null, awayTeamId: null, homeTeam: null, awayTeam: null }),
    match(13, { tournament: { status: 'DRAFT', location: 'Kraj' } }),
    match(14, { tournament: { status: 'CANCELLED', location: 'Kraj' } }));
  const result = await get();
  assert.equal(result.status, 200);
  assert.deepEqual(ids(result.text), [1, 2, 3, 4, 5, 6, 7].map((n) => match(n).id));
});

for (const scenario of ['brez ekip', 'brez tekem', 'samo izločene tekme']) {
  test(`P6: ${scenario} pomeni 204 brez telesa, datotečnih glav in generatorja`, async () => {
    rows = scenario === 'samo izločene tekme' ? [match(1, { scheduledAt: null })] : [];
    if (scenario === 'brez ekip') rows = [match(1, {
      homeTeam: { ...team('A'), members: [] }, awayTeam: { ...team('B'), members: [] },
    })];
    const result = await get();
    assert.equal(result.status, 204);
    assert.equal(result.text, '');
    assert.equal(result.headers.get('content-type'), null);
    assert.equal(result.headers.get('content-disposition'), null);
    assert.equal(result.headers.get('cache-control'), 'private, no-store');
    assert.equal(calls.generator, 0);
  });
}

for (const scenario of ['brez seje', 'neveljaven JWT', 'potekel JWT', 'manjkajoč uporabnik', 'ADMIN', 'blokiran']) {
  test(`SK5/P1: ${scenario} ne prejme koledarja`, async () => {
    let cookie = token();
    if (scenario === 'brez seje') cookie = null;
    if (scenario === 'neveljaven JWT') cookie = 'neveljaven';
    if (scenario === 'potekel JWT') cookie = token({ expiresIn: -1 });
    if (scenario === 'manjkajoč uporabnik') user = null;
    if (scenario === 'ADMIN') user.role = 'ADMIN';
    if (scenario === 'blokiran') user.isBlocked = true;
    const result = await get(cookie);
    assert.equal(result.status, ['ADMIN', 'blokiran'].includes(scenario) ? 403 : 401);
    assert.equal(typeof JSON.parse(result.text).error, 'string');
    assert.equal(result.text.includes('BEGIN:VCALENDAR'), false);
    assert.equal(calls.queries, 0);
    assert.equal(calls.generator, 0);
  });
}

for (const failure of ['query', 'serialize']) {
  test(`Napaka ${failure} ostane JSON 500, ne 204 ali datoteka`, async () => {
    failAt = failure;
    const result = await get();
    assert.equal(result.status, 500);
    assert.match(result.headers.get('content-type'), /^application\/json/);
    assert.equal(typeof JSON.parse(result.text).error, 'string');
    assert.equal(result.headers.get('content-disposition'), null);
  });
}

test('T05: oba uporabnika prejmeta samo svoje tekme v domači in gostujoči veji', async () => {
  const own = (id, member) => ({
    ...team(id), members: [{ userId: member }],
    captain: { email: 'zasebni-kontakt@example.invalid' },
  });
  const outsider = own('Z', OTHER);
  rows = [
    match(1, { homeTeam: own('A', USER), awayTeam: outsider }),
    match(2, { homeTeam: outsider, awayTeam: own('B', USER) }),
    match(3, { homeTeam: outsider, awayTeam: outsider }),
  ];
  const first = await get();
  assert.equal(first.status, 200);
  assert.deepEqual(ids(first.text), [match(1).id, match(2).id]);
  assert.equal(first.text.includes('zasebni-kontakt'), false);
  // Za drugega uporabnika sta prvi dve ekipi tuji; tekmi morata odpasti.
  rows[0].awayTeam = own('X', USER);
  rows[1].homeTeam = own('Y', USER);
  user.id = OTHER;
  const second = await get(token({ subject: OTHER }));
  assert.equal(second.status, 200);
  assert.deepEqual(ids(second.text), [match(3).id]);
});

test('T05: query z drugim uporabnikom, ekipo ali vlogo ne razširi izvoza', async () => {
  rows = [match(1), match(2, {
    homeTeam: { ...team('X'), members: [{ userId: OTHER }] },
    awayTeam: { ...team('Y'), members: [{ userId: OTHER }] },
  })];
  const result = await get(token(), `?userId=${OTHER}&teamId=X&role=ADMIN`);
  assert.equal(result.status, 200);
  assert.deepEqual(ids(result.text), [match(1).id]);
});

test('T05: šteje trenutno članstvo, ne kapetanstvo ali zgodovinski čas', async () => {
  const old = new Date('2020-01-01T10:00:00Z');
  rows = [match(1, { scheduledAt: old,
    homeTeam: { ...team('A'), captainId: USER, members: [] },
    awayTeam: { ...team('B'), members: [] },
  })];
  assert.equal((await get()).status, 204);
  rows[0].homeTeam.members.push({ userId: USER, joinedAt: NOW });
  const joined = await get();
  assert.equal(joined.status, 200);
  assert.deepEqual(ids(joined.text), [match(1).id]);
  rows[0].homeTeam.members = [];
  assert.equal((await get()).status, 204);
  rows[0].awayTeam.members.push({ userId: USER, joinedAt: NOW });
  assert.deepEqual(ids((await get()).text), [match(1).id]);
  rows[0].awayTeam.members = [];
  assert.equal((await get()).status, 204);
});

test('T05: ADMIN ne more izvoziti niti z veljavnim članstvom in query vlogo', async () => {
  user.role = 'ADMIN';
  const result = await get(token(), '?role=PLAYER');
  assert.equal(result.status, 403);
  assert.equal(calls.queries, 0);
  assert.equal(result.text.includes('BEGIN:VCALENDAR'), false);
});

test('T10: varen HTTP vzorec vsebuje dve pričakovani tekmi in pravilen UTF-8 zapis', async () => {
  const longName = 'Čebelice ' + 'Šport Žalec '.repeat(9);
  rows = [
    match(1, {
      scheduledAt: new Date('2030-07-01T10:00:00Z'),
      homeTeam: { ...team('A'), name: 'Črni, beli; Orli' },
      awayTeam: { ...team('B'), name: 'Škofja Loka' },
      tournament: { status: 'IN_PROGRESS', location: 'Dvorana: Žalec, vhod A; sever' },
    }),
    match(2, {
      scheduledAt: new Date('2030-12-31T23:30:00Z'),
      homeTeam: { ...team('C'), name: longName },
      awayTeam: { ...team('D'), name: 'Zmaji' },
      tournament: { status: 'FINISHED', location: 'Igrišče \\ center\nLjubljana' },
    }),
    match(3, { scheduledAt: null }),
    match(4, { awayTeamId: null, awayTeam: null,
      tournament: { status: 'IN_PROGRESS', format: 'SINGLE_ELIMINATION', location: 'Kraj' } }),
    match(5, { status: 'CANCELLED' }),
    match(6, { round: 2, homeTeamId: null, homeTeam: null }),
    match(7, { tournament: { status: 'DRAFT', location: 'Kraj' } }),
    match(8, { tournament: { status: 'CANCELLED', location: 'Kraj' } }),
  ];
  const result = await get();
  assert.equal(result.status, 200);
  assert.deepEqual(ids(result.text), [match(1).id, match(2).id]);
  assert.equal(result.text.includes('\uFFFD'), false);
  assert.deepEqual(Buffer.from(result.text, 'utf8'), result.bytes);
  assert.equal(result.text.startsWith('BEGIN:VCALENDAR\r\n'), true);
  assert.equal(result.text.endsWith('END:VCALENDAR\r\n'), true);
  assert.equal(result.text.replace(/\r\n/g, '').includes('\n'), false);
  for (const line of result.text.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  const logical = result.text.replace(/\r\n /g, '');
  assert.ok(logical.includes('SUMMARY:Črni\\, beli\\; Orli vs Škofja Loka\r\n'));
  assert.ok(logical.includes(`SUMMARY:${longName} vs Zmaji\r\n`));
  assert.ok(logical.includes('LOCATION:Dvorana: Žalec\\, vhod A\\; sever\r\n'));
  assert.ok(logical.includes('LOCATION:Igrišče \\\\ center\\nLjubljana\r\n'));
  assert.ok(logical.includes('DTSTART:20300701T100000Z\r\nDTEND:20300701T110000Z'));
  assert.ok(logical.includes('DTSTART:20301231T233000Z\r\nDTEND:20310101T003000Z'));

  // Izrecen testni opt-in: nespremenjeni bajti dejanskega HTTP odgovora ostanejo
  // samo v novem OS začasnem imeniku. Običajni testi ne ustvarjajo artefaktov.
  if (process.env.US15_WRITE_SAMPLE === '1') {
    const directory = mkdtempSync(join(tmpdir(), 'turnirhub-us15-'));
    const filename = join(directory, 'turnirhub-tekme.ics');
    writeFileSync(filename, result.bytes);
    writeFileSync(join(directory, 'expected.json'), JSON.stringify({
      source: 'GET /api/teams/calendar.ics, pravi Express in JWT, pomnilniski Prisma',
      events: rows.slice(0, 2).map((row) => ({
        uid: `match-${row.id}@turnirhub`,
        summary: `${row.homeTeam.name} vs ${row.awayTeam.name}`,
        location: row.tournament.location,
        start: row.scheduledAt.toISOString(),
        end: new Date(+row.scheduledAt + 3600000).toISOString(),
      })),
      excludedMatchIds: rows.slice(2).map((row) => row.id),
      manualImportVerified: false,
    }, null, 2), 'utf8');
    console.log(`US15 vzorec za T13: ${filename}`);
  }
});
