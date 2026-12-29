import { createHash } from 'node:crypto';
import { check, SyncError, id, sha, date, tag, validateRun, runDetails } from './sync-github.js';

export const digest = (s) => createHash('sha256').update(s).digest('hex');
const iso = (n) => new Date(n).toISOString();
const epoch = (d) => Date.parse(d);
const timing = (start, end) =>
  date(start) && date(end) && epoch(end) >= epoch(start) ? epoch(end) - epoch(start) : null;
const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : null);
const clean = (data) =>
  Object.fromEntries(
    Object.entries(data).filter(([, v]) => v != null && (typeof v !== 'number' || Number.isFinite(v))),
  );

// Do not export workflow arguments, names of steps, actor identities, arbitrary
// branch labels, titles, file contents, URLs, provider messages or log text.
function record(repo, type, key, at, fields = {}) {
  check(date(at) && key, 'source_identity');
  return clean({
    'service.name': 'project-atlas',
    'log.source': 'github.delivery',
    'atlas.schema': 1,
    'atlas.event_type': 'github.' + type,
    'event.id': digest([repo.id, type, key].join(':')),
    'github.repository': repo.repo,
    'github.repository.id': repo.id,
    'github.visibility': repo.public ? 'public' : 'restricted',
    'github.source_time': date(at),
    content: 'GitHub ' + type,
    status: ['failure', 'failed', 'error', 'timed_out', 'startup_failure'].includes(fields['github.result'])
      ? 'ERROR'
      : 'INFO',
    ...fields,
  });
}
export function inventoryLog(repo, end) {
  return record(repo, 'repository.snapshot', end, iso(end), {
    'github.archived': repo.archived,
    'github.issues_enabled': repo.hasIssues,
    'github.fork': repo.fork,
    'github.open_issues_and_prs': repo.openIssues,
    'github.last_push': repo.pushedAt,
  });
}

export function unavailableLog(repo, source, end) {
  return record(repo, 'collection.unavailable', source + ':' + end, iso(end), {
    'github.stream': source,
    'github.http_status': 404,
    status: 'WARN',
  });
}

async function work(client, repo, start, end) {
  const path = '/repos/' + repo.repo;
  let rows;
  try {
    rows = await client.pages(
      path + '/issues',
      { state: 'all', since: iso(start - 1000), sort: 'updated', direction: 'asc' },
      null,
      20,
      (x) => epoch(x.updated_at) >= end,
    );
  } catch (error) {
    // Some repositories disable issues but still expose pull requests.
    if (repo.hasIssues !== false || ![404, 410].includes(error.status)) throw error;
    const pulls = await client.pages(
      path + '/pulls',
      { state: 'all', sort: 'updated', direction: 'desc' },
      null,
      20,
      (x) => epoch(x.updated_at) < start,
    );
    rows = pulls.map(({ number, updated_at }) => ({ number, updated_at, pull_request: true }));
  }
  const logs = [];
  for (const item of rows) {
    check(id(item.number) && date(item.updated_at));
    if (epoch(item.updated_at) < start || epoch(item.updated_at) >= end) continue;
    const pr = item.pull_request;
    const data = pr ? await client.get(path + '/pulls/' + item.number) : item;
    check(data.number === item.number && date(data.updated_at));
    const at = data.updated_at;
    logs.push(
      record(repo, pr ? 'pull_request.snapshot' : 'issue.snapshot', item.number + ':' + at, at, {
        'github.number': item.number,
        'github.state': tag(data.state),
        'github.created_at': date(data.created_at),
        'github.closed_at': date(data.closed_at),
        'github.merged_at': date(data.merged_at),
        'github.comments': count(data.comments),
        'github.review_comments': count(data.review_comments),
        'github.commit.sha': sha(data.head?.sha),
        'github.merge.sha': data.merged_at ? sha(data.merge_commit_sha) : null,
        'github.additions': count(data.additions),
        'github.deletions': count(data.deletions),
        'github.files_changed': count(data.changed_files),
      }),
    );
    if (!pr) continue;
    const reviews = await client.pages(path + '/pulls/' + item.number + '/reviews');
    for (const review of reviews) {
      if (!review.submitted_at || epoch(review.submitted_at) < start || epoch(review.submitted_at) >= end) continue;
      check(id(review.id));
      logs.push(
        record(repo, 'review', String(review.id), review.submitted_at, {
          'github.number': item.number,
          'github.review.id': review.id,
          'github.state': tag(review.state),
          'github.commit.sha': sha(review.commit_id),
        }),
      );
    }
  }
  return { logs };
}

async function commits(client, repo, start, end) {
  let rows;
  try {
    rows = await client.pages('/repos/' + repo.repo + '/commits', { since: iso(start), until: iso(end - 1000) });
  } catch (err) {
    if (err.status === 409 && repo.size === 0) return { logs: [] };
    throw err;
  }
  const logs = rows.map((row) => {
    check(sha(row.sha));
    return record(repo, 'commit', row.sha, row.commit?.committer?.date, {
      'github.commit.sha': row.sha,
      'github.parents': count(row.parents?.length),
    });
  });
  return { logs };
}

const releaseName = (s) =>
  typeof s === 'string' && /^v?\d+(\.\d+){1,3}([+-][a-z0-9.-]{1,30})?$/i.test(s) ? s : null;
async function releases(client, repo, start, end) {
  const rows = await client.pages('/repos/' + repo.repo + '/releases', {}, null, 30);
  const logs = [];
  for (const row of rows) {
    if (row.draft || !row.published_at) continue;
    check(id(row.id) && date(row.published_at));
    if (epoch(row.published_at) < start || epoch(row.published_at) >= end) continue;
    logs.push(
      record(repo, 'release', String(row.id), row.published_at, {
        'github.release.id': row.id,
        'github.release.version': releaseName(row.tag_name),
        'github.prerelease': row.prerelease === true,
      }),
    );
  }
  return { logs };
}

async function deployments(client, repo, start, end, pending = []) {
  const path = '/repos/' + repo.repo + '/deployments';
  const records = await client.pages(path, {}, null, 20, (d) => epoch(d.created_at) < start);
  const values = new Map();
  for (const d of records) {
    check(id(d.id) && date(d.created_at));
    if (epoch(d.created_at) >= start && epoch(d.created_at) < end) values.set(d.id, d);
  }
  for (const n of pending)
    if (!values.has(n)) {
      try {
        values.set(n, await client.get(path + '/' + n));
      } catch (error) {
        if (error.status !== 404) throw error;
      }
    }
  const logs = [],
    next = [];
  for (const [n, d] of values) {
    check(d.id === n);
    const info = {
      'github.deployment.id': n,
      'github.commit.sha': sha(d.sha),
      'github.production': d.production_environment === true,
      'github.environment':
        /^(prod(uction)?|pre[-_]?prod(uction)?|staging|qa|uat|development|test|github-pages)$/i.test(d.environment)
          ? d.environment
          : 'other',
    };
    if (epoch(d.created_at) >= start) logs.push(record(repo, 'deployment', String(n), d.created_at, info));
    const statuses = await client.pages(path + '/' + n + '/statuses');
    for (const s of statuses) {
      check(id(s.id) && date(s.created_at));
      if (epoch(s.created_at) >= start && epoch(s.created_at) < end)
        logs.push(
          record(repo, 'deployment.status', n + ':' + s.id, s.created_at, {
            ...info,
            'github.result': tag(s.state),
          }),
        );
    }
    if (
      !statuses.some(
        (s) => epoch(s.created_at) < end && ['success', 'failure', 'error', 'inactive'].includes(s.state),
      ) &&
      end - epoch(d.created_at) < 7 * 86400000
    )
      next.push(n);
  }
  return { logs, pending: next };
}

export function buildLogs(repo, run, details) {
  const key = run.id + ':' + run.run_attempt;
  const common = {
    'github.run.id': run.id,
    'github.run.attempt': run.run_attempt,
    'github.workflow.id': run.workflow_id,
    'github.commit.sha': sha(run.head_sha),
    'github.default_branch': run.head_branch === repo.defaultBranch,
    'github.trigger': tag(run.event),
  };
  const finished = run.status === 'completed';
  const logs = [
    record(repo, 'run', key + ':' + run.updated_at, run.updated_at, {
      ...common,
      'github.run.number': run.run_number,
      'github.status': tag(run.status),
      'github.result': tag(run.conclusion || run.status),
      'github.created_at': date(run.created_at),
      'github.started_at': date(run.run_started_at),
      'github.start_delay_ms': run.run_attempt === 1 ? timing(run.created_at, run.run_started_at) : null,
      'github.elapsed_to_update_ms': finished ? timing(run.run_started_at, run.updated_at) : null,
      'github.jobs': details?.jobs.length,
      'github.artifacts': details?.artifacts.length,
      'github.artifact_bytes': details?.artifacts.reduce((n, a) => n + a.bytes, 0),
    }),
  ];
  if (!details) return logs;
  for (const job of details.jobs) {
    const group = { ...common, 'github.job.id': job.id };
    const row = (item) => ({
      'github.result': item.state,
      'github.started_at': item.started,
      'github.completed_at': item.ended,
      'github.duration_ms': timing(item.started, item.ended),
    });
    logs.push(record(repo, 'job', key + ':' + job.id, job.ended || run.updated_at, { ...group, ...row(job) }));
    for (const step of job.steps) {
      check(Number.isSafeInteger(step.number));
      logs.push(
        record(repo, 'step', key + ':' + job.id + ':' + step.number, step.ended || run.updated_at, {
          ...group,
          ...row(step),
          'github.step.number': step.number,
        }),
      );
    }
  }
  for (const a of details.artifacts)
    logs.push(
      record(repo, 'artifact', run.id + ':' + a.id, a.created || run.updated_at, {
        'github.run.id': run.id,
        'github.artifact.id': a.id,
        'github.artifact_bytes': a.bytes,
        'github.expired': a.expired,
        'github.expires_at': a.expires,
      }),
    );
  return logs;
}

// A filtered Actions search is limited to 1,000 records. Split dense intervals
// at whole seconds. Never advance over an unrepresentable interval.
async function runsBetween(client, path, start, end) {
  const created = iso(start).slice(0, 19) + 'Z..' + iso(end - 1000).slice(0, 19) + 'Z';
  try {
    const rows = await client.pages(path, { created }, 'workflow_runs', 10);
    if (rows.length < 1000) return rows;
  } catch (error) {
    if (!(error instanceof SyncError) || !['github_page_limit', 'github_partial'].includes(error.code)) throw error;
  }
  const mid = start + Math.floor((end - start) / 2000) * 1000;
  check(mid > start, 'github_density');
  return [...(await runsBetween(client, path, start, mid)), ...(await runsBetween(client, path, mid, end))];
}

async function builds(client, repo, start, end, pending = []) {
  const path = '/repos/' + repo.repo + '/actions/runs';
  const seen = new Map(),
    logs = [],
    next = [];
  for (const r of await runsBetween(client, path, start, end)) seen.set(r.id, validateRun(r, repo));
  // A rerun retains the original creation time. Revisit recent updated attempts
  // and explicitly carry in-progress runs across schedule boundaries.
  const recent = await client.get(path, { per_page: 100 });
  check(Array.isArray(recent.workflow_runs));
  for (const run of recent.workflow_runs)
    if (run.run_attempt > 1 && epoch(run.updated_at) >= start && epoch(run.created_at) < end)
      seen.set(run.id, validateRun(run, repo));
  for (const n of pending)
    if (!seen.has(n)) {
      try {
        const run = validateRun(await client.get(path + '/' + n), repo);
        check(run.id === n, 'run_identity');
        seen.set(n, run);
      } catch (error) {
        if (error.status !== 404) throw error;
      }
    }
  for (const run of seen.values()) {
    const finished = run.status === 'completed';
    if (!finished) next.push(run.id);
    if (finished && run.run_attempt > 1) {
      check(run.run_attempt <= 50, 'attempt_limit');
      for (let i = 1; i < run.run_attempt; i++) {
        const prior = validateRun(await client.get(path + '/' + run.id + '/attempts/' + i), repo);
        check(prior.id === run.id && prior.run_attempt === i, 'run_identity');
        if (epoch(prior.updated_at) >= start)
          logs.push(...buildLogs(repo, prior, await runDetails(client, repo, prior)));
      }
    }
    logs.push(...buildLogs(repo, run, finished ? await runDetails(client, repo, run) : null));
    check(logs.length <= 30000, 'stream_limit');
  }
  return { logs, pending: next };
}

export const streams = { builds, work, commits, releases, deployments };
