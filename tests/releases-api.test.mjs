import test from 'node:test';
import assert from 'node:assert/strict';
import { createReleasePages, mapRelease, releaseMetadata } from '../functions/releases.js';
import { milestones } from '../functions/github.js';
import { createDelivery, deliveryRoute } from '../functions/delivery.js';

const repo = 'example/atlas';
const url = 'https://github.com/' + repo;
const path = '/api/v1/owners/users/example/delivery/' + repo + '/releases/';
const row = {
  id: 10,
  tag_name: 'v1.2.3',
  name: 'Atlas · Build 18',
  html_url: url + '/releases/tag/v1.2.3',
  draft: false,
  prerelease: true,
  published_at: '2026-01-03T01:02:00Z',
  body: 'Changes',
};
const mock = (fn) => async (url, opts) => {
  assert.equal(opts.redirect, 'error');
  assert.equal(opts.headers.Authorization, undefined);
  return url.startsWith('https://github.com/') ? new Response('no index') : fn(new URL(url), opts);
};

test('release discovery keeps GitHub classification independent of distribution and omits drafts', () => {
  const item = mapRelease(row, repo);
  assert.equal(item.classification, 'prerelease');
  assert.equal(item.stage, 'unknown');
  assert.equal(item.build, '18');
  assert.equal(mapRelease({ ...row, draft: true }, repo), null);
  assert.equal(mapRelease({ ...row, prerelease: false }, repo).stage, 'unknown');
  for (const bad of [
    { draft: undefined },
    { published_at: null },
    { prerelease: null },
    { html_url: 'https://github.com/another/repo/releases/tag/v1.2.3' },
  ])
    assert.throws(() => mapRelease({ ...row, ...bad }, repo));
  const marked = mapRelease(
    {
      ...row,
      body: '<!-- atlas-release:v1 {"platform":"ios","build":"99","stage":"production","milestone":7} -->\nHello',
    },
    repo,
  );
  assert.equal(marked.notes, 'Hello');
  assert.equal(marked.stage, 'production');
  assert.equal(marked.classification, 'prerelease');
  assert.equal(marked.milestone, 7);
  assert.equal(marked.build, '99');
  assert.equal(marked.platform, 'ios');
  assert.equal(mapRelease({ ...row, body: 'a'.repeat(18000) }, repo).truncated, true);
});

test('metadata ignores unverified claims, ambiguous labels and future formats', () => {
  for (const value of [
    'submitted for closed testing',
    '<!-- atlas-release:v1 bad -->',
    '<!-- atlas-release:v2 {"stage":"production"} -->',
    'Release stage: closed testing\nRelease stage: production',
    'Google Play confirmed availability for internal testers pending review.',
  ])
    assert.equal(releaseMetadata(value, 'v1.0.0').stage, 'unknown');
  assert.equal(releaseMetadata('Release stage: Open beta', '').stage, 'open-beta');
  assert.equal(
    releaseMetadata('Google Play confirmed availability for internal testers. Closed testing is pending.', '')
      .stage,
    'internal-testing',
  );
});

test('conditional public pages share in-flight work, bound pagination and never follow provider URLs', async () => {
  let now = 1,
    calls = 0;
  const load = createReleasePages(
    mock((endpoint, options) => {
      calls++;
      assert.equal(endpoint.hostname, 'api.github.com');
      assert.equal(endpoint.searchParams.get('per_page'), '100');
      if (endpoint.searchParams.get('page') === '2') return Response.json([]);
      if (options.headers['If-None-Match'] === 'confirmed') return new Response(null, { status: 304 });
      return Response.json([row, { ...row, id: 11, draft: true }], {
        headers: { etag: 'confirmed', link: '<https://invalid.invalid/>; rel="next"' },
      });
    }),
    () => now,
  );
  const [first, second] = await Promise.all([load(repo), load(repo)]);
  assert.deepEqual(first, second);
  assert.equal(first.releases.length, 1);
  assert.equal(first.next, 2);
  assert.equal(calls, 1);
  now += 179999;
  await load(repo);
  assert.equal(calls, 1);
  now++;
  assert.deepEqual(await load(repo), first);
  assert.equal(calls, 2);
  assert.deepEqual((await load(repo, 2)).releases, []);
  assert.equal((await load(repo, 100)).partial, true);
  for (const page of [0, 101, 1.5]) await assert.rejects(load(repo, page));
});

test('index validation conserves quota, an access revocation invalidates cached notes', async () => {
  let now = 0,
    requests = 0,
    denied = false;
  const source =
    '<script data-target="react-app.embeddedData">' +
    JSON.stringify({
      payload: {
        releasesIndexRoute: {
          repository: { name: 'atlas', ownerLogin: 'example' },
          toc: [{ id: 10, label: 'v1.2.3' }],
        },
      },
    }) +
    '</script><section data-release-anchor="v1">';
  const load = createReleasePages(
    async (url) =>
      url.startsWith('https://github.com/')
        ? new Response(source, { status: denied ? 404 : 200 })
        : (requests++, Response.json([row])),
    () => now,
  );
  await load(repo);
  now += 180001;
  await load(repo);
  assert.equal(requests, 1);
  denied = true;
  now += 180001;
  await assert.rejects(load(repo), { status: 404 });
  denied = false;
  await load(repo);
  assert.equal(requests, 2);
});

test('unavailable, malformed and rate limited sources never become empty success', async () => {
  let now = 1000,
    n = 0;
  const load = createReleasePages(
    mock(() => {
      n++;
      return n === 1
        ? new Response(null, { status: 429, headers: { 'Retry-After': '90' } })
        : Response.json({});
    }),
    () => now,
  );
  await assert.rejects(load(repo), { retryAfter: 90 });
  await assert.rejects(load(repo), { retryAfter: 90 });
  assert.equal(n, 1);
  now += 91000;
  await assert.rejects(load(repo), /Invalid public release page/);
  assert.equal(n, 2);
});

test('a cached page cannot be selected by a private or unrelated board, even after successful access', async () => {
  let visible = true,
    calls = 0;
  const get = createDelivery(
    async () => ({ projects: [{ owner: 'example', public: visible, repos: [repo] }] }),
    undefined,
    Date.now,
    null,
    createReleasePages(
      mock(() => {
        calls++;
        return Response.json([row]);
      }),
    ),
  );
  for (const invalid of ['-1', '1000', '01', '/', '1/follow', '1?all=true'])
    assert.equal(deliveryRoute(path + invalid), null);
  assert.equal((await get(deliveryRoute(path + '1'))).releases[0].notes, 'Changes');
  visible = false;
  await assert.rejects(get(deliveryRoute(path + '1')), { status: 404 });
  visible = true;
  await assert.rejects(get(deliveryRoute(path.replace('/example/atlas/', '/example/hidden/') + '1')), {
    status: 404,
  });
  assert.equal(calls, 1);
});

test('closed milestone fallback retains zero open issues, undated scope, close time and all pages', async () => {
  let i = 0;
  const rows = await milestones(
    repo,
    async (target) => {
      if (target.startsWith(url)) throw new Error('fallback');
      i++;
      assert.match(target, /state=closed/);
      return Response.json(
        [
          {
            number: i,
            title: 'v1.2.' + i,
            state: 'closed',
            html_url: url + '/milestone/' + i,
            open_issues: 0,
            closed_issues: 3,
            due_on: null,
            closed_at: row.published_at,
          },
        ],
        { headers: i === 1 ? { link: '<ignored>; rel="next"' } : {} },
      );
    },
    'closed',
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].due, null);
  assert.equal(rows[0].open, 0);
  assert.ok(rows[1].closedAt);
});
