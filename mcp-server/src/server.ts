import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import { ApiClient, ApiError, createInput, uuid } from './apiClient.js';
import { modelAndRules, resourceUri } from './modelAndRules.js';

export const listInput = z.strictObject({});
export const getInput = z.strictObject({ teamId: uuid });
export { createInput };

export async function toolResult(operation: () => Promise<unknown>) {
  try { return { content: [{ type: 'text' as const, text: JSON.stringify(await operation()) }] }; }
  catch (error) {
    const safe = error instanceof ApiError ? error : new ApiError('INTERNAL', 'Operacije ni bilo mogoče izvesti.');
    return { isError: true, content: [{ type: 'text' as const, text: JSON.stringify(safe) }] };
  }
}

export function createServer(api: Pick<ApiClient, 'listMyTeams' | 'getTeam' | 'createTeam'>) {
  const server = new McpServer({ name: 'turnirhub', version: '0.1.0' });
  server.registerTool('list_my_teams', {
    description: 'Vrne ekipe prijavljenega uporabnika brez e-poštnih naslovov članov.',
    inputSchema: listInput, annotations: { readOnlyHint: true },
  }, () => toolResult(() => api.listMyTeams()));
  server.registerTool('get_team', {
    description: 'Prebere ekipo po UUID. Dostop imajo samo člani ekipe.',
    inputSchema: getInput, annotations: { readOnlyHint: true },
  }, ({ teamId }) => toolResult(() => api.getTeam(teamId)));
  server.registerTool('create_team', {
    description: 'Ustvari ekipo ali vrne eno obstoječo ujemajočo ekipo (created:false), tudi pri navadnem članstvu. Primerjava imena in športa po trim razlikuje velikost črk. Več ujemanj je napaka. Po negotovem izidu uporabi list_my_teams.',
    inputSchema: createInput, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, input => toolResult(() => api.createTeam(input)));
  server.registerResource('model-and-rules', resourceUri, { mimeType: 'text/markdown', description: 'Podatkovni model in pravila TurnirHUB.' }, async () => ({
    contents: [{ uri: resourceUri, mimeType: 'text/markdown', text: modelAndRules }],
  }));
  return server;
}
