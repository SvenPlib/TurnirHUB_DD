import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClient, readConfig } from '../dist/apiClient.js';

export const id = '11111111-1111-1111-1111-111111111111';
export const team = { id, name: 'Test', sport: 'Nogomet', captainId: id, members: [{ userId: id, displayName: 'Igralec', isCaptain: true, email: 'zasebno@example.test' }] };
export const config = readConfig({ TURNIRHUB_AGENT_EMAIL: ' AGENT@example.test ', TURNIRHUB_AGENT_PASSWORD: ' izmisljeno ' });
export const json = (body, status = 200, headers) => new Response(JSON.stringify(body), { status, headers });
export function fixture(handler, signalFactory) {
  const calls = [];
  const api = new ApiClient(config, async (url, options) => {
    calls.push({ url, ...options });
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    if (url.endsWith('/login')) {
      assert.deepEqual(JSON.parse(options.body), { email: 'agent@example.test', password: ' izmisljeno ' });
      const headers = new Headers();
      headers.append('Set-Cookie', 'other=abc; Expires=Wed, 01 Jan 2030 00:00:00 GMT');
      headers.append('Set-Cookie', 'token=fake-token; HttpOnly; Path=/');
      return json({ user: { id, role: 'PLAYER' } }, 200, headers);
    }
    assert.equal(options.headers.Cookie, 'token=fake-token');
    return handler(url, options);
  }, signalFactory);
  return { api, calls };
}

test('konfiguracija omeji origin in ne razkrije vrednosti', () => {
  assert.equal(config.password, ' izmisljeno ');
  assert.equal(config.apiUrl, 'http://localhost:3000');
  for (const value of ['https://localhost', 'http://example.test', 'http://localhost/a', 'http://u:p@localhost', 'http://localhost/?a=1', 'http://localhost/#a']) {
    assert.throws(() => readConfig({ TURNIRHUB_AGENT_EMAIL: 'a', TURNIRHUB_AGENT_PASSWORD: 'secret', TURNIRHUB_API_URL: value }), error => !error.message.includes(value) && !error.message.includes('secret'));
  }
  assert.equal(readConfig({ TURNIRHUB_AGENT_EMAIL: 'a', TURNIRHUB_AGENT_PASSWORD: 'x', TURNIRHUB_API_URL: 'http://127.0.0.1:3000/' }).apiUrl, 'http://127.0.0.1:3000');
  assert.throws(() => readConfig({}), /TURNIRHUB_AGENT_EMAIL/);
});

test('sočasna branja delijo prijavo in odstranijo e-pošto', async () => {
  const { api, calls } = fixture(() => json({ teams: [team] }));
  const results = await Promise.all([api.listMyTeams(), api.listMyTeams()]);
  assert.equal(calls.filter(c => c.url.endsWith('/login')).length, 1);
  assert.equal(results[0].teams[0].members[0].email, undefined);
});

test('get_team vrne varne podrobnosti in pravilen UUID', async () => {
  const { api, calls } = fixture(url => {
    assert.ok(url.endsWith(`/api/teams/${id}`));
    return json({ team });
  });
  const result = await api.getTeam(id);
  assert.equal(result.team.id, id);
  assert.equal(result.team.members[0].email, undefined);
  assert.equal(calls.length, 2);
});

test('navadni član ponovno uporabi ekipo; velika in mala črka se razlikujeta', async () => {
  const existing = { ...team, captainId: '22222222-2222-2222-2222-222222222222', members: [{ userId: id, displayName: 'Član', isCaptain: false }] };
  const { api, calls } = fixture((url, options) => options.method === 'POST' ? json({ team: { ...team, name: 'test' } }, 201) : json({ teams: [existing] }));
  assert.equal((await api.createTeam({ name: 'Test', sport: 'Nogomet' })).created, false);
  assert.equal(calls.length, 2);
  assert.equal((await api.createTeam({ name: 'test', sport: 'Nogomet' })).created, true);
  assert.equal(calls.length, 4);
});

test('401 ne ponovi zahteve; naslednji klic se znova prijavi', async () => {
  let first = true;
  const { api, calls } = fixture(() => { if (first) { first = false; return json({}, 401); } return json({ teams: [] }); });
  await assert.rejects(api.listMyTeams(), { code: 'AUTH_REQUIRED' });
  assert.equal(calls.length, 2);
  await api.listMyTeams();
  assert.equal(calls.length, 4);
});

for (const status of [400, 403, 404, 500]) test(`HTTP ${status} je varna napaka`, async () => {
  const { api, calls } = fixture(() => json({ error: 'SECRET', fields: { name: 'SECRET', password: 'SECRET' } }, status));
  await assert.rejects(api.getTeam(id), error => error.details.status === status && !JSON.stringify(error).includes('SECRET'));
  assert.equal(calls.length, 2);
});

for (const response of [() => new Response('SECRET'), () => json({ teams: [{}] }), () => { throw Error('SECRET'); }]) test('neveljaven odgovor ali omrežna napaka ostane varna', async () => {
  const { api } = fixture(response);
  await assert.rejects(api.listMyTeams(), error => !JSON.stringify(error).includes('SECRET'));
});

for (const role of ['ORGANIZER', 'ADMIN', 'PLAYER']) test(`prijava ${role} brez ustrezne pogodbe ne ustvari seje`, async () => {
  const api = new ApiClient(config, async () => json({ user: { id, role } }));
  await assert.rejects(api.listMyTeams(), { code: role === 'PLAYER' ? 'CONTRACT' : 'FORBIDDEN' });
});

test('sočasno ustvarjanje ustvari eno ekipo in naslednjič vrne created:false', async () => {
  let teams = [];
  const { api, calls } = fixture((url, options) => {
    if (options.method === 'POST') { assert.deepEqual(JSON.parse(options.body), { name: 'Test', sport: 'Nogomet' }); teams = [team]; return json({ team }, 201); }
    return json({ teams });
  });
  const results = await Promise.all([api.createTeam({ name: ' Test ', sport: ' Nogomet ' }), api.createTeam({ name: 'Test', sport: 'Nogomet' })]);
  assert.deepEqual(results.map(r => r.created), [true, false]);
  assert.equal(calls.filter(c => c.method === 'POST' && !c.url.endsWith('/login')).length, 1);
});

test('več ujemanj in neuspešen predhodni GET ne ustvarita ekipe', async () => {
  for (const response of [() => json({ teams: [team, { ...team, id: '22222222-2222-2222-2222-222222222222' }] }), () => json({}, 403)]) {
    const { api, calls } = fixture(response);
    await assert.rejects(api.createTeam({ name: 'Test', sport: 'Nogomet' }));
    assert.equal(calls.length, 2);
  }
});

for (const fail of [() => json({}, 500), () => new Response('SECRET', { status: 201 }), () => json({}, 201), () => { throw Error('SECRET'); }]) test('negotov POST se ne ponovi in vrsta ostane uporabna', async () => {
  const { api, calls } = fixture((url, options) => options.method === 'POST' ? fail() : json({ teams: [] }));
  await assert.rejects(api.createTeam({ name: 'Test', sport: 'Nogomet' }), error => error.details.outcomeUnknown === true && !JSON.stringify(error).includes('SECRET'));
  assert.equal(calls.length, 3);
  assert.deepEqual(await api.listMyTeams(), { teams: [] });
  await assert.rejects(api.createTeam({ name: 'Test', sport: 'Nogomet' }));
  assert.equal(calls.length, 6);
});

test('prekinitev uporablja signal in ne razkrije izjeme', async () => {
  const api = new ApiClient(config, async (url, options) => { options.signal.throwIfAborted(); }, () => AbortSignal.abort(Error('SECRET')));
  await assert.rejects(api.listMyTeams(), error => error.code === 'TIMEOUT' && !JSON.stringify(error).includes('SECRET'));
});
