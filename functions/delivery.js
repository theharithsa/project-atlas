import { publicReleasePage } from './releases.js';
import { isGitHubLogin } from './owner-settings.js';
import { publicOwnerFeed } from './owner-feed.js';

const html = 'https://github.com/';
const api = 'https://api.github.com/repos/';
const day = 86400000;
const ist = 19800000;
const iso = (ms) => new Date(ms).toISOString();
const stamp = (d) => Date.parse(d + 'T00:00:00+05:30');
const date = (d) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  d >= '0001-01-01' &&
  Number.isFinite(stamp(d)) &&
  iso(stamp(d) + ist).slice(0, 10) === d;
const positive = (s) => /^[1-9]\d{0,14}$/.test(s);
const text = (s) => (typeof s === 'string' ? s.slice(0, 200) : '');
const instant = (s) => (typeof s === 'string' && Number.isFinite(Date.parse(s)) ? iso(Date.parse(s)) : null);
function ensure(ok) {
  if (!ok) throw new Error('Delivery source unavailable');
}

export function deliveryRoute(path, now = Date.now()) {
  const match = /^\/api\/v1\/owners\/(users|orgs)\/([^/]+)\/delivery\/([^/]+)\/([\w.-]{1,100})\/([^?#]+)$/.exec(
    path,
  );
  if (!match) return null;
  const [, kind, login, org, name, resource] = match;
  if (!isGitHubLogin(login) || !isGitHubLogin(org) || /^\.+$/.test(name)) return null;
  const base = { owner: { kind, account: login.toLowerCase() }, repo: org + '/' + name };
  const [type, a, b, c] = resource.split('/');
  if (type === 'releases' && positive(a) && +a <= 100 && resource === 'releases/' + a)
    return { ...base, type, page: +a };
  if (resource === 'flow') return { ...base, type };
  if (type === 'jobs' && positive(a) && resource === 'jobs/' + a) return { ...base, type, id: a };
  if (
    type !== 'runs' ||
    resource !== ['runs', a, b, c].join('/') ||
    !positive(c) ||
    +c > 100 ||
    !date(b) ||
    stamp(b) > now ||
    (a !== 'all' && (!date(a) || a > b))
  )
    return null;
  return { ...base, type, from: a, through: b, page: +c };
}

export function duration(timing) {
  if (timing?.kind !== 'WORKFLOW_RUN_TIMING_KIND_DURATION') return null;
  const match = /^(?:(\d+)d\s*)?(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?$/.exec(text(timing.text).trim());
  if (!match?.[0]) return null;
  const n = match.slice(1).reduce((n, v, i) => n + Number(v || 0) * [86400, 3600, 60, 1][i], 0);
  return Number.isSafeInteger(n) ? n : null;
}

function embedded(source) {
  const script = source.match(/<script\b[^>]*data-target="react-app.embeddedData"[^>]*>([\s\S]*?)<\/script>/);
  ensure(script);
  return JSON.parse(script[1]).payload;
}

export function actionsPage(source, repo) {
  const { allWorkflowRunsRoute: list, workflowsLayoutRoute: workflows } = embedded(source);
  // Signed-out searches omit both keys on the explicit zero-results page.
  if (
    list &&
    list.workflowRuns === undefined &&
    list.totalCount === undefined &&
    list.totalPages === 1 &&
    />0 workflow run results<\/h2>/i.test(source)
  ) {
    list.workflowRuns = [];
    list.totalCount = 0;
  }
  ensure(
    Array.isArray(list?.workflowRuns) &&
      list.workflowRuns.length <= 100 &&
      Number.isSafeInteger(list.totalCount) &&
      list.totalCount >= 0 &&
      Number.isSafeInteger(list.totalPages),
  );
  const rows = [];
  for (const r of list.workflowRuns) {
    const id = String(r?.id),
      created = instant(r?.createdAt?.timestamp);
    const status = text(r?.state?.status)
      .replace(/^WORKFLOW_RUN_STATUS_/, '')
      .toLowerCase();
    if (
      !positive(id) ||
      !created ||
      !status ||
      text(r.runUrl).toLowerCase() !== (html + repo + '/actions/runs/' + id).toLowerCase()
    )
      continue;
    const conclusion = text(r.state.conclusion)
      .replace(/^WORKFLOW_RUN_CONCLUSION_/, '')
      .toLowerCase();
    rows.push({
      id,
      created,
      number: Number.isSafeInteger(r.runNumber) ? r.runNumber : null,
      name: text(r.workflowName || r.name),
      file: text(r.workflowFilePath),
      title: text(r.title),
      branch: text(r.branch?.title || r.branch?.name),
      event: text(r.description?.primaryText),
      status,
      result: status === 'completed' ? conclusion || 'unknown' : status,
      seconds: status === 'completed' ? duration(r.timing) : null,
    });
  }
  return {
    rows,
    pages: list.totalPages,
    total: list.totalCount,
    partial: rows.length !== list.workflowRuns.length,
    workflows:
      workflows?.workflows
        ?.slice(0, 100)
        .map((w) => ({ name: text(w.name), file: text(w.path), state: text(w.state) })) || [],
  };
}

let restReset = 0;
function cooldown() {
  if (Date.now() < restReset)
    throw Object.assign(new Error('Delivery REST capacity unavailable'), {
      retryAfter: Math.ceil((restReset - Date.now()) / 1000),
    });
}
async function read(url) {
  const rest = url.startsWith(api);
  if (rest) cooldown();
  const response = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
    headers: {
      'User-Agent': 'Project-Atlas-Public-Dashboard',
      'Accept-Language': 'en-US',
      Accept: rest ? 'application/vnd.github+json' : 'text/html',
    },
  });
  if (rest) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    // Leave capacity for the shared collector. Never retry during GitHub's pause.
    if ((remaining !== null && Number(remaining) <= 8) || response.status === 429) {
      const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
      const retry = Number(response.headers.get('retry-after')) * 1000;
      restReset = Math.max(restReset, Date.now() + 60000, reset || 0, Date.now() + (retry || 0));
      if (!response.ok) cooldown();
    }
  }
  if (rest && response.status === 403)
    throw Object.assign(new Error('GitHub access unavailable'), { status: 403 });
  ensure(response.ok && response.body);
  let length = 0,
    body = '';
  const decoder = new TextDecoder();
  for await (const chunk of response.body) {
    length += chunk.length;
    ensure(length <= 4_000_000);
    body += decoder.decode(chunk, { stream: true });
  }
  body += decoder.decode();
  return rest ? JSON.parse(body) : body;
}

async function runs({ repo, from, through, page }, load) {
  const start = from === 'all' ? null : stamp(from),
    end = stamp(through) + day;
  const query =
    'created:' + (start === null ? '<=' : iso(start).slice(0, 19) + 'Z..') + iso(end - 1000).slice(0, 19) + 'Z';
  const get = async (n) =>
    actionsPage(await load(html + repo + '/actions?query=' + encodeURIComponent(query) + '&page=' + n), repo);
  const first = await get(page);
  const last = Math.min(page + 3, first.pages, 100);
  const seen = new Map();
  let partial = first.pages > 100 || first.total >= 2500,
    next = null;
  for (let i = page; i <= Math.max(page, last); i++) {
    let list;
    try {
      list = i === page ? first : await get(i);
    } catch {
      next = i;
      break;
    }
    if (list.partial || list.total !== first.total || (!list.rows.length && first.total)) partial = true;
    for (const row of list.rows) {
      const ms = Date.parse(row.created);
      if ((start !== null && ms < start) || ms >= end || seen.has(row.id)) {
        partial = true;
        continue;
      }
      seen.set(row.id, row);
    }
    next = i < Math.min(first.pages, 100) ? i + 1 : null;
  }
  return {
    runs: [...seen.values()],
    total: first.total,
    next,
    partial: partial || (next !== null && next <= last),
  };
}

async function jobs({ repo, id }, load) {
  const data = await load(api + repo + '/actions/runs/' + id + '/jobs?per_page=100');
  ensure(Array.isArray(data.jobs) && data.jobs.length <= 100 && Number.isSafeInteger(data.total_count));
  const timing = (item) => ({
    name: text(item.name),
    state: text(item.conclusion || item.status),
    started: instant(item.started_at),
    ended: instant(item.completed_at),
  });
  return {
    total: data.total_count,
    jobs: data.jobs.map((job) => {
      ensure(String(job.run_id) === id && positive(job.id));
      return {
        ...timing(job),
        id: String(job.id),
        attempt: job.run_attempt,
        sha: text(job.head_sha).slice(0, 12),
        steps: (job.steps || []).slice(0, 100).map(timing),
      };
    }),
  };
}

async function deployments(repo, load) {
  const base = api + repo + '/deployments';
  const data = await load(base + '?per_page=50');
  ensure(Array.isArray(data));
  const latest = new Map();
  for (const d of data) {
    if (!positive(d.id) || !text(d.environment) || d.transient_environment) continue;
    if (!latest.has(d.environment)) latest.set(d.environment, d);
  }
  return Promise.all(
    [...latest.values()]
      .sort((a, b) => Number(b.production_environment) - Number(a.production_environment))
      .slice(0, 4)
      .map(async (d) => {
        const status = await load(base + '/' + d.id + '/statuses?per_page=1').catch(() => null);
        return {
          name: text(d.environment),
          production: d.production_environment === true,
          ref: text(d.ref),
          sha: text(d.sha).slice(0, 12),
          state: text(status?.[0]?.state),
          at: instant(status?.[0]?.created_at),
        };
      }),
  );
}

// Optional, repository-owned ordering and short explanations only. Remote
// files cannot add executable content, outbound URLs or production evidence.
export function parseProfile(source) {
  ensure(source.length <= 8192);
  const data = JSON.parse(source);
  const keys = ['ideas', 'plan', 'code', 'review', 'ci', 'merge', 'release', 'prod'];
  ensure(data.version === 1 && Array.isArray(data.stages) && data.stages.length <= 14);
  const order = data.stages.map((s) => s.key);
  ensure(order[0] === 'ideas' && new Set(order).size === order.length && keys.every((k) => order.includes(k)));
  return data.stages.map((s) => {
    ensure([...keys, 'pre', 'store', 'approve', 'deploy', 'monitor', 'rollback'].includes(s.key));
    ensure(typeof s.guide === 'string' && s.guide.trim() && s.guide.length <= 200);
    return { key: s.key, guide: s.guide };
  });
}

async function flow(repo, load) {
  const [actions, branches, environments, profile] = await Promise.all([
    load(html + repo + '/actions')
      .then((s) => actionsPage(s, repo))
      .catch(() => null),
    load(html + repo + '/branches')
      .then((s) => embedded(s).branches)
      .catch(() => null),
    deployments(repo, load).catch(() => null),
    load('https://raw.githubusercontent.com/' + repo + '/HEAD/.github/atlas-sdlc.json')
      .then(parseProfile)
      .catch(() => null),
  ]);
  ensure(actions || branches?.default || environments);
  return {
    profile,
    workflows: actions?.workflows ?? null,
    recent: actions?.rows ?? null,
    environments,
    branch: text(branches?.default?.name),
    protected: branches?.default?.protectedByBranchProtections === true,
    active: branches?.active?.slice(0, 20).map((b) => text(b.name)) ?? null,
  };
}

// Recheck board membership even on a cache hit. Coalesce duplicate requests across
// selected boards, retaining only the small public projection of a provider response.
export function createDelivery(ownerFeed = publicOwnerFeed, load = read, clock = Date.now, recoverJobs = null, releasePage = publicReleasePage) {
  const cache = new Map(),
    pending = new Map();
  return async (route) => {
    const snapshot = await ownerFeed(route.owner);
    const repo = snapshot.projects
      .filter((p) => p.public && p.owner.toLowerCase() === route.owner.account)
      .flatMap((p) => p.repos)
      .find((name) => name.toLowerCase() === route.repo.toLowerCase());
    if (!repo) throw Object.assign(new Error('Repository unavailable'), { status: 404 });
    if (route.type === 'releases') return releasePage(repo, route.page);
    const key = [repo, route.type, route.from, route.through, route.page, route.id].join('|');
    const hit = cache.get(key);
    if (hit?.expires > clock()) return hit.value;
    if (pending.has(key)) return pending.get(key);
    ensure(pending.size < 6);
    const task = (async () => {
      let data;
      if (route.type === 'jobs') {
        try {
          data = await jobs({ ...route, repo }, load);
        } catch (error) {
          if (!recoverJobs || !(error.retryAfter || error.status === 403)) throw error;
          try {
            data = await recoverJobs(repo, route.id);
          } catch {
            throw error;
          }
        }
      } else data = route.type === 'flow' ? await flow(repo, load) : await runs({ ...route, repo }, load);
      const value = { repo, checkedAt: iso(clock()), ...data };
      cache.delete(key);
      if (cache.size >= 120) cache.delete(cache.keys().next().value);
      cache.set(key, { value, expires: clock() + (route.type === 'flow' ? 180000 : 60000) });
      return value;
    })().finally(() => pending.delete(key));
    pending.set(key, task);
    return task;
  };
}
export function deliveryMembership(portfolio, fallback = publicOwnerFeed) {
  return (owner) => {
    const fresh = portfolio.peek();
    const prefix = 'https://github.com/' + owner.kind + '/' + owner.account + '/projects/';
    const projects = fresh?.projects.filter(
      (p) => p.public && p.owner.toLowerCase() === owner.account && p.url.toLowerCase().startsWith(prefix),
    );
    return projects?.length ? { projects } : fallback(owner);
  };
}
