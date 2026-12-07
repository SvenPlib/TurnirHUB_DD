import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClient, ApiError, readConfig } from '../dist/apiClient.js';
import { listInput, getInput, createInput, toolResult, createServer } from '../dist/server.js';
import { McpServer } from '@modelcontextprotocol/server';

const id = '11111111-1111-1111-1111-111111111111';
const env = { TURNIRHUB_AGENT_EMAIL: ' AGENT@example.test ', TURNIRHUB_AGENT_PASSWORD: ' fictional password ' };
const config = readConfig(env);
const json = (body, status = 200, headers) => new Response(JSON.stringify(body), { status, headers });
function login(cookies = ['token=fictional-session; Expires=Wed, 01 Jan 2030 00:00:00 GMT; HttpOnly; Path=/'], user = { id, role: 'PLAYER' }) {
  const headers = new Headers();
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return json({ user }, 200, headers);
}

test('T03 zavrne normalizirane poti, alternativne gostitelje in prazne komponente URL', () => {
  for (const origin of ['http://127.1', 'http://2130706433', 'http://localhost/a/..', 'http://localhost/?', 'http://localhost/#', 'http://@localhost', ' http://localhost', 'http://localhost\\']) {
    assert.throws(() => readConfig({ ...env, TURNIRHUB_API_URL: origin }), { code: 'CONFIG' });
  }
  for (const key of ['TURNIRHUB_AGENT_EMAIL', 'TURNIRHUB_AGENT_PASSWORD']) {
    assert.throws(() => readConfig({ ...env, [key]: '' }), error => error.code === 'CONFIG' && error.message.includes(key) && !JSON.stringify(error).includes(env.TURNIRHUB_AGENT_PASSWORD));
  }
  assert.equal(config.email, 'agent@example.test');
  assert.equal(config.password, env.TURNIRHUB_AGENT_PASSWORD);
});

test('T04 odložena prijava preveri zahtevo in pošlje samo token par', async () => {
  const calls = [];
  const api = new ApiClient(config, async (url, options) => {
    calls.push({ url, options });
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Accept, 'application/json');
    if (calls.length === 1) {
      assert.equal(url, 'http://localhost:3000/api/auth/login');
      assert.equal(options.method, 'POST');
      assert.equal(options.headers['Content-Type'], 'application/json');
      assert.equal(options.headers.Cookie, undefined);
      assert.deepEqual(JSON.parse(options.body), { email: config.email, password: config.password });
      return login(['other=ignored; Path=/', 'token=fictional-session; Expires=Wed, 01 Jan 2030 00:00:00 GMT; HttpOnly; Path=/']);
    }
    assert.equal(options.headers.Cookie, 'token=fictional-session');
    return json({ teams: [] });
  });
  assert.equal(calls.length, 0);
  assert.deepEqual(await api.listMyTeams(), { teams: [] });
  assert.equal(calls.length, 2);
});

test('T04 neuspešna pogodba ne pusti seje; naslednji klic ponovno prijavi', async () => {
  const failures = [
    () => login([]), () => login(['token=']),
    () => login(['token=valid', 'token=']),
    () => login(['token="invalid"']),
    () => login(['token=valid'], { id: 'bad', role: 'PLAYER' }),
    () => login(['token=valid'], { id, role: 'ADMIN' }),
    () => json({ user: null }), () => json({}, 201),
  ];
  for (const fail of failures) {
    let attempts = 0;
    const api = new ApiClient(config, async (url, options) => {
      if (url.endsWith('/login')) return ++attempts === 1 ? fail() : login();
      assert.equal(options.headers.Cookie, 'token=fictional-session');
      return json({ teams: [] });
    });
    await assert.rejects(api.listMyTeams());
    assert.deepEqual(await api.listMyTeams(), { teams: [] });
    assert.equal(attempts, 2);
  }
});

test('T05 napake ločijo status, JSON, pogodbo, povezavo in časovno omejitev', async () => {
  for (const [response, code, status] of [
    [() => json({}, 400), 'VALIDATION', 400],
    [() => json({}, 401), 'AUTH_REQUIRED', 401],
    [() => json({}, 403), 'FORBIDDEN', 403],
    [() => json({}, 404), 'NOT_FOUND', 404],
    [() => new Response('fictional-secret', { status: 500 }), 'HTTP_ERROR', 500],
    [() => new Response('fictional-secret'), 'INVALID_JSON', 200],
    [() => json({ teams: null }), 'CONTRACT', undefined],
    [() => { throw Error('fictional-secret'); }, 'NETWORK', undefined],
  ]) {
    let calls = 0;
    const api = new ApiClient(config, async () => ++calls === 1 ? login() : response());
    await assert.rejects(api.listMyTeams(), error => {
      assert.equal(error.code, code);
      assert.equal(error.details.status, status);
      assert.equal(JSON.stringify(error).includes('fictional-secret'), false);
      return true;
    });
    assert.equal(calls, 2);
  }
});

test('T05 uporablja 10 sekund za prijavo in branje ter varen timeout med branjem telesa', async t => {
  const durations = [];
  t.mock.method(AbortSignal, 'timeout', milliseconds => {
    durations.push(milliseconds);
    return new AbortController().signal;
  });
  const api = new ApiClient(config, async url => url.endsWith('/login') ? login() : json({ teams: [] }));
  await api.listMyTeams();
  assert.deepEqual(durations, [10_000, 10_000]);

  const controller = new AbortController();
  const timeoutApi = new ApiClient(config, async () => ({ status: 200, json: async () => {
    controller.abort(new DOMException('fictional-secret', 'TimeoutError'));
    controller.signal.throwIfAborted();
  } }), () => controller.signal);
  await assert.rejects(timeoutApi.listMyTeams(), error => error.code === 'TIMEOUT' && !JSON.stringify(error).includes('fictional-secret'));
});

test('T05 HTTP 400 dovoli samo nadzorovana fields.name in fields.sport; 403 ne prijavlja znova', async () => {
  let logins = 0;
  let status = 400;
  const api = new ApiClient(config, async url => {
    if (url.endsWith('/login')) { logins++; return login(); }
    return json({ fields: { name: 'fictional-secret', sport: 'fictional-secret', password: 'fictional-secret' } }, status);
  });
  await assert.rejects(api.listMyTeams(), error => {
    assert.deepEqual(Object.keys(error.details.fields).sort(), ['name', 'sport']);
    return !JSON.stringify(error).includes('fictional-secret');
  });
  status = 403;
  await assert.rejects(api.listMyTeams(), { code: 'FORBIDDEN' });
  await assert.rejects(api.listMyTeams(), { code: 'FORBIDDEN' });
  assert.equal(logins, 1);
});

test('T06 stroge sheme preverijo meje in UUID brez omejitve verzije', () => {
  assert.deepEqual(listInput.parse({}), {});
  assert.equal(listInput.safeParse({ email: 'fictional@example.test' }).success, false);
  assert.deepEqual(createInput.parse({ name: ` ${'a'.repeat(60)} `, sport: ' Nogomet ' }), { name: 'a'.repeat(60), sport: 'Nogomet' });
  for (const input of [{ name: 'a'.repeat(61), sport: 'x' }, { name: ' ', sport: 'x' }, { name: 'x', sport: ' ' }, { name: 'x', sport: 'x', userId: id }]) {
    assert.equal(createInput.safeParse(input).success, false);
  }
  assert.equal(getInput.parse({ teamId: id }).teamId, id);
  for (const input of [{}, { teamId: 'invalid' }, { teamId: id, url: 'http://localhost' }]) assert.equal(getInput.safeParse(input).success, false);
});

test('T06 tovarna ne kliče odjemalca; skupni rezultati varno obravnavajo izjeme', async () => {
  const unexpected = () => { assert.fail('Tovarna ne sme klicati HTTP'); };
  const server = createServer({ listMyTeams: unexpected, getTeam: unexpected, createTeam: unexpected });
  assert.ok(server instanceof McpServer);
  await server.close();
  const success = await toolResult(async () => ({ teams: [] }));
  assert.deepEqual(JSON.parse(success.content[0].text), { teams: [] });
  const failure = await toolResult(async () => { throw Error('fictional-secret'); });
  assert.equal(failure.isError, true);
  assert.equal(JSON.parse(failure.content[0].text).code, 'INTERNAL');
  assert.equal(JSON.stringify(failure).includes('fictional-secret'), false);
  const known = await toolResult(async () => { throw new ApiError('FORBIDDEN', 'Dostop je zavrnjen.', { status: 403 }); });
  assert.equal(JSON.parse(known.content[0].text).status, 403);
});
