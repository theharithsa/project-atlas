import { isGitHubLogin } from './owner-settings.js';

export class SyncError extends Error {
  constructor(code, status = 0) {
    super(code);
    this.code = code;
    this.status = status;
  }
}
export function check(ok, code = 'github_schema') {
  if (!ok) throw new SyncError(code);
}
export const id = (value) => Number.isSafeInteger(value) && value > 0;
export const sha = (value) => (typeof value === 'string' && /^[a-f\d]{40,64}$/i.test(value || '') ? value : null);
export const date = (value) =>
  typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
export const tag = (value) => (typeof value === 'string' && /^[a-z0-9_:-]{1,48}$/i.test(value) ? value : 'unknown');
const short = (value) => (typeof value === 'string' ? value.slice(0, 160) : '');
const validRepo = (name) => typeof name === 'string' && /^[a-z0-9_.-]{1,100}$/i.test(name) && !/^\.+$/.test(name);
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function scopeFrom(env) {
  const account = (env.ATLAS_SYNC_ACCOUNT || '').toLowerCase();
  const orgs = (env.ATLAS_SYNC_ORGS || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  check(
    isGitHubLogin(account) && orgs.length <= 10 && orgs.every(isGitHubLogin) && !orgs.includes(account),
    'scope_config',
  );
  return { account, orgs: [...new Set(orgs)] };
}

async function json(response) {
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    check(size <= 8_000_000, 'github_size');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// Requests never follow redirects or provider-supplied URLs. A partial GitHub
// page must fail its stream rather than move a checkpoint past missing rows.
export function githubClient(
  token,
  { send = fetch, limit = 3200, deadline = Date.now() + 480000, sleep = wait } = {},
) {
  check(typeof token === 'string' && token.length > 0, 'github_config');
  let used = 0,
    stopped = false;
  async function get(path, params = {}) {
    check(
      /^\/(?:user|orgs|repos)(?:\/[\w.-]+)*$/.test(path) && !path.split('/').some((s) => s === '.' || s === '..'),
      'invalid_path',
    );
    const url = new URL('https://api.github.com' + path);
    url.search = new URLSearchParams(params);
    for (let retry = 0; retry < 3; retry++) {
      check(!stopped && ++used <= limit && Date.now() < deadline, 'github_budget');
      try {
        const result = await send(url.href, {
          method: 'GET',
          redirect: 'error',
          signal: AbortSignal.timeout(12000),
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: 'Bearer ' + token,
            'User-Agent': 'Project-Atlas-Delivery',
            'X-GitHub-Api-Version': '2026-03-10',
          },
        });
        const remaining = result.headers.get('x-ratelimit-remaining');
        if (
          (remaining !== null && Number(remaining) < 100) ||
          result.status === 429 ||
          (result.status === 403 && result.headers.has('retry-after'))
        )
          stopped = true;
        if (result.ok) return await json(result);
        await result.body?.cancel();
        if (stopped) throw new SyncError('github_throttled', result.status);
        if (result.status === 401) {
          stopped = true;
          throw new SyncError('github_identity', 401);
        }
        if (result.status < 500 || retry === 2) throw new SyncError('github_http', result.status);
      } catch (error) {
        if (error instanceof SyncError) throw error;
        if (retry === 2) throw new SyncError('github_transport');
      }
      await sleep(350 * 2 ** retry);
    }
  }
  async function pages(path, params = {}, field = null, cap = 20, stop = null) {
    const all = [];
    let total;
    for (let page = 1; page <= cap; page++) {
      const data = await get(path, { ...params, per_page: 100, page });
      const rows = field ? data?.[field] : data;
      check(Array.isArray(rows) && rows.length <= 100);
      if (field) {
        check(Number.isSafeInteger(data.total_count) && data.total_count >= 0);
        total ??= data.total_count;
        check(total === data.total_count, 'github_changed');
      }
      all.push(...rows);
      if (stop && rows.some(stop)) return all;
      if (field && total === all.length) return all;
      if (rows.length < 100) {
        check(!field || all.length === total, 'github_partial');
        return all;
      }
    }
    throw new SyncError('github_page_limit');
  }
  return { get, pages, used: () => used };
}

function repository(row, owner) {
  check(
    id(row?.id) &&
      typeof row.private === 'boolean' &&
      row.owner?.login?.toLowerCase() === owner &&
      validRepo(row.name) &&
      row.full_name?.toLowerCase() === owner + '/' + row.name.toLowerCase(),
  );
  return {
    id: row.id,
    repo: row.full_name,
    public: row.private === false && row.visibility === 'public',
    archived: row.archived === true,
    fork: row.fork === true,
    hasIssues: row.has_issues !== false,
    openIssues: Number.isSafeInteger(row.open_issues_count) ? row.open_issues_count : null,
    defaultBranch: short(row.default_branch),
    pushedAt: date(row.pushed_at),
    size: row.size,
  };
}
export async function inventory(client, scope) {
  const user = await client.get('/user');
  check(user.login?.toLowerCase() === scope.account, 'github_identity');
  const repos = new Map();
  const roots = [scope.account, ...scope.orgs];
  for (const owner of roots) {
    const rows =
      owner === scope.account
        ? await client.pages('/user/repos', {
            affiliation: 'owner',
            visibility: 'all',
            sort: 'full_name',
            direction: 'asc',
          })
        : await client.pages('/orgs/' + owner + '/repos', { type: 'all', sort: 'full_name', direction: 'asc' });
    check(rows.length > 0, 'inventory_empty');
    for (const row of rows) {
      const value = repository(row, owner);
      check(!repos.has(value.id), 'inventory_changed');
      repos.set(value.id, value);
    }
  }
  return [...repos.values()];
}

export function validateRun(run, repo) {
  check(
    id(run?.id) &&
      run.repository?.id === repo.id &&
      run.repository.full_name?.toLowerCase() === repo.repo.toLowerCase() &&
      id(run.run_number) &&
      id(run.workflow_id) &&
      id(run.run_attempt) &&
      date(run.created_at) &&
      date(run.updated_at),
    'run_identity',
  );
  return run;
}
export function runProjection(run) {
  return {
    id: run.id,
    number: run.run_number,
    workflowId: run.workflow_id,
    workflow: short(run.name),
    branch: short(run.head_branch),
    sha: sha(run.head_sha),
    event: tag(run.event),
    attempt: run.run_attempt,
    status: tag(run.status),
    conclusion: tag(run.conclusion),
    created: date(run.created_at),
    started: date(run.run_started_at),
    updated: date(run.updated_at),
  };
}
export async function runDetails(client, repo, run, { publicOnly = false } = {}) {
  validateRun(run, repo);
  const path = '/repos/' + repo.repo + '/actions/runs/' + run.id;
  const jobs = await client.pages(path + '/attempts/' + run.run_attempt + '/jobs', {}, 'jobs', 5);
  const timing = (x) => ({
    name: short(x.name),
    state: tag(x.conclusion || x.status),
    started: date(x.started_at),
    ended: date(x.completed_at),
  });
  const results = jobs.map((job) => {
    check(
      id(job.id) &&
        job.run_id === run.id &&
        (!job.run_attempt || job.run_attempt === run.run_attempt) &&
        Array.isArray(job.steps ?? []) &&
        (job.steps?.length || 0) <= 500,
      'job_identity',
    );
    return {
      ...timing(job),
      id: String(job.id),
      attempt: run.run_attempt,
      sha: sha(job.head_sha)?.slice(0, 12) || '',
      steps: (job.steps || []).map((step, index) => {
        const number = step.number ?? index + 1;
        check(id(number));
        return { ...timing(step), number };
      }),
    };
  });
  if (publicOnly) return { jobs: results, total: results.length };
  const artifacts = await client.pages(path + '/artifacts', {}, 'artifacts', 5);
  return {
    run: runProjection(run),
    jobs: results,
    artifacts: artifacts.map((a) => {
      check(
        id(a.id) &&
          (!a.workflow_run || a.workflow_run.id === run.id) &&
          Number.isSafeInteger(a.size_in_bytes) &&
          a.size_in_bytes >= 0,
      );
      return {
        id: a.id,
        bytes: a.size_in_bytes,
        expired: a.expired === true,
        created: date(a.created_at),
        expires: date(a.expires_at),
      };
    }),
  };
}

export function detailRoute(path, scope) {
  const match = /^\/v1\/(public|repos)\/([^/]+)\/([\w.-]+)\/(jobs|runs)\/([1-9]\d{0,14})$/.exec(path);
  if (!match) return null;
  const [, mode, org, name, resource, number] = match,
    owner = org.toLowerCase();
  if (
    !validRepo(name) ||
    ![scope.account, ...scope.orgs].includes(owner) ||
    (mode === 'public') !== (resource === 'jobs')
  )
    return null;
  return { owner, repo: org + '/' + name, runId: +number, publicOnly: mode === 'public' };
}
export async function inspectRun(client, route) {
  const path = '/repos/' + route.repo;
  async function confirmed() {
    const repo = repository(await client.get(path), route.owner);
    if (repo.repo.toLowerCase() !== route.repo.toLowerCase() || (route.publicOnly && !repo.public))
      throw new SyncError('missing', 404);
    return repo;
  }
  const repo = await confirmed();
  const run = await client.get(path + '/actions/runs/' + route.runId);
  check(run.id === route.runId, 'run_identity');
  const details = await runDetails(client, repo, run, route);
  if (route.publicOnly) {
    const again = await confirmed();
    check(again.id === repo.id && again.public, 'visibility_changed');
  }
  check(Buffer.byteLength(JSON.stringify(details)) <= 3_000_000, 'response_limit');
  return details;
}
