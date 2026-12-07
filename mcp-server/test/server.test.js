import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { ApiClient, readConfig } from '../dist/apiClient.js';
import { createServer } from '../dist/server.js';
import { InMemoryTransport } from '@modelcontextprotocol/server';

// Testni JSON-RPC gonilnik; ne nadomešča zahtevanega preverjanja z uradnim SDK odjemalcem.
function rpc(send) {
  let id = 0;
  const pending = new Map();
  return {
    receive(message) { if (message.id !== undefined) { const resolve = pending.get(message.id); pending.delete(message.id); resolve?.(message); } },
    call(method, params = {}) {
      return new Promise((resolve, reject) => {
        const requestId = ++id;
        const timer = setTimeout(() => { pending.delete(requestId); reject(Error(`Timeout: ${method}`)); }, 3000);
        pending.set(requestId, result => { clearTimeout(timer); resolve(result); });
        Promise.resolve(send({ jsonrpc: '2.0', id: requestId, method, params })).catch(reject);
      });
    },
  };
}
async function initialize(client, send) {
  const response = await client.call('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  assert.ok(response.result);
  await send({ jsonrpc: '2.0', method: 'notifications/initialized' });
}
test('MCP seznam, statični vir in stroge sheme brez HTTP učinkov', async t => {
  let calls = 0;
  const api = new ApiClient(readConfig({ TURNIRHUB_AGENT_EMAIL: 'test@example.test', TURNIRHUB_AGENT_PASSWORD: 'fake' }), async () => { calls++; throw Error('SECRET'); });
  const server = createServer(api);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = rpc(message => clientTransport.send(message));
  clientTransport.onmessage = message => client.receive(message);
  t.after(() => server.close());
  await server.connect(serverTransport);
  await clientTransport.start();
  await initialize(client, message => clientTransport.send(message));
  const tools = (await client.call('tools/list')).result.tools;
  assert.deepEqual(tools.map(tool => tool.name).sort(), ['create_team', 'get_team', 'list_my_teams']);
  const uri = 'turnirhub://docs/model-and-rules';
  assert.equal((await client.call('resources/list')).result.resources[0].uri, uri);
  const resource = (await client.call('resources/read', { uri })).result.contents[0];
  assert.equal(resource.mimeType, 'text/markdown');
  assert.match(resource.text, /AMBIGUOUS_TEAM/);
  for (const [name, args] of [['list_my_teams', { extra: 1 }], ['get_team', { teamId: 'bad' }], ['create_team', { name: '', sport: 'x' }], ['create_team', { name: 'a'.repeat(61), sport: 'x' }], ['create_team', { name: 'x', sport: ' ' }], ['create_team', { name: 'x', sport: 'x', extra: 1 }]]) {
    const response = await client.call('tools/call', { name, arguments: args });
    assert.ok(response.error || response.result?.isError);
  }
  assert.equal(calls, 0);
  const failure = (await client.call('tools/call', { name: 'list_my_teams', arguments: {} })).result;
  assert.equal(failure.isError, true);
  assert.equal(JSON.stringify(failure).includes('SECRET'), false);
  api.listMyTeams = async () => ({ teams: [] });
  api.getTeam = async teamId => ({ team: { id: teamId } });
  api.createTeam = async input => ({ team: input, created: true });
  for (const [name, args, expected] of [
    ['list_my_teams', {}, { teams: [] }],
    ['get_team', { teamId: '11111111-1111-1111-1111-111111111111' }, { team: { id: '11111111-1111-1111-1111-111111111111' } }],
    ['create_team', { name: ' x ', sport: ' y ' }, { team: { name: 'x', sport: 'y' }, created: true }],
  ]) {
    const response = (await client.call('tools/call', { name, arguments: args })).result;
    assert.ok(!response.isError);
    assert.deepEqual(JSON.parse(response.content[0].text), expected);
  }
});

test('stdio proces se inicializira in bere vir brez API-ja', async t => {
  const child = spawn(process.execPath, ['dist/index.js'], { env: { ...process.env, TURNIRHUB_API_URL: 'http://127.0.0.1:1', TURNIRHUB_AGENT_EMAIL: 'test@example.test', TURNIRHUB_AGENT_PASSWORD: 'fake' }, stdio: ['pipe', 'pipe', 'pipe'] });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  const client = rpc(message => child.stdin.write(`${JSON.stringify(message)}\n`));
  const lines = createInterface({ input: child.stdout });
  const stdoutMessages = [];
  lines.on('line', line => {
    const message = JSON.parse(line);
    assert.equal(message.jsonrpc, '2.0');
    stdoutMessages.push(message);
    client.receive(message);
  });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  await initialize(client, message => child.stdin.write(`${JSON.stringify(message)}\n`));
  assert.equal((await client.call('tools/list')).result.tools.length, 3);
  assert.equal((await client.call('resources/list')).result.resources.length, 1);
  assert.ok((await client.call('resources/read', { uri: 'turnirhub://docs/model-and-rules' })).result.contents[0].text);
  const exit = once(child, 'exit');
  child.stdin.end();
  assert.equal((await exit)[0], 0);
  assert.equal(stderr, '');
  assert.equal(stdoutMessages.length, 4);
  assert.ok(stdoutMessages.every(message => message.id !== undefined && message.result !== undefined));
});

test('manjkajoča konfiguracija varno ustavi stdio', async () => {
  const child = spawn(process.execPath, ['dist/index.js'], { env: { ...process.env, TURNIRHUB_AGENT_EMAIL: '', TURNIRHUB_AGENT_PASSWORD: 'SECRET' } });
  let output = '';
  child.stderr.on('data', chunk => { output += chunk; });
  assert.equal((await once(child, 'exit'))[0], 1);
  assert.match(output, /TURNIRHUB_AGENT_EMAIL/);
  assert.equal(output.includes('SECRET'), false);
});
