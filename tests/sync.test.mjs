import { coverage, verifyInspector } from '../functions/sync-checks.js';
import { checkpointStore } from '../functions/sync-storage.js';
import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { atlasGitHubSync, atlasGitHubDetails, atlasPublicFeed } from '../functions/index.js';
import { detailsHandler } from '../functions/sync.js';
import {
  scopeFrom,
  detailRoute,
  githubClient,
  inspectRun,
  inventory,
  SyncError,
} from '../functions/sync-github.js';
import { buildLogs, inventoryLog, streams, digest } from '../functions/sync-records.js';
import { checkpoints, logWriter, runSync } from '../functions/sync-export.js';
import { recoverPublicJobs } from '../functions/sync-public.js';
import { createDelivery } from '../functions/delivery.js';

const env = {
  ATLAS_SYNC_ACCOUNT: 'Ada',
  ATLAS_SYNC_ORGS: 'Team',
  GCLOUD_PROJECT: 'test-project',
  ATLAS_PUBLIC_JOB_RECOVERY: 'true',
};
const scope = scopeFrom(env);
const base = {
  id: 42,
  owner: { login: 'Ada' },
  name: 'demo',
  full_name: 'Ada/demo',
  private: false,
  visibility: 'public',
  default_branch: 'main',
};
const restricted = { ...base, private: true, visibility: 'private' };
const org = { ...restricted, id: 43, owner: { login: 'Team' }, full_name: 'Team/demo', fork: true, archived: true };
const repo = { id: 42, repo: 'Ada/demo', public: true, defaultBranch: 'main' };
const end = Date.parse('2026-12-29T10:00:00Z'),
  start = end - 7200000;
const at = (ms) => new Date(start + ms).toISOString();
const run = {
  id: 14,
  repository: base,
  run_attempt: 1,
  run_number: 9,
  workflow_id: 20,
  name: 'omit-me',
  head_branch: 'omit-me',
  head_sha: 'b'.repeat(40),
  status: 'completed',
  conclusion: 'failure',
  event: 'push',
  created_at: at(0),
  run_started_at: at(3000),
  updated_at: at(9000),
};
const job = {
  id: 100,
  run_id: 14,
  name: 'omit-me',
  run_attempt: 1,
  head_sha: run.head_sha,
  conclusion: 'failure',
  started_at: at(3100),
  completed_at: at(8800),
  steps: [{ number: 1, name: 'omit-me', conclusion: 'failure', started_at: at(3200), completed_at: at(8500) }],
};
const artifact = {
  id: 47,
  size_in_bytes: 480,
  created_at: at(6000),
  name: 'omit-me',
  archive_download_url: 'omit-me',
};
const discover = {
  get: async () => ({ login: 'Ada' }),
  pages: async (path) => (path === '/user/repos' ? [base] : [org]),
};
const client = {
  get: async (p) => (p.endsWith('/demo') ? base : run),
  pages: async (p) => (p.endsWith('/jobs') ? [job] : [artifact]),
};
const publicPath = '/v1/public/Ada/demo/jobs/14',
  privatePath = '/v1/repos/Ada/demo/runs/14';
const tenant = 'abc12345';
const sleep = async () => {};

test('deploying the public feed requires no codebase-wide secret parameters', () => {
  const requireFunction = createRequire(new URL('../functions/index.js', import.meta.url));
  const { declaredParams } = requireFunction('firebase-functions/params');
  assert.deepEqual(
    declaredParams.filter((param) => param.type === 'secret'),
    [],
  );
});

test('only the scheduled worker binds both secrets and only the public feed has a Hosting rewrite', async () => {
  const { scheduleTrigger, secretEnvironmentVariables, serviceAccountEmail } = atlasGitHubSync.__endpoint;
  assert.equal(scheduleTrigger.schedule, '0 */2 * * *');
  assert.equal(scheduleTrigger.timeZone, 'UTC');
  assert.equal(scheduleTrigger.retryConfig.retryCount, 2);
  assert.deepEqual(
    secretEnvironmentVariables.map((x) => x.key),
    ['ATLAS_GITHUB_PAT', 'ATLAS_DYNATRACE_TOKEN'],
  );
  assert.deepEqual(atlasGitHubDetails.__endpoint.secretEnvironmentVariables, [{ key: 'ATLAS_GITHUB_PAT' }]);
  assert.notEqual(atlasGitHubDetails.__endpoint.serviceAccountEmail, serviceAccountEmail);
  assert.deepEqual(atlasGitHubDetails.__endpoint.httpsTrigger.invoker, ['private']);
  assert.equal(JSON.parse(JSON.stringify(atlasPublicFeed.__endpoint)).secretEnvironmentVariables, null);
  assert.match(atlasPublicFeed.__endpoint.serviceAccountEmail, /^atlas-feed@/);
  const config = JSON.parse(await readFile(new URL('../firebase.json', import.meta.url)));
  assert.ok(config.hosting.rewrites.every((x) => x.function.functionId === 'atlasPublicFeed'));
});

test('inventory validates account, includes restricted, archived and forked repos, and fails closed on owner drift', async () => {
  assert.throws(() => scopeFrom({ ATLAS_SYNC_ACCOUNT: 'Ada/other' }), /scope_config/);
  const repos = await inventory(discover, scope);
  assert.equal(repos.length, 2);
  assert.ok(repos[1].archived && repos[1].fork && !repos[1].public);
  await assert.rejects(inventory({ ...discover, get: async () => ({ login: 'other' }) }, scope), /github_identity/);
  await assert.rejects(inventory({ ...discover, pages: async () => [org] }, scope), /github_schema/);
  await assert.rejects(inventory({ ...discover, pages: async () => [] }, scope), /inventory_empty/);
});

test('GitHub uses fixed authenticated GETs, rejects redirects, paginates and honors its request budget', async () => {
  const requests = [];
  const api = githubClient('fixture', {
    limit: 2,
    send: async (url, options) => {
      assert.equal(options.redirect, 'error');
      assert.equal(options.method, 'GET');
      assert.equal(options.headers.Authorization, 'Bearer fixture');
      const u = new URL(url);
      assert.equal(u.origin, 'https://api.github.com');
      requests.push(u.searchParams.get('page'));
      return Response.json({ jobs: Array(requests.length === 1 ? 100 : 1).fill(job), total_count: 101 });
    },
  });
  await assert.rejects(api.get('/repos/../user'), /invalid_path/);
  await assert.rejects(api.get('https://elsewhere.invalid/user'), /invalid_path/);
  assert.equal((await api.pages('/repos/Ada/demo/jobs', {}, 'jobs')).length, 101);
  assert.deepEqual(requests, ['1', '2']);
  await assert.rejects(api.get('/user'), /github_budget/);
});

test('GitHub bounds throttling, transient retries, response errors and incomplete pages', async () => {
  const api = githubClient('fixture', { send: async () => new Response('omit-me', { status: 429 }) });
  await assert.rejects(api.get('/user'), /github_throttled/);
  await assert.rejects(api.get('/user'), /github_budget/);
  const broken = githubClient('fixture', {
    sleep,
    send: async () => {
      throw Error('omit-me');
    },
  });
  await assert.rejects(broken.get('/user'), { message: 'github_transport' });
  assert.equal(broken.used(), 3);
  const partial = githubClient('fixture', { send: async () => Response.json({ total_count: 2, jobs: [job] }) });
  await assert.rejects(partial.pages('/user', {}, 'jobs'), /github_partial/);
});

test('public inspection rejects private repositories before reading jobs, and rechecks visibility before publishing', async () => {
  for (const path of [
    '/v1/repos/unlisted/demo/runs/14',
    '/v1/repos/ada/../runs/14',
    privatePath + '/more',
    publicPath.replace('jobs', 'runs'),
  ])
    assert.equal(detailRoute(path, scope), null);
  const route = detailRoute(publicPath, scope);
  let reads = 0;
  await assert.rejects(
    inspectRun(
      {
        get: async () => {
          reads++;
          return restricted;
        },
      },
      route,
    ),
    { status: 404 },
  );
  assert.equal(reads, 1);
  let visible = true;
  await assert.rejects(
    inspectRun(
      {
        ...client,
        get: async (p) => {
          if (p.endsWith('/demo')) return visible ? base : restricted;
          visible = false;
          return run;
        },
      },
      route,
    ),
    { status: 404 },
  );
  const result = await inspectRun(client, route);
  assert.deepEqual(Object.keys(result), ['jobs', 'total']);
  assert.equal(result.jobs[0].steps[0].number, 1);
  await assert.rejects(
    inspectRun({ ...client, pages: async () => [{ ...job, run_id: 234 }] }, route),
    /job_identity/,
  );
});

test('private details allow approved restricted runs, reject write and query paths and suppress provider error bodies', async () => {
  const request = async (p, method = 'GET', query = {}, api = client) => {
    const res = {
      headers: {},
      code: 200,
      set(k, v) {
        this.headers[k] = v;
        return this;
      },
      status(n) {
        this.code = n;
        return this;
      },
      end() {
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };
    await detailsHandler({ path: p, method, query }, res, env, () => api);
    assert.equal(res.headers['Cache-Control'], 'private, no-store');
    return res;
  };
  const res = await request(
    privatePath,
    'GET',
    {},
    { ...client, get: async (p) => (p.endsWith('/demo') ? restricted : run) },
  );
  assert.equal(res.body.artifacts[0].bytes, 480);
  assert.ok(!JSON.stringify(res.body).includes('archive_download_url'));
  assert.equal((await request(privatePath, 'HEAD')).code, 405);
  assert.equal((await request(privatePath, 'POST')).code, 405);
  assert.equal((await request(privatePath, 'GET', { url: 'no' })).code, 404);
  assert.equal((await request(publicPath, 'GET', {}, { get: async () => restricted })).code, 404);
  const error = await request(
    privatePath,
    'GET',
    {},
    {
      get: async () => {
        throw Error('omit-me');
      },
    },
  );
  assert.equal(error.code, 503);
  assert.deepEqual(error.body, { error: 'details_unavailable' });
});

test('public job recovery is scoped, opt-in and uses a fixed workload-identity audience', async () => {
  const opts = {
    env,
    token: async (aud) => {
      assert.equal(aud, 'https://us-east1-test-project.cloudfunctions.net/atlasGitHubDetails');
      return 'identity';
    },
    send: async (url, options) => {
      assert.ok(url.endsWith('atlasGitHubDetails' + publicPath));
      assert.equal(options.headers.Authorization, 'Bearer identity');
      assert.equal(options.redirect, 'error');
      return Response.json({
        ...(await inspectRun(client, detailRoute(publicPath, scope))),
        artifacts: [artifact],
      });
    },
  };
  const result = await recoverPublicJobs(repo.repo, '14', opts);
  assert.ok(!result.artifacts && result.jobs.length === 1);
  await assert.rejects(recoverPublicJobs('other/demo', '14', opts), /recovery_scope/);
  await assert.rejects(recoverPublicJobs('Ada/..', '14', opts), /recovery_scope/);
  await assert.rejects(
    recoverPublicJobs(repo.repo, '14', { ...opts, env: { ...env, ATLAS_PUBLIC_JOB_RECOVERY: 'false' } }),
    /recovery_config/,
  );
});

test('only a confirmed public board job can recover from anonymous quota limits', async () => {
  let calls = 0;
  const membership = async () => ({ projects: [{ public: true, owner: 'Ada', repos: [repo.repo] }] });
  const blocked = async () => {
    throw Object.assign(Error('capacity'), { retryAfter: 90 });
  };
  const deliver = createDelivery(membership, blocked, Date.now, async () => {
    calls++;
    return { jobs: [], total: 0 };
  });
  const route = { owner: { account: 'ada' }, type: 'jobs', repo: repo.repo, id: '14' };
  await assert.rejects(deliver({ ...route, repo: 'Ada/other' }), { status: 404 });
  assert.equal(calls, 0);
  assert.equal((await deliver(route)).total, 0);
  await deliver(route);
  assert.equal(calls, 1);
  await assert.rejects(
    createDelivery(membership, blocked, Date.now, async () => {
      throw Error('sensitive');
    })(route),
    { retryAfter: 90 },
  );
});

test('completed attempts log numeric timing and attribution without free text, URLs or raw job output', async () => {
  const details = await inspectRun(client, detailRoute(privatePath, scope));
  const logs = buildLogs(repo, run, details);
  assert.deepEqual(
    logs.map((row) => row['atlas.event_type']),
    ['github.run', 'github.job', 'github.step', 'github.artifact'],
  );
  assert.equal(logs[0]['github.start_delay_ms'], 3000);
  assert.equal(logs[0]['github.elapsed_to_update_ms'], 6000);
  assert.equal(logs[0]['github.artifact_bytes'], 480);
  assert.equal(logs[0].status, 'ERROR');
  assert.equal(logs[1]['github.duration_ms'], 5700);
  assert.equal(logs[2]['github.duration_ms'], 5300);
  assert.ok(!JSON.stringify(logs).includes('omit-me'));
  assert.equal(new Set(logs.map((row) => row['event.id'])).size, 4);
  assert.deepEqual(buildLogs(repo, run, details), logs);
});

test('pending runs are revisited after a boundary and previous attempts have distinct keys', async () => {
  const active = { ...run, status: 'queued', conclusion: null };
  const source = {
    get: async (p) => (p.endsWith('/14') ? run : { workflow_runs: [] }),
    pages: async (p) => (p.endsWith('/runs') ? [active] : client.pages(p)),
  };
  const first = await streams.builds(source, repo, start, end);
  assert.deepEqual(first.pending, [14]);
  assert.equal(first.logs.length, 1);
  const later = { ...source, pages: async (p) => (p.endsWith('/runs') ? [] : client.pages(p)) };
  const next = await streams.builds(later, repo, end, end + 7200000, first.pending);
  assert.deepEqual(next.pending, []);
  assert.equal(next.logs.length, 4);
  const rerun = { ...run, run_attempt: 2, updated_at: at(30000) };
  const recent = {
    ...later,
    get: async (p) => (p.endsWith('/1') ? run : { workflow_runs: [rerun] }),
    pages: async (p) => (p.includes('/attempts/2/') ? [{ ...job, run_attempt: 2, id: 101 }] : later.pages(p)),
  };
  const result = await streams.builds(recent, repo, start, end);
  const runs = result.logs.filter((l) => l['atlas.event_type'] === 'github.run');
  assert.deepEqual(
    runs.map((l) => l['github.run.attempt']),
    [1, 2],
  );
  assert.notEqual(runs[0]['event.id'], runs[1]['event.id']);
});

test('a dense filtered run interval splits without crossing a second or falsely marking the page complete', async () => {
  const ranges = [];
  const source = {
    get: async () => ({ workflow_runs: [] }),
    pages: async (p, q) => {
      ranges.push(q.created);
      if (ranges.length === 1) throw new SyncError('github_page_limit');
      return [];
    },
  };
  await streams.builds(source, repo, start, start + 2000);
  assert.deepEqual(ranges.slice(1), [
    '2026-12-29T08:00:00Z..2026-12-29T08:00:00Z',
    '2026-12-29T08:00:01Z..2026-12-29T08:00:01Z',
  ]);
  ranges.length = 0;
  await assert.rejects(streams.builds(source, repo, start, start + 1000), /github_density/);
});

test('work, releases, deployments and commits export bounded evidence and honor exclusive upper boundaries', async () => {
  const data = {
    number: 5,
    state: 'closed',
    updated_at: at(1000),
    title: 'omit-me',
    comments: 'omit-me',
    merged_at: at(100),
    body: 'omit-me',
  };
  const api = {
    get: async () => data,
    pages: async (p) => {
      if (p.endsWith('/issues'))
        return [data, { ...data, number: 6, updated_at: at(7200000) }, { ...data, pull_request: {} }];
      if (p.endsWith('/reviews')) return [{ id: 12, state: 'APPROVED', body: 'omit-me', submitted_at: at(500) }];
      if (p.endsWith('/releases'))
        return [
          { id: 21, published_at: at(6000), tag_name: 'v1.2.3' },
          { id: 22, draft: true },
        ];
      if (p.endsWith('/deployments'))
        return [{ id: 65, created_at: at(100), environment: 'omit-me', payload: 'omit-me' }];
      if (p.endsWith('/statuses')) return [{ id: 81, created_at: at(200), state: 'pending' }];
      if (p.endsWith('/commits'))
        return [{ sha: run.head_sha, commit: { message: 'omit-me', committer: { date: at(200) } } }];
      throw Error('unexpected');
    },
  };
  const work = await streams.work(api, repo, start, end);
  assert.deepEqual(
    work.logs.map((l) => l['atlas.event_type']),
    ['github.issue.snapshot', 'github.pull_request.snapshot', 'github.review'],
  );
  const releases = await streams.releases(api, repo, start, end);
  assert.equal(releases.logs[0]['github.release.version'], 'v1.2.3');
  const deployments = await streams.deployments(api, repo, start, end);
  assert.deepEqual(deployments.pending, [65]);
  const commits = await streams.commits(api, repo, start, end);
  assert.equal(commits.logs[0]['github.commit.sha'], run.head_sha);
  assert.ok(!JSON.stringify([work, releases, deployments, commits]).includes('omit-me'));
});

test('Dynatrace delivery deduplicates, splits, retries and accepts only full success', async () => {
  const sent = [],
    rows = Array.from({ length: 105 }, (_, i) => inventoryLog({ ...repo, id: 42 + i }, end));
  const write = logWriter(tenant, 'fixture', {
    sleep,
    send: async (url, options) => {
      assert.equal(url, 'https://abc12345.live.dynatrace.com/api/v2/logs/ingest');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.Authorization, 'Api-Token fixture');
      assert.equal(options.method, 'POST');
      sent.push(JSON.parse(options.body).length);
      return new Response(null, { status: sent.length === 1 ? 429 : 204 });
    },
  });
  assert.equal(await write([...rows, rows[0]]), 105);
  assert.deepEqual(sent, [100, 100, 5]);
  assert.throws(() => logWriter('evil.invalid/path', 'fixture'), /ingest_config/);
  await assert.rejects(write([{ ...rows[0], content: 'x'.repeat(16000) }]), /oversize_event/);
  for (const [status, code] of [
    [200, 'ingest_partial'],
    [401, 'ingest_http'],
    [502, 'ingest_http'],
  ]) {
    let tries = 0;
    const writer = logWriter(tenant, 'fixture', {
      sleep,
      send: async () => {
        tries++;
        return new Response('omit-me', { status });
      },
    });
    await assert.rejects(writer(rows), { message: code });
    assert.equal(tries, status === 502 ? 3 : 1);
  }
});

function fakeDb() {
  const docs = new Map();
  return {
    docs,
    read: async (key) => structuredClone(docs.get(key) || { generation: '0', value: null }),
    replace: async (key, expected, value) => {
      if ((docs.get(key)?.generation ?? '0') !== expected) throw new SyncError('lease_lost');
      const generation = String(Number(expected) + 1);
      docs.set(key, { generation, value: structuredClone(value) });
      return generation;
    },
  };
}
test('checkpoint leases reject overlaps and stale writes without storing names or payloads', async () => {
  const db = fakeDb();
  let now = 0;
  const claim = checkpoints(db, tenant, () => now);
  const first = await claim(repo, end);
  assert.equal(first.state.start, start);
  await assert.rejects(claim(repo, end), /sync_busy/);
  now += 601000;
  const second = await claim(repo, end + 7200000);
  assert.equal(second.state.start, start);
  await assert.rejects(first.finish({}), /lease_lost/);
  await second.finish({ builds: { end, pending: [14] } });
  assert.ok(!JSON.stringify([...db.docs]).includes(repo.repo));
  assert.deepEqual((await claim(repo, end)).state.streams.builds.pending, [14]);
});

test('failed export preserves lower bound, independent streams retry, successful schedule replay sends nothing', async () => {
  const db = fakeDb(),
    starts = [],
    sent = [];
  let fail = true;
  const config = {
    client: discover,
    scope,
    claim: checkpoints(db, tenant),
    scheduleTime: at(7200000),
    clock: () => end + 3 * 86400000,
    collectors: {
      builds: async (c, r, s) => {
        starts.push(s);
        return { logs: [buildLogs(r, run, null)[0]], pending: [14] };
      },
      work: async () => {
        if (fail) throw Error('omit-me');
        return { logs: [] };
      },
    },
    write: async (rows) => {
      sent.push(rows);
      return rows.length;
    },
  };
  const outage = await runSync({
    ...config,
    write: async () => {
      throw new SyncError('ingest_partial');
    },
  });
  assert.equal(outage.accepted, 0);
  assert.equal(outage.failed, 4);
  assert.ok(!JSON.stringify(outage).includes('omit-me'));
  const partial = await runSync(config);
  assert.equal(partial.failed, 2);
  assert.equal(partial.accepted, 4);
  fail = false;
  const recovered = await runSync(config);
  assert.equal(recovered.failed, 0);
  assert.equal(recovered.accepted, 0);
  await runSync(config);
  assert.equal(sent.length, 2);
  assert.deepEqual(starts, [start, start, start, start]);
  const late = await runSync({ ...config, scheduleTime: at(7200000 + 2 * 86400000) });
  assert.equal(late.behind, 4);
  assert.equal(starts.at(-1), end);
});

test('disabled issues can still supply changed PRs, while unexpected denials retain the stream for retry', async () => {
  const api = {
    pages: async (path) => {
      if (path.endsWith('/issues')) throw new SyncError('github_http', 404);
      if (path.endsWith('/pulls')) return [{ number: 9, updated_at: at(100) }];
      return [];
    },
    get: async () => ({ number: 9, updated_at: at(100), state: 'open' }),
  };
  const result = await streams.work(api, { ...repo, hasIssues: false }, start, end);
  assert.equal(result.logs[0]['atlas.event_type'], 'github.pull_request.snapshot');
  await assert.rejects(streams.work(api, { ...repo, hasIssues: true }, start, end), { status: 404 });
});

test('404s produce one coverage warning per window, hold the cursor and recover on a later schedule', async () => {
  const db = fakeDb(),
    sent = [],
    starts = [];
  let available = false;
  const config = {
    client: discover,
    scope,
    claim: checkpoints(db, tenant),
    scheduleTime: at(7200000),
    clock: () => end + 3 * 86400000,
    collectors: {
      deployments: async (c, r, s) => {
        starts.push(s);
        if (!available) throw new SyncError('github_http', 404);
        return { logs: [] };
      },
    },
    write: async (rows) => {
      sent.push(...rows);
      return rows.length;
    },
  };
  assert.equal((await runSync(config)).unavailable, 2);
  await runSync(config);
  assert.equal(sent.filter((x) => x['atlas.event_type'] === 'github.collection.unavailable').length, 2);
  available = true;
  const recovered = await runSync({ ...config, scheduleTime: at(14400000) });
  assert.equal(recovered.unavailable, 0);
  assert.deepEqual(starts, [start, start, start, start]);
});

test('platform ingestion uses Bearer and preserves the event type outside reserved Dynatrace fields', async () => {
  const write = logWriter(tenant, 'dt0s16.fixture', {
    send: async (url, options) => {
      assert.equal(options.headers.Authorization, 'Bearer dt0s16.fixture');
      const [row] = JSON.parse(options.body);
      assert.equal(row['atlas.event_type'], 'github.repository.snapshot');
      assert.ok(!Object.hasOwn(row, 'event.type'));
      return new Response(null, { status: 204 });
    },
  });
  assert.equal(await write([inventoryLog(repo, end)]), 1);
});

test('checkpoint storage fixes the host, project, prefix and generation for conditional writes', async () => {
  const key = 'c'.repeat(64);
  const seen = [];
  const store = checkpointStore('example-project', {
    token: async () => 'fixture',
    send: async (url, options) => {
      const target = new URL(url);
      assert.equal(target.origin, 'https://storage.googleapis.com');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.Authorization, 'Bearer fixture');
      assert.ok(target.pathname.includes('/b/example-project.firebasestorage.app/o'));
      seen.push(options.method);
      if (options.method === 'GET') {
        assert.ok(decodeURIComponent(target.pathname).endsWith('/atlas-sync/v1/' + key + '.json'));
        if (seen.length === 1) return new Response(null, { status: 404 });
        return new Response('{}', {
          headers: {
            'content-length': '2',
            'x-goog-generation': '98765432101234567',
            'last-modified': new Date(end).toUTCString(),
          },
        });
      }
      assert.equal(target.searchParams.get('name'), 'atlas-sync/v1/' + key + '.json');
      if (target.searchParams.get('ifGenerationMatch') === '0')
        return Response.json({ generation: '98765432101234567' });
      assert.equal(target.searchParams.get('ifGenerationMatch'), '98765432101234567');
      return new Response(null, { status: 412 });
    },
  });
  assert.throws(() => checkpointStore('foreign/bucket'), /storage_project/);
  await assert.rejects(store.read('../other'), /storage_key/);
  assert.deepEqual(await store.read(key), { generation: '0', value: null });
  const generation = await store.replace(key, '0', {});
  assert.equal(generation, '98765432101234567');
  assert.deepEqual(await store.read(key), { generation, modifiedAt: end, value: {} });
  await assert.rejects(store.replace(key, generation, {}), /lease_lost/);
  assert.deepEqual(seen, ['GET', 'POST', 'GET', 'POST']);
});

test('checkpoint denial and missing generations fail closed before writing', async () => {
  const key = 'd'.repeat(64);
  for (const [response, message] of [
    [new Response('private error', { status: 403 }), 'storage_http'],
    [new Response('{}', { headers: { 'content-length': '2', 'x-goog-generation': '4' } }), 'storage_modified'],
    [new Response('{}', { headers: { 'content-length': '2', 'last-modified': new Date(end).toUTCString() } }), 'storage_generation'],
  ]) {
    const store = checkpointStore('example-project', { token: async () => 'fixture', send: async () => response });
    await assert.rejects(store.read(key), { message });
  }
});

test('two simultaneous claims on an empty object cannot both acquire it', async () => {
  const claim = checkpoints(fakeDb(), tenant);
  const result = await Promise.allSettled([claim(repo, end), claim(repo, end)]);
  assert.equal(result.filter((entry) => entry.status === 'fulfilled').length, 1);
  assert.equal(result.find((entry) => entry.status === 'rejected').reason.code, 'lease_lost');
});

test('manual dispatch never closes a future window and a delayed retry never borrows a newer one', async () => {
  const db = fakeDb();
  const ranges = [];
  const config = {
    client: discover,
    scope,
    claim: checkpoints(db, tenant),
    clock: () => end + 3600000,
    scheduleTime: at(14400000),
    collectors: {
      work: async (_, r, from, until) => {
        ranges.push([from, until]);
        return { logs: [] };
      },
    },
    write: async (rows) => rows.length,
  };
  assert.equal((await runSync(config)).accepted, 2);
  assert.equal((await runSync(config)).accepted, 0);
  const delayed = { ...config, clock: () => end + 21600000, scheduleTime: at(7200000) };
  assert.equal((await runSync(delayed)).accepted, 0);
  assert.equal((await runSync({ ...delayed, scheduleTime: at(14400000) })).accepted, 2);
  assert.deepEqual(ranges, [[start, end], [start, end], [end, end + 7200000], [end, end + 7200000]]);
  await assert.rejects(runSync({ ...config, scheduleTime: 'invalid' }), /sync_time/);
});

test('an early checkpoint reopens only unobserved time and preserves pending and lagging streams', async () => {
  const db = fakeDb();
  const claim = checkpoints(db, tenant);
  const original = await claim(repo, end);
  await original.finish({
    inventory: { end },
    builds: { end, pending: [14] },
    work: { end: start, pending: [], unavailableAt: end },
    commits: { end: start + 60000, pending: [] },
  });
  const modifiedAt = start + 3600000;
  const doc = [...db.docs.values()][0];
  doc.modifiedAt = modifiedAt;
  const fixed = await claim(repo, end);
  assert.equal(fixed.repaired, true);
  assert.deepEqual(fixed.state.streams, {
    inventory: { end: modifiedAt - 600000 },
    builds: { end: modifiedAt - 600000, pending: [14] },
    work: { end: start, pending: [] },
    commits: { end: start + 60000, pending: [] },
  });
  await fixed.finish({ builds: { end, pending: [] } });
  [...db.docs.values()][0].modifiedAt = end;
  assert.equal((await claim(repo, end)).repaired, false);
});

test('a new repository cannot mask a missing baseline member or change collection scope', async () => {
  const baseline = [42, 44].map((n) => digest(String(n)).slice(0, 16)).join(',');
  assert.deepEqual(coverage([repo]), {});
  assert.throws(() => coverage([repo], 'invalid'), /coverage_config/);
  const stats = await runSync({
    client: discover,
    scope,
    claim: checkpoints(fakeDb(), tenant),
    scheduleTime: at(7200000),
    clock: () => end,
    collectors: {},
    onInventory: (repos) => coverage(repos, baseline),
    write: async (rows) => rows.length,
  });
  assert.equal(stats.expected, 2);
  assert.equal(stats.missing, 1);
  assert.equal(stats.repositories, 2);
  assert.equal(stats.accepted, 2);
  assert.ok(!JSON.stringify(stats).includes('demo'));
  assert.deepEqual(coverage([{ id: 44 }, repo, org], baseline), { expected: 2, missing: 0 });
});

test('storage isolation requires an explicit 403 on a random sibling metadata request', async () => {
  const paths = new Set();
  for (const status of [403, 200, 404, 401, 500]) {
    const db = checkpointStore('test-project', {
      token: async () => 'fixture',
      send: async (url, options) => {
        const target = new URL(url);
        const path = decodeURIComponent(target.pathname);
        assert.equal(target.hostname, 'storage.googleapis.com');
        assert.match(path, /\/o\/atlas-sync-deny\/[a-f0-9-]{36}$/);
        assert.equal(target.search, '?fields=generation');
        assert.equal(options.redirect, 'error');
        assert.equal(options.method, 'GET');
        paths.add(path);
        return new Response('omit-me', { status });
      },
    });
    if (status === 403) assert.equal(await db.verifyIsolation(), true);
    else await assert.rejects(db.verifyIsolation(), /storage_scope|storage_http/);
  }
  assert.equal(paths.size, 5);
});

test('inspector verification expires and rejects invalid or changed samples before requesting identity', async () => {
  const repos = await inventory(discover, scope);
  const config = { ...env, ATLAS_VERIFY_PUBLIC: '42:14', ATLAS_VERIFY_RESTRICTED: '43:15' };
  const opts = { clock: () => start, token: async () => assert.fail('unexpected identity request') };
  assert.equal(await verifyInspector(repos, config, opts), undefined);
  assert.equal(await verifyInspector(repos, { ...config, ATLAS_VERIFY_UNTIL: at(0) }, opts), undefined);
  for (const change of [
    { ATLAS_VERIFY_UNTIL: at(3600001) },
    { ATLAS_VERIFY_UNTIL: 'invalid' },
    { ATLAS_VERIFY_PUBLIC: '43:15' },
    { ATLAS_VERIFY_RESTRICTED: '42:14' },
    { ATLAS_VERIFY_PUBLIC: '42:14?query' },
    { GCLOUD_PROJECT: 'x.invalid/path' },
  ]) {
    await assert.rejects(verifyInspector(repos, { ...config, ATLAS_VERIFY_UNTIL: at(60000), ...change }, opts), /probe_/);
  }
});

test('inspector verification checks both projections and denies private and cross-owner reads', async () => {
  const repos = await inventory(discover, scope);
  const config = {
    ...env, ATLAS_VERIFY_UNTIL: at(60000), ATLAS_VERIFY_PUBLIC: '42:14', ATLAS_VERIFY_RESTRICTED: '43:15',
  };
  const audience = 'https://us-east1-test-project.cloudfunctions.net/atlasGitHubDetails';
  const paths = [];
  let leak = false;
  const opts = {
    clock: () => start,
    token: async (url) => {
      assert.equal(url, audience);
      return 'fixture';
    },
    send: async (url, options) => {
      assert.ok(url.startsWith(audience + '/v1/'));
      assert.equal(options.headers.Authorization, 'Bearer fixture');
      assert.equal(options.redirect, 'error');
      const path = url.slice(audience.length);
      paths.push(path);
      const headers = { 'cache-control': 'private, no-store' };
      if (path.includes('atlas_invalid') || (path.includes('/public/Team') && !leak))
        return new Response(null, { status: 404 });
      if (path.includes('/public/')) return Response.json({ total: 1, jobs: [job] }, { headers });
      const id = path.includes('/Team/') ? 15 : 14;
      return Response.json({ run: { id }, jobs: [job], artifacts: [] }, { headers });
    },
  };
  assert.deepEqual(await verifyInspector(repos, config, opts), {
    publicJobs: 1, privateJobs: 1, restrictedProjectionDenied: true,
  });
  assert.equal(paths.length, 5);
  leak = true;
  await assert.rejects(verifyInspector(repos, config, opts), /probe_status/);
});
