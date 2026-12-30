import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, deliveryTimeframe } from '../site/model.js';
import {
  inventory,
  releaseStats,
  selectReleases,
  linkedWork,
  version,
  addPage,
  releaseDay,
} from '../site/release-model.js';
import { releasePage, releaseOverview, notesHtml } from '../site/releases.js';
import { viewLink, decodeView, resolveRoute } from '../site/sharing.js';
import { sectionNavigation } from '../site/workspace.js';

const web = 'sample/statify',
  android = 'sample/statify-mobile-android',
  api = 'sample/service-api';
const asOf = '2026-12-30',
  range = deliveryTimeframe(asOf, '7d');
function release(repo, n, fields = {}) {
  const tagName = 'v1.0.' + n;
  return {
    id: String(n),
    repo,
    tagName,
    title: tagName,
    url: 'https://github.com/' + repo + '/releases/tag/' + tagName,
    publishedAt: '2026-12-' + (n + 10) + 'T21:00:00.000Z',
    stage: 'unknown',
    classification: 'prerelease',
    ...fields,
  };
}
function target(repo, n, fields = {}) {
  return {
    name: 'v1.0.' + n,
    number: n,
    open: 0,
    closed: 2,
    state: 'open',
    due: null,
    url: 'https://github.com/' + repo + '/milestone/' + n,
    ...fields,
  };
}
function fixture() {
  const repos = [web, android, api];
  const board = {
    key: 'sample-1',
    name: 'Statify',
    owner: 'sample',
    url: 'https://github.com/users/sample/projects/1',
    items: [],
    sprints: [],
    repos,
    public: true,
  };
  const records = Object.fromEntries(
    repos.map((name) => [
      name,
      { name, releases: [], milestoneCoverage: 'complete', milestones: [], closedMilestones: [] },
    ]),
  );
  records[web].releases = [
    release(web, 17, { title: 'Statify website 1.0.17 · Android screenshots' }),
    release(web, 12, { title: 'Statify 1.0.12 · Join the Android test' }),
  ];
  records[web].milestones = [target(web, 18), target(web, 19, { open: 2, due: '2027-01-10' })];
  records[web].closedMilestones = [
    target(web, 17, { state: 'closed', name: 'v1.0.17 · Ship' }),
    target(web, 8, { state: 'closed' }),
  ];
  records[android].releases = [
    release(android, 15, { build: '29', stage: 'internal-testing' }),
    release(android, 8),
  ];
  return prepare({
    schemaVersion: 1,
    asOf,
    repositories: records,
    projects: [board, { ...board, key: 'sample-2', name: 'Shared', repos: [web] }],
  });
}
const route = (query) => ({ product: 'all', page: 'roadmap', q: new URLSearchParams(query) });
const render = (d, query) => releasePage(d, d.projects, route(query));
const stats = (d) => releaseStats(inventory(d, d.projects), range, asOf);

test('Statify-style pre-release-only products keep independent platform histories and shared board counts', () => {
  const d = fixture(),
    s = stats(d);
  assert.equal(s.stable, undefined);
  assert.equal(s.pre.repo, web);
  assert.equal(s.count, 2);
  assert.equal(s.frequency, 2);
  assert.equal(s.days, 2);
  assert.deepEqual(s.distribution, { web: 1, android: 1 });
  assert.equal(s.completion, 80);
  assert.equal(s.next.name, 'v1.0.19');
  const rows = inventory(d, d.projects);
  assert.equal(rows.length, 3);
  assert.deepEqual(
    rows.find((x) => x.repo === web).releases.map((x) => x.platform),
    ['web', 'web'],
  );
  assert.equal(rows.find((x) => x.repo === android).releases[0].previous.tagName, 'v1.0.8');
  assert.match(render(d, 'view=published'), /Internal testing/);
  assert.doesNotMatch(render(d, 'view=published'), /class="rl-stage"[^<]*.*(?:Production|Closed testing)/);
  const overview = releaseOverview(d, d.projects, route(''), range);
  assert.match(overview, /2 days ago/);
  assert.match(overview, /80%/);
  assert.match(overview, /v1.0.19/);
});

test('latest versions use publication order and stay independent of stage and platform', () => {
  const d = fixture();
  d.repositories[web].releases.push(
    release(web, 14, { classification: 'stable', stage: 'development', platform: 'ios' }),
  );
  const s = stats(d);
  assert.equal(s.pre.tagName, 'v1.0.17');
  assert.equal(s.stable.tagName, 'v1.0.14');
  assert.equal(s.stable.stage, 'development');
  assert.match(render(d, 'view=published&class=stable'), /Development/);
  assert.doesNotMatch(render(d, 'view=published&class=stable'), /v1.0.17/);
  assert.match(render(d, 'view=history&stage=internal-testing'), /Build 29/);
  assert.doesNotMatch(render(d, 'view=history&stage=internal-testing'), /v1.0.17/);
});

test('IST days are inclusive, range filters and match gaps compose, invalid input never fabricates dates', () => {
  const d = fixture();
  assert.equal(releaseDay('2026-12-29T18:30:00Z'), asOf);
  const filtered = selectReleases(
    inventory(d, d.projects),
    route('platform=android&from=2026-12-26&to=2026-12-26&match=unmatched').q,
    asOf,
    range,
    false,
  );
  assert.equal(filtered.releases.length, 1);
  assert.equal(filtered.releases[0].tagName, 'v1.0.15');
  assert.match(render(d, 'view=history&from=2026-12-25&to=2026-12-20'), /Check the date range/);
  assert.match(render(d, 'view=history&from=2026-02-31'), /Check the date range/);
  assert.match(render(d, 'view=history&from=2027-01-01'), /No matching publications/);
  assert.doesNotMatch(render(d, 'from=2026-12-30'), /v1.0.18/);
});

test('closed, undated and zero-outstanding milestones remain visible with separate publication evidence', () => {
  const d = fixture();
  const html = render(d, 'when=undated');
  assert.match(html, /Unscheduled/);
  assert.match(html, /Completed/);
  assert.match(html, /Published/);
  assert.match(html, /v1.0.18/);
  assert.match(html, /v1.0.8/);
  assert.doesNotMatch(html, /v1.0.19/);
  assert.equal(html.match(/No matching release/g).length, 2);
  assert.match(
    render(d, 'view=history&repo=sample%2Fstatify-mobile-android'),
    /2 releases without a matching milestone/,
  );
  assert.equal(version('Release v1.2.3-rc.1 · QA'), '1.2.3-rc.1');
  assert.notEqual(version('1.2.3'), version('1.2.3-rc.1'));
  d.repositories[web].releases[0].milestone = 8;
  assert.equal(stats(d).latest.target.number, 8);
  delete d.repositories[web].releases[0].milestone;
  d.repositories[web].milestones.push(target(web, 42, { name: 'v1.0.17 Duplicate' }));
  assert.equal(stats(d).latest.milestoneState, 'ambiguous');
});

test('missing and partial reads do not invent confirmed absences, empty repositories stay distinct', () => {
  const d = fixture(),
    repo = d.repositories[web];
  repo.releases = null;
  d.repositories[android].milestoneCoverage = 'partial';
  assert.match(render(d, 'view=published'), /Release data unavailable/);
  assert.match(render(d, 'view=published&repo=sample%2Fservice-api'), /0 releases/);
  assert.match(render(d, ''), /Publication unverified/);
  assert.doesNotMatch(render(d, ''), /No matching release/);
  assert.doesNotMatch(render(d, 'view=history'), /No matching milestone/);
  assert.equal(stats(d).partial, true);
});

test('older pages are scoped, de-duplicated and sorted again before comparison', () => {
  const d = fixture(),
    repo = d.repositories[web];
  repo.nextReleasePage = 2;
  assert.match(render(d, 'view=history'), /Load older releases/);
  const response = {
    repo: web,
    page: 2,
    next: null,
    releases: [release(web, 7, { classification: 'stable', notes: 'not in summaries' })],
  };
  assert.throws(() => addPage(repo, { ...response, repo: android }));
  assert.throws(() => addPage(repo, { ...response, page: 3 }));
  assert.throws(() => addPage(repo, { ...response, releases: [release(android, 3)] }));
  d.repositories[web] = addPage(repo, response);
  assert.equal(stats(d).stable.page, 2);
  assert.equal(stats(d).stable.notes, undefined);
  assert.equal(stats(d).partial, false);
  assert.equal(addPage(repo, { ...response, releases: [release(web, 17)] }).releases.length, 2);
  assert.match(render(d, 'view=history'), /compare\/v1.0.7\.\.\.v1.0.12/);
});

test('inline notes escape HTML and limit linked work to same-repository public evidence', () => {
  const d = fixture(),
    item = stats(d).latest;
  const issue = {
    number: 1,
    kind: 'Issue',
    repo: web,
    state: 'CLOSED',
    milestone: item.target.url,
    url: 'https://github.com/' + web + '/issues/1',
    title: '<img onerror=alert(1)>',
  };
  d.projects[0].items.push(issue, {
    ...issue,
    number: 2,
    url: issue.url.slice(0, -1) + '2',
    reason: 'NOT_PLANNED',
  });
  item.notes =
    '## Notes\n<script>test()</script>\n[PR](https://github.com/' +
    web +
    '/pull/9) [external](https://example.com/bad) https://github.com/sample/other/pull/3';
  assert.deepEqual(
    linkedWork(d.projects, item, item.notes).map((i) => String(i.number)),
    ['1', '9'],
  );
  const html = notesHtml(item, d.projects);
  assert.doesNotMatch(html, /<script>|<img|href="https:\/\/example.com/);
  assert.match(html, /Completed issue #1/);
  assert.match(html, /Linked PR #9/);
  assert.match(html, /&lt;script&gt;/);
});

test('personal history links retain repository, filters and page, keeping the closed-issue route separate', () => {
  const r = route(
    'view=history&product=sample-1&repo=sample%2Fstatify&platform=web&class=prerelease&stage=unknown&from=2026-12-02&to=2026-12-29&batch=2&match=unmatched',
  );
  const link = viewLink('https://example.test/', { users: ['sample'], organizations: [] }, r);
  const decoded = decodeView(new URL(link).hash);
  const result = resolveRoute(decoded.route, fixture().projects);
  assert.equal(result.page, 'roadmap');
  for (const [k, v] of r.q) assert.equal(result.q.get(k), v);
  assert.match(sectionNavigation(result), /aria-current="page" class="selected">Release history/);
});
