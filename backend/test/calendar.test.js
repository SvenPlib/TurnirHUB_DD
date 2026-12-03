const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generateCalendar } = require('../src/lib/calendar');

const NOW = new Date('2030-01-01T12:00:00Z');
const ID = '10000000-0000-4000-8000-000000000001';
function match(overrides = {}) {
  return {
    id: ID, scheduledAt: new Date('2030-02-03T14:30:00Z'),
    homeTeam: { name: 'Orli' }, awayTeam: { name: 'Sokoli' },
    tournament: { location: 'Ljubljana' }, ...overrides,
  };
}
const unfold = (text) => text.replace(/\r\n /g, '');
const uid = (text) => unfold(text).match(/^UID:(.+)$/m)[1].trim();

test('SK2: celoten koledar ima zahtevana polja in 60 minut trajanja', () => {
  const row = match();
  const before = structuredClone(row);
  assert.equal(generateCalendar([row], NOW), [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TurnirHUB//Calendar Export//SL',
    'BEGIN:VEVENT', `UID:match-${ID}@turnirhub`, 'DTSTAMP:20300101T120000Z',
    'DTSTART:20300203T143000Z', 'DTEND:20300203T153000Z',
    'SUMMARY:Orli vs Sokoli', 'LOCATION:Ljubljana', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n'));
  assert.deepEqual(row, before);
});

test('SK2: UID je stabilen ob ponovitvi, spremembi imena in časa', () => {
  const first = generateCalendar([match()], NOW);
  assert.equal(uid(first), uid(generateCalendar([match()], new Date('2031-01-01Z'))));
  assert.equal(uid(first), uid(generateCalendar([match({
    scheduledAt: new Date('2031-01-01Z'), homeTeam: { name: 'Novo ime' },
  })], NOW)));
  const secondId = '10000000-0000-4000-8000-000000000002';
  const multiple = generateCalendar([match(), match({ id: secondId })], NOW);
  assert.equal((multiple.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.ok(multiple.includes(`UID:match-${secondId}@turnirhub`));
  assert.notEqual(uid(first), uid(generateCalendar([match({ id: secondId })], NOW)));
});

for (const [start, expectedStart, end] of [
  ['2030-12-31T23:30:00.999Z', '20301231T233000Z', '20310101T003000Z'],
  ['2030-02-03T23:30:00Z', '20300203T233000Z', '20300204T003000Z'],
  ['2030-03-31T01:30:00+01:00', '20300331T003000Z', '20300331T013000Z'],
  ['2030-10-27T02:30:00+02:00', '20301027T003000Z', '20301027T013000Z'],
  ['2030-07-01T12:30:00+02:00', '20300701T103000Z', '20300701T113000Z'],
]) {
  test(`P4/P5: UTC in prehod časa ${start}`, () => {
    const text = generateCalendar([match({ scheduledAt: new Date(start) })], NOW);
    assert.ok(text.includes(`DTSTART:${expectedStart}\r\n`));
    assert.ok(text.includes(`DTEND:${end}\r\n`));
  });
}

test('P6: prazen ali neveljaven vhod ne ustvari navideznega koledarja', () => {
  for (const rows of [[], null, [match({ scheduledAt: null })],
    [match({ scheduledAt: new Date('invalid') })], [match({ homeTeam: null })],
    [match({ awayTeam: null })], [match({ id: 'x\r\nBEGIN:VEVENT' })]]) {
    assert.throws(() => generateCalendar(rows, NOW));
  }
  assert.throws(() => generateCalendar([match()], new Date('invalid')));
});

test('SK4: TEXT ohrani šumnike in pravilno ubeži ločila ter vse prelome', () => {
  const text = generateCalendar([match({
    homeTeam: { name: 'Črni, beli; \\ Orli' }, awayTeam: { name: 'ŠŽ' },
    tournament: { location: 'Dvorana: A\r\nB\rC\nBEGIN:VEVENT' },
  })], NOW);
  const logical = unfold(text);
  assert.ok(logical.includes('SUMMARY:Črni\\, beli\\; \\\\ Orli vs ŠŽ\r\n'));
  assert.ok(logical.includes('LOCATION:Dvorana: A\\nB\\nC\\nBEGIN:VEVENT\r\n'));
  assert.equal(logical.split('\r\n').filter((line) => line === 'BEGIN:VEVENT').length, 1);
});

test('SK4: UTF-8 vrstice imajo največ 75 oktetov in se sestavijo brez izgube', () => {
  for (const name of ['a'.repeat(67), 'a'.repeat(68), 'a'.repeat(66) + 'č',
    'Ž😀č'.repeat(90)]) {
    const text = generateCalendar([match({ homeTeam: { name } })], NOW);
    assert.equal(text.charCodeAt(0), 'B'.charCodeAt(0));
    assert.ok(text.endsWith('\r\n'));
    assert.equal(text.replace(/\r\n/g, '').includes('\n'), false);
    assert.equal(text.replace(/\r\n/g, '').includes('\r'), false);
    for (const line of text.split('\r\n')) {
      assert.ok(Buffer.byteLength(line, 'utf8') <= 75);
      assert.equal(Buffer.from(line).toString('utf8'), line);
      assert.equal(line.includes('\uFFFD'), false);
    }
    assert.ok(unfold(text).includes(`SUMMARY:${name} vs Sokoli\r\n`));
  }
  // LOCATION: je 9 oktetov: 66 znakov doseže točno 75, 67 zahteva prepogib.
  const exact = generateCalendar([match({ tournament: { location: 'a'.repeat(66) } })], NOW);
  assert.ok(exact.includes(`LOCATION:${'a'.repeat(66)}\r\nEND:VEVENT`));
  const over = generateCalendar([match({ tournament: { location: 'a'.repeat(67) } })], NOW);
  assert.ok(over.includes(`LOCATION:${'a'.repeat(66)}\r\n a\r\n`));
});
