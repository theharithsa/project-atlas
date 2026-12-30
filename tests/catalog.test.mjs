import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { atlasPublicFeed, atlasReleaseReader } from '../functions/index.js';
import { catalogHandler, createCatalogReader } from '../functions/catalog-reader.js';
import { createCatalogClient } from '../functions/catalog-client.js';
import { createReleasePages } from '../functions/releases.js';
import { publicIndexCandidates } from '../functions/discovery.js';
import { collectPortfolio } from '../functions/github.js';

const env = {
  ATLAS_SYNC_ACCOUNT: 'team',
  ATLAS_SYNC_ORGS: 'approved',
  ATLAS_PUBLIC_RELEASE_RECOVERY: 'true',
  GCLOUD_PROJECT: 'test-atlas',
};
const repo = 'team/catalog';
const input = { repo, kind: 'releases', page: 1 };
const meta = { full_name: repo, private: false, visibility: 'public', id: 123 };
const release = {
  name: 'Public',
  tag_name: 'v3.2.1',
  html_url: 'https://github.com/team/catalog/releases/tag/v3.2.1',
  published_at: '2026-12-01T00:00:00Z',
  draft: false,
  body: 'public notes',
  id: 15,
  prerelease: true,
  author: { login: 'omit-me' },
  permissions: { admin: true },
};
const index = (id = 123) =>
  new Response(
    '<script data-target="react-app.embeddedData">' +
      JSON.stringify({
        payload: { releasesIndexRoute: { repository: { id, name: 'catalog', ownerLogin: 'team' } } },
      }) +
      '</script>',
  );
function fixture({
  before = meta,
  after = meta,
  web = index,
  page = () =>
    Response.json([release, { ...release, draft: true, body: 'omit-me' }], {
      headers: { etag: '"rev"', link: '<https://example.org/private>; rel="next"' },
    }),
} = {}) {
  const calls = [];
  const send = async (url, options) => {
    const path = new URL(url);
    assert.equal(options.redirect, 'error');
    assert.equal(options.method, 'GET');
    calls.push(path.pathname);
    if (path.hostname === 'github.com') {
      assert.equal(options.headers.Authorization, undefined);
      assert.equal(path.pathname, '/team/catalog/releases');
      return web();
    }
    assert.equal(path.origin, 'https://api.github.com');
    assert.equal(options.headers.Authorization, 'Bearer test-only');
    if (path.pathname === '/repos/' + repo) return Response.json(calls.length === 2 ? before : after);
    assert.equal(path.searchParams.get('per_page'), '100');
    return page(path, options);
  };
  const read = createCatalogReader({ env: { ...env, ATLAS_GITHUB_PAT: 'test-only' }, send });
  return { read, calls };
}
test('private catalog is IAM-only, outside Hosting and excludes the ingest secret', async () => {
  const ep = atlasReleaseReader.__endpoint;
  assert.deepEqual(ep.httpsTrigger.invoker, ['private']);
  assert.deepEqual(ep.secretEnvironmentVariables, [{ key: 'ATLAS_GITHUB_PAT' }]);
  assert.notEqual(ep.serviceAccountEmail, atlasPublicFeed.__endpoint.serviceAccountEmail);
  assert.ok(!atlasPublicFeed.__endpoint.secretEnvironmentVariables?.length);
  const config = JSON.parse(await readFile(new URL('../firebase.json', import.meta.url)));
  assert.ok(!JSON.stringify(config.hosting).includes('atlasReleaseReader'));
});
test('only public fields leave the reader and only Google identity crosses from the feed', async () => {
  const { read, calls } = fixture();
  const fetchPage = createCatalogClient({
    env,
    token: async (aud) => {
      assert.equal(aud, 'https://us-east1-test-atlas.cloudfunctions.net/atlasReleaseReader');
      return 'iam-only';
    },
    send: async (url, args) => {
      assert.ok(url.endsWith('atlasReleaseReader'));
      assert.equal(args.headers.Authorization, 'Bearer iam-only');
      assert.equal(args.redirect, 'error');
      const payload = await read(JSON.parse(args.body));
      assert.doesNotMatch(JSON.stringify(payload), /test-only|omit-me|permissions|author|example.org/);
      return Response.json(payload);
    },
  });
  const load = createReleasePages(
    async (url) => {
      assert.equal(new URL(url).hostname, 'github.com');
      return index();
    },
    Date.now,
    fetchPage,
  );
  const result = await load(repo);
  assert.equal(result.releases.length, 1);
  assert.equal(result.releases[0].classification, 'prerelease');
  assert.equal(result.releases[0].notes, 'public notes');
  assert.equal(result.next, 2);
  assert.deepEqual(calls, [
    '/team/catalog/releases',
    '/repos/team/catalog',
    '/repos/team/catalog/releases',
    '/repos/team/catalog',
  ]);
});
test('scope, URL, query, type and page controls deny invalid requests before any secret use', async () => {
  const { read, calls } = fixture();
  for (const extra of [
    { repo: 'other/catalog' },
    { repo: 'team/..' },
    { repo: 'team/catalog?x' },
    { repo: 'team/catalog/jobs' },
    { kind: 'issues' },
    { page: 101 },
    { page: -1 },
    { url: 'https://example.org' },
    { etag: 'oops\r\nHeader' },
  ])
    await assert.rejects(read({ ...input, ...extra }));
  assert.deepEqual(calls, []);
  const disabled = createCatalogClient({
    env: { ...env, ATLAS_PUBLIC_RELEASE_RECOVERY: 'false' },
    token: () => assert.fail('No call allowed'),
  });
  assert.equal(await disabled(input), null);
});
test('denied signed-out check, private/internal visibility, transfers and mid-read revocation all fail closed', async () => {
  const denied = fixture({ web: () => new Response(null, { status: 404 }) });
  await assert.rejects(denied.read(input));
  assert.equal(denied.calls.length, 1);
  for (const invalid of [
    { ...meta, private: true },
    { ...meta, visibility: 'internal' },
    { ...meta, id: 99 },
    { ...meta, full_name: 'other/catalog' },
  ]) {
    const initial = fixture({ before: invalid });
    await assert.rejects(initial.read(input));
    assert.equal(initial.calls.length, 2);
    const final = fixture({ after: invalid });
    await assert.rejects(final.read(input));
    assert.equal(final.calls.length, 4);
  }
  const changed = fixture({
    after: { ...meta, private: true },
    page: () => new Response(null, { status: 304 }),
  });
  await assert.rejects(changed.read({ ...input, etag: '"rev"' }));
});
test('conditional reads and closed milestones only return approved values', async () => {
  const hit = fixture({
    page: (_, opts) => {
      assert.equal(opts.headers['If-None-Match'], '"rev"');
      return new Response(null, { status: 304 });
    },
  });
  assert.deepEqual(await hit.read({ ...input, etag: '"rev"' }), { unchanged: true });
  const m = fixture({
    page: (url) => {
      assert.equal(url.pathname, '/repos/team/catalog/milestones');
      assert.equal(url.searchParams.get('state'), 'closed');
      return Response.json([
        {
          number: 4,
          state: 'closed',
          title: 'v1.0',
          html_url: 'https://github.com/team/catalog/milestone/4',
          creator: { login: 'omit-me' },
        },
      ]);
    },
  });
  const result = await m.read({ ...input, kind: 'milestones', state: 'closed' });
  assert.equal(result.rows[0].title, 'v1.0');
  assert.ok(!Object.hasOwn(result.rows[0], 'creator'));
});
test('quota pauses are bounded and raw provider errors cannot escape the handler', async () => {
  const { read, calls } = fixture({
    page: () => new Response('private error', { status: 429, headers: { 'retry-after': '180' } }),
  });
  const res = {
    set() {
      return this;
    },
    status(code) {
      this.code = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
    end() {
      return this;
    },
  };
  await catalogHandler({ method: 'POST', path: '/', query: {}, is: () => true, body: input }, res, read);
  assert.equal(res.code, 503);
  assert.deepEqual(res.body, { error: 'catalog_unavailable' });
  await assert.rejects(read(input));
  assert.equal(calls.length, 3);
  await catalogHandler({ method: 'GET', path: '/', query: {} }, res, read);
  assert.equal(res.code, 404);
  assert.equal(calls.length, 3);
});
test('an unavailable private reader falls back to a signed-out public list with no forwarded credentials', async () => {
  const client = createCatalogClient({
    env,
    token: async () => {
      throw Error('denied');
    },
  });
  const load = createReleasePages(
    async (url, opts) => {
      assert.equal(opts.headers.Authorization, undefined);
      return url.startsWith('https://github.com/') ? index() : Response.json([release]);
    },
    Date.now,
    client,
  );
  assert.equal((await load(repo)).releases.length, 1);
});
test('cold quota fallback accepts only owner-scoped board addresses and rejects a newly private board', async () => {
  const html =
    '<div id="memexes-results"><a id="project_11" href="/users/team/projects/1">one</a><a id="project_12" href="/orgs/team/projects/2">wrong kind</a><a id="project_13" href="/users/other/projects/3">wrong owner</a></div>';
  const owner = { account: 'team', kind: 'users' };
  const candidates = await publicIndexCandidates(owner, async () => new Response(html));
  assert.deepEqual(
    candidates.map((x) => x.number),
    [1],
  );
  const result = await collectPortfolio(
    async () => ({ owners: [owner] }),
    undefined,
    async (url) => {
      if (url.startsWith('https://api.github.com/')) throw Object.assign(Error('capacity'), { status: 429 });
      if (url.includes('?tab=projects')) return new Response(html);
      assert.equal(url, 'https://github.com/users/team/projects/1?filterQuery=');
      return new Response(
        '<script id="memex-data" type="application/json">{"public":false,"title":"omit-me"}</script>',
      );
    },
  );
  assert.equal(result.projects.length, 0);
  assert.doesNotMatch(JSON.stringify(result), /omit-me/);
  assert.match(result.unavailable[0].reason, /rate limited/);
});
