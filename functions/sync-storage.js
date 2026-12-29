import { randomUUID } from 'node:crypto';
import { GoogleAuth } from 'google-auth-library';
import { check, SyncError } from './sync-github.js';

let identity;
async function accessToken() {
  identity ??= new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/devstorage.read_write'] });
  return identity.getAccessToken();
}

// The generation on a media read identifies exactly the data we consumed.
// Object replacement is conditional on that same generation, including
// generation 0 for a new key. No collection listing or shared database access.
export function checkpointStore(project, { token = accessToken, send = fetch } = {}) {
  check(typeof project === 'string' && /^[a-z][a-z0-9-]{4,29}$/.test(project), 'storage_project');
  const base = '/storage/v1/b/' + project + '.firebasestorage.app/o';
  const name = (key) => {
    check(typeof key === 'string' && /^[a-f0-9]{64}$/.test(key), 'storage_key');
    return encodeURIComponent('atlas-sync/v1/' + key + '.json');
  };
  const generation = (value) => {
    check(typeof value === 'string' && /^[1-9]\d{0,24}$/.test(value), 'storage_generation');
    return value;
  };
  async function request(path, body) {
    const bearer = await token();
    check(bearer, 'storage_identity');
    const res = await send('https://storage.googleapis.com' + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: 'Bearer ' + bearer, ...(body && { 'Content-Type': 'application/json' }) },
      body,
    });
    if (res.ok) return res;
    await res.body?.cancel();
    if (!body && res.status === 404) return null;
    throw new SyncError(res.status === 412 ? 'lease_lost' : 'storage_http', res.status);
  }
  return {
    async verifyIsolation() {
      // Probe a random, nonexistent sibling without reading object contents.
      // A 404 would indicate visibility outside the dedicated prefix.
      const probe = encodeURIComponent('atlas-sync-deny/' + randomUUID());
      try {
        const response = await request(base + '/' + probe + '?fields=generation');
        await response?.body?.cancel();
      } catch (error) {
        if (error instanceof SyncError && error.code === 'storage_http' && error.status === 403) return true;
        throw error;
      }
      throw new SyncError('storage_scope');
    },
    async read(key) {
      const res = await request(base + '/' + name(key) + '?alt=media');
      if (!res) return { generation: '0', value: null };
      const size = Number(res.headers.get('content-length'));
      check(size > 0 && size <= 1000000, 'storage_size');
      const modifiedAt = Date.parse(res.headers.get('last-modified'));
      check(Number.isSafeInteger(modifiedAt) && modifiedAt % 1000 === 0, 'storage_modified');
      return { generation: generation(res.headers.get('x-goog-generation')), modifiedAt, value: await res.json() };
    },
    async replace(key, expected, value) {
      if (expected !== '0') generation(expected);
      const path = '/upload' + base + '?uploadType=media&name=' + name(key) + '&ifGenerationMatch=' + expected;
      const data = JSON.stringify(value);
      check(Buffer.byteLength(data) <= 1000000, 'storage_size');
      const res = await request(path, data);
      return generation((await res.json()).generation);
    },
  };
}
