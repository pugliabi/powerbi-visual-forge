/** Publishes the test project to a Fabric workspace through the REST API. */
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { PROJECT, type FileMap } from './project.ts';

const FABRIC = 'https://api.fabric.microsoft.com';
const POWERBI = 'https://api.powerbi.com';
const POWERBI_SCOPE = 'https://analysis.windows.net/powerbi/api';

export interface Token { value: string; user: boolean }
export type GetToken = (resource: string) => Promise<Token>;
export interface Published {
  workspaceId: string; modelId: string; reportId: string; webUrl: string; embedUrl: string;
  /** For embedding in the studio. Only a signed-in user's token works there, so a service principal leaves it out. */
  embedToken?: string;
}

/** A service principal from FABRIC_TENANT_ID, FABRIC_CLIENT_ID and FABRIC_CLIENT_SECRET, otherwise the Azure CLI's user. */
export const getToken: GetToken = async resource => {
  const { FABRIC_TENANT_ID: tenant, FABRIC_CLIENT_ID: id, FABRIC_CLIENT_SECRET: secret } = process.env;
  if (tenant && id && secret) {
    const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`, {
      method: 'POST', body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret, scope: `${resource}/.default` }),
    });
    const body = (await res.json()) as { access_token?: string; error_description?: string };
    if (!body.access_token) throw new Error(`The service principal could not sign in: ${body.error_description ?? res.status}`);
    return { value: body.access_token, user: false };
  }
  try {
    const { stdout } = await promisify(exec)(`az account get-access-token --resource ${resource} --output json`, { windowsHide: true });
    return { value: (JSON.parse(stdout) as { accessToken: string }).accessToken, user: true };
  } catch {
    throw new Error('Not signed in to Azure. Run "az login", or set FABRIC_TENANT_ID, FABRIC_CLIENT_ID and FABRIC_CLIENT_SECRET.');
  }
};

export interface PublishOptions { workspaceId: string; name: string; log?: (line: string) => void; token?: GetToken; fetch?: typeof fetch; pollMs?: number }

export async function publishTest(files: FileMap, o: PublishOptions): Promise<Published> {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(o.workspaceId)) throw new Error('The workspace must be a workspace id (a GUID). You can copy it from the workspace address.');
  const log = o.log ?? (() => {});
  const api = client(o);
  const base = `${FABRIC}/v1/workspaces/${o.workspaceId}`;

  const upsert = async (type: 'SemanticModel' | 'Report', parts: FileMap): Promise<string> => {
    const definition = { parts: Object.entries(parts).map(([path, c]) => ({ path, payload: Buffer.from(c as string).toString('base64'), payloadType: 'InlineBase64' })) };
    const existing = (await api(FABRIC, 'GET', `${base}/items?type=${type}`)).value as { id: string; displayName: string }[];
    const found = existing.find(i => i.displayName === o.name);
    if (found) {
      log(`Updating ${type} "${o.name}"`);
      await api(FABRIC, 'POST', `${base}/items/${found.id}/updateDefinition`, { definition });
      return found.id;
    }
    log(`Creating ${type} "${o.name}"`);
    const made = await api(FABRIC, 'POST', `${base}/items`, { displayName: o.name, type, definition });
    return made.id as string;
  };

  const modelId = await upsert('SemanticModel', under(files, `${PROJECT}.SemanticModel/`));
  log('Refreshing the model');
  const refreshes = `${POWERBI}/v1.0/myorg/groups/${o.workspaceId}/datasets/${modelId}/refreshes`;
  await api(POWERBI_SCOPE, 'POST', refreshes, { notifyOption: 'NoNotification' });
  await until(o, 'the refresh', async () => {
    const [last] = (await api(POWERBI_SCOPE, 'GET', `${refreshes}?$top=1`)).value as { status: string; serviceExceptionJson?: string }[];
    if (last?.status === 'Failed') throw new Error(`The model did not refresh: ${last.serviceExceptionJson ?? 'no details'}`);
    return last?.status === 'Completed';
  });

  const report = under(files, `${PROJECT}.Report/`);
  const pbir = JSON.parse(String(report['definition.pbir'])) as { datasetReference: unknown };
  pbir.datasetReference = { byConnection: { connectionString: `semanticmodelid=${modelId}` } };
  const reportId = await upsert('Report', { ...report, 'definition.pbir': JSON.stringify(pbir) });
  const info = await api(POWERBI_SCOPE, 'GET', `${POWERBI}/v1.0/myorg/groups/${o.workspaceId}/reports/${reportId}`);
  const token = await (o.token ?? getToken)(POWERBI_SCOPE);
  log('Published');
  return { workspaceId: o.workspaceId, modelId, reportId, webUrl: info.webUrl, embedUrl: info.embedUrl, ...(token.user ? { embedToken: token.value } : {}) };
}

const under = (files: FileMap, prefix: string): FileMap =>
  Object.fromEntries(Object.entries(files).flatMap(([p, c]) => (p.startsWith(prefix) ? [[p.slice(prefix.length), c]] : [])));

async function until(o: PublishOptions, what: string, done: () => Promise<boolean>): Promise<void> {
  for (const end = Date.now() + 5 * 60_000; Date.now() < end;) {
    await new Promise(r => setTimeout(r, o.pollMs ?? 2000));
    if (await done()) return;
  }
  throw new Error(`Timed out waiting for ${what}.`);
}

function client(o: PublishOptions) {
  const http = o.fetch ?? fetch;
  const token = o.token ?? getToken;
  const cache = new Map<string, Promise<Token>>();
  const call = async (resource: string, method: string, url: string, body?: unknown): Promise<Response> => {
    if (!cache.has(resource)) cache.set(resource, token(resource));
    const { value } = await cache.get(resource)!;
    for (let attempt = 0; ; attempt++) {
      const res = await http(url, {
        method, headers: { authorization: `Bearer ${value}`, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (res.status !== 429 || attempt >= 4) return res;
      await new Promise(r => setTimeout(r, Number(res.headers.get('retry-after') ?? 5) * (o.pollMs ?? 1000)));
    }
  };
  return async (resource: string, method: string, url: string, body?: unknown): Promise<any> => {
    const res = await call(resource, method, url, body);
    if (!res.ok) throw new Error(`${method} ${new URL(url).pathname} failed (${res.status}): ${explain(await res.text())}`);
    const operation = res.headers.get('x-ms-operation-id');
    if (res.status === 202 && operation) {
      let failure: string | undefined;
      await until(o, 'Fabric', async () => {
        const state = (await (await call(resource, 'GET', `${FABRIC}/v1/operations/${operation}`)).json()) as { status: string; error?: unknown };
        if (state.status === 'Failed') failure = explain(JSON.stringify(state.error));
        return ['Succeeded', 'Failed'].includes(state.status);
      });
      if (failure) throw new Error(`Fabric rejected the definition: ${failure}`);
      const result = await call(resource, 'GET', `${FABRIC}/v1/operations/${operation}/result`);
      return result.ok ? result.json().catch(() => ({})) : {};
    }
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  };
}

function explain(text: string): string {
  try {
    const e = JSON.parse(text);
    return [e.message ?? e.error?.message ?? e.errorCode ?? text, ...(e.moreDetails ?? []).map((d: { message: string }) => d.message)].join(' ');
  } catch { return text.slice(0, 500); }
}
