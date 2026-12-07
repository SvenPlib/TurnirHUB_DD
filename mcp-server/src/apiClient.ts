import * as z from 'zod/v4';

export const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
export const createInput = z.strictObject({ name: z.string().trim().min(1).max(60), sport: z.string().trim().min(1) });
const teamSchema = z.object({
  id: uuid, name: z.string(), sport: z.string(), captainId: uuid,
  members: z.array(z.object({ userId: uuid, displayName: z.string(), isCaptain: z.boolean() })),
});
export type Config = { apiUrl: string; email: string; password: string };
export class ApiError extends Error {
  constructor(public code: string, message: string, public details: Record<string, unknown> = {}) { super(message); }
  toJSON() { return { error: this.message, code: this.code, ...this.details }; }
}
export function readConfig(env: NodeJS.ProcessEnv): Config {
  for (const key of ['TURNIRHUB_AGENT_EMAIL', 'TURNIRHUB_AGENT_PASSWORD']) {
    if (!env[key] || (key.endsWith('EMAIL') && !env[key]?.trim())) throw new ApiError('CONFIG', `Manjka ${key}.`);
  }
  const origin = env.TURNIRHUB_API_URL ?? 'http://localhost:3000';
  let url: URL;
  try { url = new URL(origin); }
  catch { throw new ApiError('CONFIG', 'Neveljaven TURNIRHUB_API_URL.'); }
  // Preverimo tudi zapis pred URL normalizacijo (npr. /a/.., 127.1 ali prazen ?).
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(origin) || url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new ApiError('CONFIG', 'TURNIRHUB_API_URL mora biti lokalni HTTP origin.');
  }
  return { apiUrl: url.origin, email: env.TURNIRHUB_AGENT_EMAIL!.trim().toLowerCase(), password: env.TURNIRHUB_AGENT_PASSWORD! };
}

export class ApiClient {
  private cookie?: string;
  private userId?: string;
  private loginPromise?: Promise<void>;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private config: Config, private fetcher: typeof fetch = fetch,
    private signalFactory: () => AbortSignal = () => AbortSignal.timeout(10_000)) {}

  private async request(path: string, method: string, expected: number, body?: unknown, cookie?: string) {
    const writing = method === 'POST' && path === '/api/teams';
    const uncertain = () => new ApiError('OUTCOME_UNKNOWN', 'Izid ustvarjanja ni znan. Pred novim ustvarjanjem uporabi list_my_teams.', { outcomeUnknown: true });
    const signal = this.signalFactory();
    let receivedResponse = false;
    try {
      const response = await this.fetcher(`${this.config.apiUrl}${path}`, {
        method, redirect: 'error', signal,
        headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      receivedResponse = true;
      if (response.status === 401) { this.cookie = undefined; this.userId = undefined; }
      if (response.status !== expected) {
        if (writing && (response.status >= 500 || response.ok)) throw uncertain();
        const codes: Record<number, [string, string]> = {
          400: ['VALIDATION', 'Neveljavni podatki.'], 401: ['AUTH_REQUIRED', 'Potrebna je prijava; preveri račun in poverilnice.'],
          403: ['FORBIDDEN', 'Dostop je zavrnjen; preveri blokado, vlogo in članstvo.'], 404: ['NOT_FOUND', 'Ekipa ne obstaja.'],
        };
        const [code, message] = codes[response.status] ?? ['HTTP_ERROR', 'Zahteva API ni uspela.'];
        const fields: Record<string, string> = {};
        if (response.status === 400) {
          const data = await response.json().catch(() => null);
          // Nadzorovana besedila: poljubna API vsebina ne sme razkriti skrivnosti.
          if (data?.fields?.name) fields.name = 'Ime ekipe mora imeti od 1 do 60 znakov.';
          if (data?.fields?.sport) fields.sport = 'Vnesite šport.';
        }
        throw new ApiError(code, message, { status: response.status, ...(Object.keys(fields).length ? { fields } : {}) });
      }
      let data: unknown;
      try { data = await response.json(); }
      catch {
        if (signal.aborted) throw signal.reason;
        if (writing) throw uncertain();
        throw new ApiError('INVALID_JSON', 'API je vrnil neveljaven JSON.', { status: response.status });
      }
      return { data, headers: response.headers };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (writing) throw uncertain();
      if (signal.aborted) throw new ApiError('TIMEOUT', 'Zahteva API je bila prekinjena ali je presegla časovno omejitev.');
      throw new ApiError(receivedResponse ? 'CONTRACT' : 'NETWORK', receivedResponse ? 'API je vrnil neveljaven odgovor.' : 'API ni dosegljiv ali je zavrnil povezavo oziroma preusmeritev.');
    }
  }

  private async authenticate() {
    if (this.cookie) return;
    if (!this.loginPromise) {
      this.loginPromise = (async () => {
        const { data, headers } = await this.request('/api/auth/login', 'POST', 200, { email: this.config.email, password: this.config.password });
        const parsed = z.object({ user: z.object({ id: uuid, role: z.string() }) }).safeParse(data);
        if (!parsed.success) throw new ApiError('CONTRACT', 'Neveljaven odgovor prijave.');
        if (parsed.data.user.role !== 'PLAYER') throw new ApiError('FORBIDDEN', 'Adapter zahteva namenski račun PLAYER.');
        const tokens = headers.getSetCookie().map(value => value.split(';', 1)[0].trim()).filter(value => value.startsWith('token='));
        if (tokens.length !== 1 || !/^token=[\x21\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]+$/.test(tokens[0])) throw new ApiError('CONTRACT', 'Prijava ni vrnila veljavnega piškotka token.');
        this.userId = parsed.data.user.id;
        this.cookie = tokens[0];
      })().finally(() => { this.loginPromise = undefined; });
    }
    await this.loginPromise;
  }
  async listMyTeams() {
    await this.authenticate();
    const { data } = await this.request('/api/teams/mine', 'GET', 200, undefined, this.cookie);
    const parsed = z.object({ teams: z.array(teamSchema) }).safeParse(data);
    if (!parsed.success) throw new ApiError('CONTRACT', 'Neveljaven odgovor seznama ekip.');
    return parsed.data;
  }
  async getTeam(teamId: string) {
    const normalizedId = uuid.parse(teamId).toLowerCase();
    await this.authenticate();
    const { data } = await this.request(`/api/teams/${normalizedId}`, 'GET', 200, undefined, this.cookie);
    const parsed = z.object({ team: teamSchema }).safeParse(data);
    if (!parsed.success || parsed.data.team.id.toLowerCase() !== normalizedId) throw new ApiError('CONTRACT', 'Neveljaven odgovor ekipe.');
    return parsed.data;
  }
  async createTeam(input: { name: string; sport: string }) {
    const values = createInput.parse(input);
    const operation = this.queue.then(async () => {
      const { teams } = await this.listMyTeams();
      const matches = teams.filter(team => team.name.trim() === values.name && team.sport.trim() === values.sport);
      if (matches.length > 1) throw new ApiError('AMBIGUOUS_TEAM', 'Več ekip ima enako ime in šport.', { candidates: matches.map(team => team.id) });
      if (matches.length === 1) return { team: matches[0], created: false };
      const { data } = await this.request('/api/teams', 'POST', 201, values, this.cookie);
      const parsed = z.object({ team: teamSchema }).safeParse(data);
      if (!parsed.success || parsed.data.team.captainId !== this.userId || parsed.data.team.name !== values.name || parsed.data.team.sport !== values.sport) {
        throw new ApiError('OUTCOME_UNKNOWN', 'Izid ustvarjanja ni znan. Uporabi list_my_teams.', { outcomeUnknown: true });
      }
      return { ...parsed.data, created: true };
    });
    this.queue = operation.catch(() => {});
    return operation;
  }
}
