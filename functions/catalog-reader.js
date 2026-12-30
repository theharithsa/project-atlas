import { onRequest } from 'firebase-functions/v2/https';
import { permittedPage, projectPage, readBounded, validTag } from './catalog-access.js';

const unavailable = () => {
  throw Error('catalog_unavailable');
};
const requirePublic = (ok) => {
  if (!ok) throw Error('catalog_visibility');
};

// Reject invisible repositories before using the PAT, then check the immutable
// repository ID and public status on both sides of every authenticated page.
export function createCatalogReader({ env = process.env, send = fetch, clock = Date.now } = {}) {
  let pauseUntil = 0;
  const attempts = [];
  const agent = { 'User-Agent': 'Project-Atlas-Public-Releases' };
  async function request(url, headers, signal) {
    return send(url, {
      headers,
      method: 'GET',
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      redirect: 'error',
    });
  }
  async function api(path, signal, etag) {
    const now = clock();
    while (attempts.length && attempts[0] <= now - 3600000) attempts.shift();
    if (now < pauseUntil || attempts.length >= 1200 || !env.ATLAS_GITHUB_PAT) unavailable();
    attempts.push(now);
    const response = await request(
      'https://api.github.com/repos/' + path,
      {
        ...agent,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2026-03-10',
        Authorization: 'Bearer ' + env.ATLAS_GITHUB_PAT,
        ...(etag ? { 'If-None-Match': etag } : {}),
      },
      signal,
    );
    const left = response.headers.get('x-ratelimit-remaining');
    const retry = response.headers.get('retry-after');
    if (
      response.status === 429 ||
      response.status === 403 ||
      retry ||
      (left !== null && Number(left) < 250)
    ) {
      const delay = /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry);
      const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
      pauseUntil = Math.max(pauseUntil, now + 60000, delay || 0, reset || 0);
    }
    if (!response.ok && !(etag && response.status === 304)) {
      await response.body?.cancel();
      unavailable();
    }
    return response;
  }
  return async (input) => {
    requirePublic(permittedPage(input, env));
    if (clock() < pauseUntil) unavailable();
    const { repo, page, kind, state, etag } = input;
    const signal = AbortSignal.timeout(22000);
    const index = await request(
      'https://github.com/' + repo + '/releases',
      { ...agent, Accept: 'text/html' },
      signal,
    );
    if (!index.ok) {
      await index.body?.cancel();
      requirePublic(false);
    }
    const html = await readBounded(index);
    const embedded = /<script\b[^>]*data-target="react-app.embeddedData"[^>]*>([\s\S]*?)<\/script>/.exec(
      html,
    );
    const identity = JSON.parse(embedded?.[1] || '{}').payload?.releasesIndexRoute?.repository;
    requirePublic(
      Number.isSafeInteger(identity?.id) &&
        identity.id > 0 &&
        identity.ownerLogin + '/' + identity.name === repo,
    );
    async function verify() {
      const meta = JSON.parse(await readBounded(await api(repo, signal), 500000));
      requirePublic(
        meta.id === identity.id &&
          meta.full_name === repo &&
          meta.private === false &&
          meta.visibility === 'public',
      );
    }
    await verify();
    const path =
      repo + '/' + kind + '?' + (state ? 'state=' + state + '&' : '') + 'per_page=100&page=' + page;
    const result = await api(path, signal, etag);
    const body = result.status === 304 ? null : await readBounded(result);
    await verify();
    if (result.status === 304) return { unchanged: true };
    const rows = projectPage(input, JSON.parse(body));
    const tag = result.headers.get('etag');
    return {
      rows,
      more: /rel="next"/.test(result.headers.get('link') || ''),
      etag: validTag(tag) ? tag : null,
    };
  };
}

const reader = createCatalogReader();
export async function catalogHandler(req, res, read = reader) {
  res.set('Cache-Control', 'private, no-store').set('X-Content-Type-Options', 'nosniff');
  if (
    req.method !== 'POST' ||
    req.path !== '/' ||
    Object.keys(req.query).length ||
    !req.is('application/json')
  )
    return res.status(404).end();
  try {
    return res.json(await read(req.body));
  } catch (error) {
    if (error?.message === 'catalog_visibility') return res.status(404).end();
    return res.set('Retry-After', '60').status(503).json({ error: 'catalog_unavailable' });
  }
}

// Never grant the public feed invocation rights on the private build inspector.
export const atlasReleaseReader = onRequest(
  {
    region: 'us-east1',
    invoker: 'private',
    minInstances: 0,
    maxInstances: 1,
    concurrency: 6,
    memory: '512MiB',
    serviceAccount:
      'atlas-inspect@' + (process.env.GCLOUD_PROJECT || 'local-preview') + '.iam.gserviceaccount.com',
    timeoutSeconds: 30,
    secrets: ['ATLAS_GITHUB_PAT'],
  },
  (req, res) => catalogHandler(req, res),
);
