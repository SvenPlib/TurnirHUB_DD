import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { ApiClient, readConfig } from '../dist/apiClient.js';
import { createServer } from '../dist/server.js';

const userId = '11111111-1111-1111-1111-111111111111';
const teamId = '22222222-2222-2222-2222-222222222222';
const resourceUri = 'turnirhub://docs/model-and-rules';
const json = (body, status = 200, headers) => new Response(JSON.stringify(body), { status, headers });
const payload = result => {
  assert.equal(result.isError, undefined);
  assert.equal(result.content[0].type, 'text');
  return JSON.parse(result.content[0].text);
};

test('T02: uradni SDK odjemalec komunicira s strežnikom in nadzorovanim REST odjemalcem', { timeout: 10_000 }, async t => {
  const calls = [];
  let teams = [];
  let status = 200;
  const config = readConfig({ TURNIRHUB_AGENT_EMAIL: 'sdk@example.test', TURNIRHUB_AGENT_PASSWORD: 'fictional-password' });
  const api = new ApiClient(config, async (url, options) => {
    calls.push({ url, method: options.method });
    if (url.endsWith('/api/auth/login')) {
      assert.equal(options.method, 'POST');
      return json({ user: { id: userId, role: 'PLAYER' } }, 200, { 'Set-Cookie': 'token=fictional-cookie; HttpOnly; Path=/' });
    }
    assert.equal(options.headers.Cookie, 'token=fictional-cookie');
    if (status !== 200) return json({ error: 'fictional-private-error' }, status);
    if (url.endsWith('/api/teams/mine') && options.method === 'GET') return json({ teams });
    if (url.endsWith('/api/teams') && options.method === 'POST') {
      teams = [{ id: teamId, ...JSON.parse(options.body), captainId: userId,
        members: [{ userId, displayName: 'SDK igralec', isCaptain: true, email: 'fictional-private@example.test' }] }];
      return json({ team: teams[0] }, 201);
    }
    if (url.endsWith(`/api/teams/${teamId}`) && options.method === 'GET') return json({ team: teams[0] });
    assert.fail('Nepričakovana HTTP zahteva');
  });
  const server = createServer(api);
  const client = new Client({ name: 'turnirhub-sdk-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  t.after(async () => { await client.close(); await server.close(); });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  assert.equal(client.getServerVersion().name, 'turnirhub');
  assert.ok(client.getNegotiatedProtocolVersion());

  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ['create_team', 'get_team', 'list_my_teams']);
  assert.equal(tools.find(tool => tool.name === 'list_my_teams').annotations.readOnlyHint, true);
  assert.equal(tools.find(tool => tool.name === 'create_team').annotations.readOnlyHint, false);
  assert.equal((await client.listResources()).resources[0].uri, resourceUri);
  const resource = await client.readResource({ uri: resourceUri });
  assert.equal(resource.contents[0].mimeType, 'text/markdown');
  assert.match(resource.contents[0].text, /AMBIGUOUS_TEAM/);
  for (const rule of ['User', 'TeamMember', 'Tournament', 'Registration', 'scheduledAt', 'CONFIRMED', 'PLAYER', 'ORGANIZER', 'ADMIN', 'created:false', 'outcomeUnknown']) {
    assert.ok(resource.contents[0].text.includes(rule));
  }
  assert.equal(calls.length, 0);

  assert.deepEqual(payload(await client.callTool({ name: 'list_my_teams', arguments: {} })), { teams: [] });
  const created = payload(await client.callTool({ name: 'create_team', arguments: { name: ' SDK ekipa ', sport: ' Nogomet ' } }));
  assert.equal(created.created, true);
  assert.equal(created.team.name, 'SDK ekipa');
  assert.equal(created.team.members[0].email, undefined);
  const details = payload(await client.callTool({ name: 'get_team', arguments: { teamId } }));
  assert.deepEqual(details.team, created.team);
  assert.deepEqual(payload(await client.callTool({ name: 'list_my_teams', arguments: {} })), { teams: [created.team] });
  assert.equal(calls.filter(call => call.url.endsWith('/api/auth/login')).length, 1);
  assert.equal(calls.filter(call => call.url.endsWith('/api/teams') && call.method === 'POST').length, 1);

  const count = calls.length;
  // SDK validacija lahko vrne protokolno napako ali isError glede na dogovorjeni protokol.
  try {
    const invalid = await client.callTool({ name: 'list_my_teams', arguments: { extra: true } });
    assert.equal(invalid.isError, true);
  } catch (error) {
    assert.equal(error.code, -32602);
  }
  assert.equal(calls.length, count);

  status = 403;
  const failure = await client.callTool({ name: 'get_team', arguments: { teamId } });
  assert.equal(failure.isError, true);
  assert.equal(JSON.parse(failure.content[0].text).code, 'FORBIDDEN');
  assert.equal(JSON.parse(failure.content[0].text).status, 403);
  for (const secret of ['fictional-password', 'fictional-cookie', 'fictional-private']) {
    assert.equal(JSON.stringify({ created, details, failure }).includes(secret), false);
  }
});

test('T02: uradni SDK stdio odjemalec zažene zgrajeni strežnik in prebere vir brez prijave', { timeout: 10_000 }, async t => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../dist/index.js', import.meta.url))],
    env: { TURNIRHUB_API_URL: 'http://127.0.0.1:1', TURNIRHUB_AGENT_EMAIL: 'sdk@example.test', TURNIRHUB_AGENT_PASSWORD: 'fictional-password' },
    stderr: 'pipe',
  });
  const client = new Client({ name: 'turnirhub-stdio-sdk-test', version: '1.0.0' });
  const protocolErrors = [];
  client.onerror = error => { protocolErrors.push(error); };
  t.after(() => client.close());
  let stderr = '';
  transport.stderr.on('data', chunk => { stderr += chunk; });
  await client.connect(transport);
  assert.equal(client.getServerVersion().name, 'turnirhub');
  assert.deepEqual((await client.listTools()).tools.map(tool => tool.name).sort(), ['create_team', 'get_team', 'list_my_teams']);
  assert.equal((await client.listResources()).resources[0].uri, resourceUri);
  const resource = await client.readResource({ uri: resourceUri });
  assert.equal(resource.contents[0].uri, resourceUri);
  assert.equal(resource.contents[0].mimeType, 'text/markdown');
  assert.match(resource.contents[0].text, /REST API/);
  await client.close();
  assert.equal(stderr, '');
  assert.deepEqual(protocolErrors, []);
});

// Testiramo celoten MCP -> ApiClient tok; fetch je vedno lokalni dvojnik.
async function connectApi(t, handler, signalFactory) {
  const calls = [];
  const api = new ApiClient(readConfig({ TURNIRHUB_AGENT_EMAIL: 'sdk@example.test', TURNIRHUB_AGENT_PASSWORD: 'fictional-password' }), async (url, options) => {
    calls.push({ url, method: options.method });
    assert.equal(options.redirect, 'error');
    if (url.endsWith('/api/auth/login')) return json({ user: { id: userId, role: 'PLAYER' } }, 200, { 'Set-Cookie': 'token=fictional-cookie; Path=/' });
    assert.equal(options.headers.Cookie, 'token=fictional-cookie');
    return handler(url, options);
  }, signalFactory);
  const server = createServer(api);
  const client = new Client({ name: 'turnirhub-tools-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  t.after(async () => { await client.close(); await server.close(); });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return { client, calls };
}
const sampleTeam = (overrides = {}) => ({
  id: teamId, name: 'Test', sport: 'Nogomet', captainId: userId,
  members: [{ userId, displayName: 'Igralec', isCaptain: true, email: 'fictional-private@example.test' }], ...overrides,
});
const create = (client, name = 'Test', sport = 'Nogomet') => client.callTool({ name: 'create_team', arguments: { name, sport } });
const postCount = calls => calls.filter(call => call.method === 'POST' && call.url.endsWith('/api/teams')).length;

test('T08: SDK get_team sprejme isti UUID ne glede na velikost črk in zavrne drug ID', async t => {
  const lower = 'abcdefab-abcd-abcd-abcd-abcdefabcdef';
  let responseId = lower;
  const { client, calls } = await connectApi(t, url => {
    assert.ok(url.endsWith(`/api/teams/${lower}`));
    return json({ team: sampleTeam({ id: responseId }) });
  });
  for (const [input, output] of [[lower.toUpperCase(), lower], [lower, lower.toUpperCase()]]) {
    responseId = output;
    assert.equal(payload(await client.callTool({ name: 'get_team', arguments: { teamId: input } })).team.id, output);
  }
  responseId = teamId;
  const failure = await client.callTool({ name: 'get_team', arguments: { teamId: lower } });
  assert.equal(failure.isError, true);
  assert.equal(JSON.parse(failure.content[0].text).code, 'CONTRACT');
  assert.equal(calls.length, 4);
});

test('T07–T09: SDK zavrne neveljavne in neznane argumente pred vsakim HTTP učinkom', async t => {
  const { client, calls } = await connectApi(t, () => { assert.fail('Ne sme biti HTTP učinkov'); });
  for (const [name, args] of [
    ['list_my_teams', { userId }], ['get_team', {}], ['get_team', { teamId: 'bad' }],
    ['get_team', { teamId, extra: true }], ['create_team', {}],
    ['create_team', { name: '', sport: 'x' }], ['create_team', { name: ' ', sport: 'x' }],
    ['create_team', { name: 'a'.repeat(61), sport: 'x' }], ['create_team', { name: 'x', sport: ' ' }],
    ['create_team', { name: 'x', sport: 'x', url: 'http://example.test' }],
  ]) {
    const result = await client.callTool({ name, arguments: args }).catch(error => {
      assert.equal(error.code, -32602);
      return null;
    });
    if (result !== null) assert.equal(result.isError, true);
    assert.equal(calls.length, 0);
  }
});

test('T09: SDK ponovno uporabi eno ekipo tudi za navadnega člana; imena razlikujejo črke', async t => {
  const existing = sampleTeam({ captainId: '33333333-3333-3333-3333-333333333333', members: [{ userId, displayName: 'Član', isCaptain: false }] });
  const { client, calls } = await connectApi(t, (url, options) => {
    if (options.method === 'GET') return json({ teams: [existing] });
    assert.equal(url, 'http://localhost:3000/api/teams');
    assert.deepEqual(JSON.parse(options.body), { name: 'test', sport: 'Nogomet' });
    return json({ team: sampleTeam({ name: 'test' }) }, 201);
  });
  const reused = payload(await create(client, ' Test ', ' Nogomet '));
  assert.equal(reused.created, false);
  assert.equal(reused.team.members[0].isCaptain, false);
  assert.equal(postCount(calls), 0);
  assert.equal(payload(await create(client, 'test')).created, true);
  assert.equal(postCount(calls), 1);
});

test('T09: SDK vrne AMBIGUOUS_TEAM s kandidati brez POST; neuspešen GET ne sproži ustvarjanja', async t => {
  let status = 200;
  const otherId = '33333333-3333-3333-3333-333333333333';
  const { client, calls } = await connectApi(t, () => json({ teams: [sampleTeam(), sampleTeam({ id: otherId })], error: 'fictional-private' }, status));
  const ambiguous = await create(client);
  assert.equal(ambiguous.isError, true);
  assert.deepEqual(JSON.parse(ambiguous.content[0].text).candidates, [teamId, otherId]);
  assert.equal(JSON.parse(ambiguous.content[0].text).code, 'AMBIGUOUS_TEAM');
  status = 403;
  assert.equal(JSON.parse((await create(client)).content[0].text).code, 'FORBIDDEN');
  assert.equal(postCount(calls), 0);
});

test('T10: sočasna SDK klica ustvarita eno ekipo in sprostita vrsto', async t => {
  let teams = [];
  const { client, calls } = await connectApi(t, (url, options) => {
    if (options.method === 'GET') return json({ teams });
    assert.deepEqual(JSON.parse(options.body), { name: 'a'.repeat(60), sport: 'Nogomet' });
    teams = [sampleTeam({ name: 'a'.repeat(60) })];
    return json({ team: teams[0] }, 201);
  });
  const results = await Promise.all([create(client, ` ${'a'.repeat(60)} `), create(client, 'a'.repeat(60))]);
  assert.deepEqual(results.map(result => payload(result).created), [true, false]);
  assert.equal(postCount(calls), 1);
});

for (const stage of ['fetch', 'body']) test(`T10: timeout med POST (${stage}) vrne negotov izid brez ponovitve in sprosti vrsto`, async t => {
  let teams = [];
  let controller;
  const { client, calls } = await connectApi(t, (url, options) => {
    if (options.method === 'GET') return json({ teams });
    // Dvojnik je zapis že sprejel, odgovor pa se izgubi oziroma ne pride do konca.
    teams = [sampleTeam()];
    const interrupted = () => new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
      controller.abort(new DOMException('fictional-private-timeout', 'TimeoutError'));
    });
    return stage === 'fetch' ? interrupted() : { status: 201, json: interrupted };
  }, () => { controller = new AbortController(); return controller.signal; });
  const result = await create(client);
  assert.equal(result.isError, true);
  const failure = JSON.parse(result.content[0].text);
  assert.equal(failure.code, 'OUTCOME_UNKNOWN');
  assert.equal(failure.outcomeUnknown, true);
  assert.match(failure.error, /list_my_teams/);
  assert.equal(JSON.stringify(result).includes('fictional-private'), false);
  assert.equal(postCount(calls), 1);
  assert.equal(calls.length, 3);
  // Nov izrecni klic ponovno preveri seznam in uporabi obstoječi zapis.
  assert.equal(payload(await create(client)).created, false);
  assert.equal(postCount(calls), 1);
  assert.equal(calls.length, 4);
});

for (const [status, code] of [[400, 'VALIDATION'], [401, 'AUTH_REQUIRED'], [403, 'FORBIDDEN'], [404, 'NOT_FOUND'], [500, 'HTTP_ERROR']]) {
  test(`T08: SDK ohrani varno napako HTTP ${status}`, async t => {
    const { client, calls } = await connectApi(t, () => json({ error: 'fictional-private', fields: { name: 'fictional-private', password: 'fictional-private' } }, status));
    const result = await client.callTool({ name: 'get_team', arguments: { teamId } });
    assert.equal(result.isError, true);
    const failure = JSON.parse(result.content[0].text);
    assert.equal(failure.code, code);
    assert.equal(failure.status, status);
    assert.equal(JSON.stringify(result).includes('fictional-private'), false);
    assert.equal(calls.length, 2);
  });
}
