import { deliveryMembership } from '../functions/delivery.js';
import { createFeed } from '../functions/feed.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  actionsPage,
  createDelivery,
  deliveryRoute,
  duration as parseTime,
  parseProfile,
} from '../functions/delivery.js';
import { metrics, buildSeries, projectMetrics, isBuild, duration } from '../site/build-model.js';
import { stages, flowPage } from '../site/sdlc.js';
import { buildPage, jobDetails, projectBuilds } from '../site/builds.js';
import { deliveryChange } from '../site/delivery.js';
import { insightChange } from '../site/insights.js';
import { resolveRoute, viewLink, decodeView } from '../site/sharing.js';
import { changeProduct, sectionNavigation } from '../site/workspace.js';

const repo = 'demo/project',
  base = '/api/v1/owners/orgs/team/delivery/' + repo + '/';
const now = Date.parse('2026-06-07T18:30:00Z');
const resource = (s) => deliveryRoute(base + s, now);
const board = {
  key: 'team-5',
  owner: 'team',
  public: true,
  label: 'Board',
  color: 'blue',
  repos: [repo],
  items: [],
};
const owner = async () => ({ projects: [board] });
const range = { from: '2026-06-02', through: '2026-06-02' };
const request = resource('runs/2026-06-02/2026-06-02/1');
const markup = (payload) =>
  '<script type="application/json" data-target="react-app.embeddedData">' +
  JSON.stringify({ payload }) +
  '</script>';
const timing = (text) => ({ kind: 'WORKFLOW_RUN_TIMING_KIND_DURATION', text });
const run = (id, timestamp = '2026-06-01T18:30:00Z') => ({
  id: String(id),
  title: '<img src=x>',
  runUrl: 'https://github.com/' + repo + '/actions/runs/' + id,
  workflowName: 'Android CI',
  runNumber: id,
  workflowFilePath: '.github/workflows/checks.yml',
  createdAt: { timestamp },
  state: { status: 'WORKFLOW_RUN_STATUS_COMPLETED', conclusion: 'WORKFLOW_RUN_CONCLUSION_SUCCESS' },
  timing: timing('2m 3s'),
  branch: { title: 'main' },
  aliveChannel: 'discard',
  description: { primaryText: 'Commit', actorName: 'discard' },
});
const actions = (rows, pages = 1, total = rows.length) =>
  markup({
    allWorkflowRunsRoute: { workflowRuns: rows, totalPages: pages, totalCount: total },
    workflowsLayoutRoute: { workflows: [{ name: 'Mobile CI', path: 'ci.yml', state: 'active' }] },
  });
const row = { ...actionsPage(actions([run(1)]), repo).rows[0], repo };
const entries = [{ repo, runs: [row], checkedAt: row.created }];
const route = (hash) => resolveRoute('#' + hash, [board]);

test('delivery routes bind public boards, calendar days and positive numeric pages and IDs', () => {
  assert.equal(request.repo, repo);
  assert.equal(request.page, 1);
  assert.deepEqual(request.owner, { kind: 'orgs', account: 'team' });
  assert.equal(resource('runs/all/2026-06-08/100').type, 'runs');
  for (const path of [
    'flow?x',
    'jobs/0',
    'jobs/-2',
    'jobs/1/',
    'jobs/2?query',
    'runs/all/2026-06-09/1',
    'runs/2026-06-03/2026-06-02/2',
    'runs/all/2026-06-07/101',
    'runs/all/2026-06-07/0',
    'runs/2026-02-29/2026-06-07/1',
    'runs/all/2026-06-07/1/2',
  ])
    assert.equal(resource(path), null, path);
  for (const bad of ['../demo', 'demo/..', 'demo/a%2Fb', 'demo/x/extra', 'x.y/name'])
    assert.equal(deliveryRoute(base.replace(repo, bad) + 'flow'), null);
});

test('only explicit zero search results can fill in missing list fields', () => {
  const page = markup({ allWorkflowRunsRoute: { totalPages: 1 } });
  assert.throws(() => actionsPage(page, repo));
  assert.throws(() => actionsPage('<title>unavailable</title>', repo));
  assert.equal(actionsPage(page + '<h2>0 workflow run results</h2>', repo).total, 0);
  const a = actionsPage(actions([run(1), { ...run(2), runUrl: 'https://example.org' }, run(3, 'bad')]), repo);
  assert.equal(a.partial, true);
  assert.equal(a.rows.length, 1);
  assert.equal(a.rows[0].seconds, 123);
  assert.doesNotMatch(JSON.stringify(a), /discard|aliveChannel|actorName/);
});

test('duration parsing does not report running or unknown jobs as zero', () => {
  assert.equal(parseTime(timing('1h 3m 4s')), 3784);
  assert.equal(parseTime(timing('0s')), 0);
  assert.equal(parseTime(timing('9 seconds')), null);
  assert.equal(parseTime({ text: '9s' }), null);
  assert.equal(duration(null), '—');
});

test('reads a bounded group of pages, deduplicates, clips IST midnight and carries a cursor', async () => {
  const paths = [];
  const get = createDelivery(owner, async (url) => {
    paths.push(new URL(url));
    const p = Number(paths.at(-1).searchParams.get('page'));
    return actions(
      p === 1
        ? [run(1), run(1), run(9, '2026-06-01T18:29:59Z'), run(10, '2026-06-02T18:30:00Z')]
        : [run(p, '2026-06-02T18:29:59Z')],
      6,
      6,
    );
  });
  const data = await get(request);
  assert.equal(paths.length, 4);
  assert.equal(data.next, 5);
  assert.equal(data.partial, true);
  assert.equal(paths[0].searchParams.get('query'), 'created:2026-06-01T18:30:00Z..2026-06-02T18:29:59Z');
  assert.deepEqual(
    data.runs.map((a) => a.id),
    ['1', '2', '3', '4'],
  );
  const more = await get({ ...request, page: 5 });
  assert.equal(more.next, null);
  assert.equal(more.runs.length, 2);
});
test('partial upstream outage retains confirmed history and the failed cursor', async () => {
  const get = createDelivery(owner, async (url) => {
    if (url.includes('page=2')) throw Error('source down');
    return actions([run(1)], 3, 3);
  });
  const data = await get(request);
  assert.equal(data.next, 2);
  assert.equal(data.partial, true);
  assert.equal(data.runs.length, 1);
});
test('rechecks visibility before cache hits, coalesces calls and isolates missing sources', async () => {
  let current = board,
    reads = 0,
    time = 0;
  const get = createDelivery(
    async () => ({ projects: [current] }),
    async () => {
      reads++;
      return actions([run(1)]);
    },
    () => time,
  );
  await Promise.all([get(request), get(request)]);
  assert.equal(reads, 1);
  for (const denied of [{ public: false }, { owner: 'other' }, { repos: [] }]) {
    current = { ...board, ...denied };
    await assert.rejects(get(request), { status: 404 });
  }
  current = board;
  time += 600000;
  await get(request);
  assert.equal(reads, 2);
});
test('jobs bind to the selected run and project only public step timing', async () => {
  const job = {
    run_id: 1,
    id: 33,
    name: 'Build',
    status: 'completed',
    conclusion: 'failure',
    run_attempt: 2,
    head_sha: 'a'.repeat(40),
    runner_name: 'discard',
    steps: [
      {
        name: '<script>',
        started_at: '2026-06-02T01:00:00Z',
        completed_at: '2026-06-02T01:01:00Z',
        private: 'discard',
      },
    ],
  };
  const get = createDelivery(owner, async () => ({ total_count: 1, jobs: [job] }));
  const data = await get(resource('jobs/1'));
  assert.doesNotMatch(JSON.stringify(data), /discard/);
  assert.match(jobDetails(data, row), /1m 0s/);
  assert.doesNotMatch(jobDetails(data, row), /<script>/);
  await assert.rejects(get(resource('jobs/2')));
});
test('production inference requires environment evidence and survives an independent source outage', async () => {
  const get = createDelivery(owner, async (url) => {
    if (url.endsWith('/actions')) return actions([run(1)]);
    if (url.endsWith('/branches'))
      return markup({ branches: { default: { name: 'main' }, active: [{ name: 'pre-prod' }] } });
    if (url.includes('/deployments?'))
      return [{ id: 71, environment: 'prod', production_environment: true, ref: 'main', sha: 'abc' }];
    throw Error('unavailable');
  });
  const info = await get(resource('flow'));
  assert.equal(info.environments[0].state, '');
  const { nodes } = stages([board], repo, { tagName: 'v1.0.0' }, info);
  assert.ok(nodes.some((x) => x.key === 'pre'));
  assert.equal(nodes.at(-1).value, 'Unverified');
  assert.equal(nodes.find((n) => n.key === 'ci').value, 'success');
});
test('repository-defined order includes the real manual gates and never supplies a success state', async () => {
  const source = await readFile(new URL('../.github/atlas-sdlc.json', import.meta.url), 'utf8');
  const profile = parseProfile(source);
  assert.throws(() => parseProfile(source.replace('"prod"', '"review"')));
  assert.throws(() => parseProfile(source.replace('"approve"', '"invented"')));
  const nodes = stages([board], repo, null, { profile }).nodes;
  assert.deepEqual(
    nodes.map((n) => n.key),
    profile.map((n) => n.key),
  );
  assert.equal(nodes.find((n) => n.key === 'prod').value, 'Unverified');
  assert.ok(nodes.find((n) => n.key === 'deploy').guide.includes('Hosting'));
});
test('flow adapts to verified board work, duplicate memberships and the mobile path', () => {
  const card = (number, status) => ({ number, status, repo, state: 'OPEN', kind: 'Issue' });
  const p = {
    ...board,
    items: [
      card(1, 'In progress'),
      card(2, 'Ready'),
      card(3, 'Verify in pre-prod'),
      { ...card(4, 'Ready'), archived: true },
    ],
  };
  const result = stages([p, p], repo, null, { workflows: [{ name: 'Android Build', file: 'ci.yml' }] });
  assert.equal(result.count, 3);
  for (const key of ['code', 'plan', 'pre']) assert.equal(result.nodes.find((n) => n.key === key).items.length, 1);
  assert.ok(result.nodes.find((n) => n.key === 'store'));
  const page = flowPage({ repositories: {} }, [p], route('sdlc?stage=plan'), [repo], repo, null, false);
  assert.match(page, /id="stage-plan"[^>]*aria-current="step"/);
});
test('CI classification excludes administrative jobs and handles labels and file conventions', () => {
  for (const name of [
    'Build Android',
    'Verify, deploy and observe',
    'App CI',
    'Foundation checks',
    'iOS pull requests',
  ])
    assert.equal(isBuild({ name, file: '' }), true, name);
  for (const name of [
    'Check skill documentation',
    'Assign project milestones',
    'Dependabot Updates',
    'CodeQL',
    'Deploy pre-production',
  ])
    assert.equal(isBuild({ name, file: '' }), false, name);
});
test('failure time, pass rate, p95 and median distinguish unknown, active and cancelled durations', () => {
  const m = metrics([
    row,
    { ...row, result: 'failure', seconds: 7 },
    { ...row, result: 'timed_out', seconds: null },
    { ...row, result: 'cancelled', seconds: 2 },
    { ...row, status: 'queued', seconds: null },
  ]);
  assert.deepEqual(
    [m.count, m.failed, m.cancelled, m.active, m.total, m.failedTime, m.rate, m.failedTimed, m.p95, m.median],
    [5, 2, 1, 1, 132, 7, 33.3, 1, 123, 7],
  );
  assert.equal(metrics([{ ...row, result: 'failure', seconds: null }]).failedTime, null);
  assert.equal(metrics([]).rate, null);
  assert.equal(buildSeries([row, { ...row, result: 'failure', seconds: 80 }], range)[0].runtime.failed, 80);
  assert.deepEqual(
    buildSeries([row], range).map((b) => b.passed),
    [1],
  );
});
test('project summaries deduplicate repo names and distinguish missing from zero', () => {
  const projects = projectMetrics(
    [
      { ...board, repos: [repo, repo.toUpperCase()] },
      { ...board, key: 'other', repos: ['demo/missing'] },
    ],
    [...entries, { repo: 'demo/missing', error: true }],
  );
  assert.equal(projects[0].count, 1);
  assert.equal(projects[1].coverage, 0);
  assert.equal(projects[1].partial, true);
  assert.match(projectBuilds(route('insights?view=builds'), [board], entries, false, range), /Builds by project/);
});
test('the build view escapes provider labels and never links a run outside GitHub', () => {
  const page = buildPage(route('builds'), [repo], repo, range, entries, false);
  assert.match(page, /&lt;img src=x&gt;/);
  assert.match(page, /https:\/\/github.com\/demo\/project\/actions\/runs\/1/);
  assert.doesNotMatch(page, /<img src=x>/);
});
test('fixed dates and workflow selections survive personal sharing and changes of view', () => {
  const r = route(
    'builds?window=custom&from=2026-06-02&to=2026-06-02&repo=demo%2Fproject&workflow=all&status=failed&batch=2',
  );
  const share = (hash) =>
    decodeView(new URL(viewLink('https://example.test', { users: ['team'], organizations: [] }, hash)).hash).route;
  assert.match(share(r), /workflow=all/);
  assert.match(share(r), /from=2026-06-02/);
  assert.match(share(route('sdlc?repo=demo%2Fproject&stage=prod')), /stage=prod/);
  assert.doesNotMatch(changeProduct(r, 'other'), /repo=|workflow=|batch=/);
  assert.doesNotMatch(deliveryChange(r, 'build-repo', ''), /workflow=|batch=/);
  assert.doesNotMatch(insightChange(r, 'insight-window', '14d'), /from=|to=|batch=/);
  assert.match(insightChange(r, 'insight-window', '14d'), /^#builds\?.*workflow=all/);
  assert.match(
    sectionNavigation(route('insights?window=custom&from=2026-06-02&to=2026-06-02')),
    /view=builds.*from=2026-06-02/,
  );
});

test('delivery REST cooldown leaves the public workflow list available', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async (url) =>
    url.startsWith('https://api.github.com/')
      ? new Response('', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'retry-after': '90' } })
      : new Response(actions([run(1)])),
  );
  const get = createDelivery(owner);
  await assert.rejects(get(resource('jobs/1')), (error) => error.retryAfter >= 89);
  await assert.rejects(get(resource('jobs/2')), (error) => error.retryAfter >= 89);
  assert.equal(upstream.mock.callCount(), 1);
  assert.equal((await get(request)).runs.length, 1);
});

test('public OpenAPI paths and operations agree with the production parser', async () => {
  const spec = JSON.parse(await readFile(new URL('../docs/delivery-api.json', import.meta.url), 'utf8'));
  const args = {
    kind: 'users',
    login: 'team',
    repoOwner: 'demo',
    repo: 'project',
    from: 'all',
    through: '2026-06-02',
    page: 1,
    runId: 56,
  };
  assert.equal(Object.keys(spec.paths).length, 3);
  for (const [path, item] of Object.entries(spec.paths)) {
    assert.ok(
      deliveryRoute(
        path.replace(/\{(\w+)\}/g, (_, name) => args[name]),
        now,
      ),
    );
    assert.ok(item.get.responses[200] && item.head.responses[200]);
    assert.deepEqual(
      item.parameters.map((p) => p.name),
      [...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]),
    );
  }
});

test('shared delivery membership reuses only current public boards for the matching owner kind', async () => {
  let now = 0,
    misses = 0;
  const listing = { ...board, url: 'https://github.com/orgs/team/projects/5' };
  const shared = createFeed(
    async () => ({ unavailable: [], projects: [listing, { ...listing, public: false }] }),
    () => now,
  );
  const lookup = deliveryMembership(shared, () => {
    misses++;
    return { projects: [] };
  });
  assert.deepEqual(lookup(request.owner).projects, []);
  await shared();
  assert.deepEqual(lookup(request.owner).projects, [listing]);
  assert.deepEqual(lookup({ ...request.owner, kind: 'users' }).projects, []);
  now = 60000;
  assert.deepEqual(lookup(request.owner).projects, []);
  assert.equal(misses, 3);
});
