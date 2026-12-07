import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { ApiClient, ApiError, readConfig } from './apiClient.js';
import { createServer } from './server.js';

try {
  const config = readConfig(process.env);
  serveStdio(() => createServer(new ApiClient(config)), {
    onerror: () => { process.stderr.write('Napaka povezave MCP.\n'); },
  });
} catch (error) {
  process.stderr.write(`${error instanceof ApiError ? error.message : 'Zagon MCP strežnika ni uspel.'}\n`);
  process.exitCode = 1;
}
