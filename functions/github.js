import {catalogPage} from './catalog-client.js';
import {publicReleasePage} from './releases.js';
import {repositoryActivity} from './activity.js';
import { createProjectDirectory, directoryRefreshSeconds, publicIndexCandidates } from './discovery.js';
import { publishedOwnerSettings, settingsRefreshSeconds } from './owner-settings.js';

const SITE = 'https://github.com';
const TIMEZONE = 'Asia/Kolkata';
const headers = {
  'User-Agent':
    'Project-Atlas-Public-Dashboard (the-harithsa-notes-pipeline.web.app)',
};
const hidden = new Set([401, 403, 404, 410, 451]);
const removedBoard = new Set([401, 404, 410, 451]);
class SourceError extends Error {
  constructor(code) {
    super('GitHub source unavailable');
    this.status = code;
  }
}
let personalRestPauseUntil = 0;
let restReset = 0;
async function readGitHub(url, accept = 'text/html', method = 'GET', deadline) {
  const rest = accept === 'application/vnd.github+json';
  if (rest && Date.now() < restReset) throw new SourceError(429);
  if (deadline && rest && Date.now() < personalRestPauseUntil)
    throw new SourceError(429);
  const response = await fetch(url, {
    headers: {
      ...headers,
      Accept: accept,
      ...(accept === 'application/vnd.github+json' ? {'X-GitHub-Api-Version': '2026-03-10'} : {}),
    },
    method,
    redirect: 'manual',
    signal: deadline ? AbortSignal.any([deadline, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
  });
  if (rest) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
    if (remaining === '0' || response.status === 429 || response.headers.has('retry-after')) {
      const retry = response.headers.get('retry-after');
      const until = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
      restReset = Math.max(restReset, reset || 0, until || 0, Date.now() + 60000);
      if (!response.ok) throw new SourceError(429);
    }
    if (remaining !== null && Number(remaining) <= 10 && Number.isFinite(reset))
      personalRestPauseUntil = Math.max(personalRestPauseUntil, Math.min(reset, Date.now() + 3_600_000));
  }
  if (method === 'HEAD' && response.status >= 300 && response.status < 400)
    return response;
  if (rest && response.status === 409 && new URL(url).pathname.endsWith('/commits')) return response;
  if (!response.ok) throw new SourceError(response.status);
  return response;
}
export async function readPublicUser(login) {
  const response = await readGitHub('https://api.github.com/users/' + login, 'application/vnd.github+json', 'GET', AbortSignal.timeout(5000));
  return response.json();
}
function embedded(html, id) {
  // Read only named, public application/json script elements from the signed-out board page.
  const match = new RegExp(
    '<script\\b(?=[^>]*\\bid="' +
      id +
      '")(?=[^>]*\\btype="application/json")[^>]*>([\\s\\S]*?)</script>',
    'i',
  ).exec(html);
  if (!match) throw new Error('GitHub project format changed');
  return JSON.parse(match[1]);
}
function isoDay(start, days) {
  return new Date(Date.parse(start + 'T00:00:00Z') + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
function readFields(columns) {
  const byName = new Map(columns.map((c) => [c.name.toLowerCase(), c]));
  const sprint =
    byName.get('sprint') ||
    byName.get('iteration') ||
    columns.find((c) => c.settings?.configuration?.iterations);
  const config = sprint?.settings?.configuration;
  const periods = new Map();
  for (const s of [
    ...(config?.completedIterations || []),
    ...(config?.iterations || []),
  ]) {
    if (!s.id || !s.title || !Number.isInteger(s.duration) || s.duration <= 0)
      throw new Error('Invalid iteration');
    periods.set(s.id, {
      id: s.id,
      name: s.title,
      start: s.startDate,
      end: isoDay(s.startDate, s.duration - 1),
    });
  }
  return { byName, sprint, periods };
}
function repositorySlug(slug) {
  return typeof slug === 'string' &&
    /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[a-z\d._-]{1,100}$/i.test(slug);
}
function itemIdentity(row) {
  if (
    !['Issue', 'PullRequest'].includes(row.contentType) ||
    row.isArchived ||
    row.archivedAt
  )
    return null;
  const values = new Map(
    (row.memexProjectColumnValues || []).map((c) => [
      c.memexProjectColumnId,
      c.value,
    ]),
  );
  const repo = values.get('Repository');
  if (repo?.isPublic !== true || !repositorySlug(repo.nameWithOwner))
    return null;
  const slug = repo.nameWithOwner;
  const title = values.get('Title');
  if (
    typeof title?.title?.raw !== 'string' || !title.title.raw ||
    !Number.isSafeInteger(title.number) ||
    title.number < 1
  )
    return null;
  const url =
    SITE +
    '/' +
    slug +
    '/' +
    (row.contentType === 'Issue' ? 'issues' : 'pull') +
    '/' +
    title.number;
  if (row.content?.url !== url) return null;
  return {values, slug, title, url};
}
// Project row createdAt/updatedAt describe membership, not GitHub item events.
function itemInstant(...values) {
  for (const value of values) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) continue;
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return null;
}

function mapItem(row, {values, slug, title, url}, permitted, fields) {
  const option = (name) => {
    const col = fields.byName.get(name);
    const id = values.get(col?.id)?.id;
    return col?.settings?.options?.find((o) => o.id === id)?.name ?? null;
  };
  const milestone = values.get('Milestone');
  const hasMilestone =
    milestone?.repoNameWithOwner === slug &&
    Number.isSafeInteger(milestone.number);
  const parent = values.get('Parent issue');
  const parentRepo = parent && parent.owner + '/' + parent.repository;
  const sprintId = values.get(fields.sprint?.id)?.id;
  const state = String(title.state || row.state).toUpperCase();
  const finished = state === 'CLOSED' || (row.contentType === 'PullRequest' && state === 'MERGED');
  return {
    kind: row.contentType,
    title: title.title.raw,
    number: title.number,
    url,
    repo: slug,
    state,
    createdAt: itemInstant(row.issueCreatedAt, values.get('Created')?.value),
    closedAt: finished ? itemInstant(row.issueClosedAt, values.get('Closed')?.value) : null,
    reason: title.stateReason?.toUpperCase() || null,
    status: option('status'),
    priority: option('priority'),
    size: option('size'),
    sprint: fields.periods.has(sprintId) ? sprintId : null,
    milestone: hasMilestone
      ? SITE + '/' + slug + '/milestone/' + milestone.number
      : null,
    milestoneTitle: hasMilestone ? milestone.title : null,
    milestoneState: hasMilestone ? milestone.state?.toUpperCase() : null,
    rollup:
      (values.get('Sub-issues progress')?.total || 0) > 0 ||
      values.get('Type')?.name === 'Epic',
    parent:
      permitted.has(parentRepo) && Number.isSafeInteger(parent.number) && parent.number > 0
        ? parentRepo + '#' + parent.number
        : null,
    archived: false,
  };
}
export function boardContents(rows, fields) {
  const verified = [];
  const repos = new Set();
  for (const row of rows) {
    const item = itemIdentity(row);
    if (!item) continue;
    repos.add(item.slug);
    verified.push([row, item]);
  }
  return {
    repos: [...repos].sort(),
    items: verified.map(([row, item]) => mapItem(row, item, repos, fields)),
  };
}
export async function publicPages(fetchPage) {
  const rows = [],
    ids = new Set(),
    cursors = new Set();
  let cursor = null;
  for (let page = 0; page < 100; page++) {
    const batch = await fetchPage(cursor);
    if (
      !Array.isArray(batch.nodes) ||
      typeof batch.pageInfo?.hasNextPage !== 'boolean'
    )
      throw new Error('Incomplete page');
    for (const row of batch.nodes) {
      if (!row.id || ids.has(row.id))
        throw new Error('Board changed during pagination');
      ids.add(row.id);
      rows.push(row);
    }
    if (!batch.pageInfo.hasNextPage) {
      if (
        batch.totalCount?.isApproximate !== false ||
        batch.totalCount.value !== rows.length
      )
        throw new Error('Incomplete board');
      return rows;
    }
    cursor = batch.pageInfo.endCursor;
    if (!cursor || cursors.has(cursor)) throw new Error('Incomplete cursor');
    cursors.add(cursor);
  }
  throw new Error('Board exceeds page limit');
}
export function flatBoardPage(path, cursor) {
  const endpoint = new URL(path, SITE);
  // GitHub’s table view can collapse children even when no filter is set.
  // Request the same flat presentation a signed-out visitor can select.
  endpoint.searchParams.set('layout', 'table');
  endpoint.searchParams.set('hierarchy', 'false');
  if (cursor) endpoint.searchParams.set('after', cursor);
  return endpoint;
}
async function publicHealth(html, id, read) {
  try {
    const path = embedded(html, 'memex-status-update-api-data').url;
    if (path !== '/memexes/' + id + '/statuses') return null;
    const { statuses } = await (
      await read(SITE + path, 'application/json')
    ).json();
    const latest = statuses
      .filter((s) => s.userHidden === false)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    return latest
      ? {
          status: latest.statusValue?.status?.name ?? null,
          updatedAt: latest.updatedAt,
        }
      : null;
  } catch {
    // Health updates are optional on a board and can be absent on the public view.
    return null;
  }
}
async function collectBoard(board, read) {
  const html = await (await read(board.url + '?filterQuery=')).text();
  const meta = embedded(html, 'memex-data');
  if (
    meta.public !== true ||
    meta.closedAt ||
    meta.number !== board.number ||
    embedded(html, 'memex-owner').login !== board.account
  )
    throw new SourceError(404);
  const fields = readFields(embedded(html, 'memex-columns-data'));
  const path = embedded(html, 'memex-paginated-items-get-api-data').url;
  if (
    !Number.isSafeInteger(meta.id) ||
    path !== '/memexes/' + meta.id + '/paginated_items'
  )
    throw new Error('Unknown board feed');
  const [rows, statusUpdate] = await Promise.all([
    publicPages(async (cursor) =>
      (await read(flatBoardPage(path, cursor), 'application/json')).json(),
    ),
    publicHealth(html, meta.id, read),
  ]);
  return {
    key: board.account.toLowerCase() + '-' + board.number,
    name: meta.title,
    owner: board.account,
    url: board.url,
    public: true,
    updatedAt: meta.updatedAt,
    statusUpdate,
    sprintField: fields.sprint?.name ?? null,
    sprints: [...fields.periods.values()].sort((a, b) =>
      a.start.localeCompare(b.start),
    ),
    ...boardContents(rows, fields),
  };
}
async function milestonesFromApi(slug, read, state) {
  const list = [];
  for (let page = 1; page <= 100; page++) {
    const res = await catalogPage({repo:slug,kind:'milestones',page,state}) ?? await read(
      'https://api.github.com/repos/' +
        slug +
        '/milestones?state=' + state + '&per_page=100&page=' +
        page,
      'application/vnd.github+json',
    );
    const ms = await res.json();
    if (!Array.isArray(ms)) throw new Error('Invalid milestone page');
    for (const m of ms) {
      if (m.state !== state || !Number.isSafeInteger(m.number) || m.html_url !== SITE + '/' + slug + '/milestone/' + m.number ||
          !Number.isInteger(m.open_issues) || !Number.isInteger(m.closed_issues)) throw new Error('Invalid milestone');
      list.push({
        state,
        closedAt: itemInstant(m.closed_at),
        name: m.title,
        number: m.number,
        url: m.html_url,
        due: m.due_on?.slice(0, 10) || null,
        open: m.open_issues,
        closed: m.closed_issues,
      });
    }
    if (!res.headers.get('link')?.includes('rel="next"')) return list;
  }
  throw new Error('Too many milestone pages');
}
export async function milestones(slug, read, state = 'open') {
  try {
    const data = await (
      await read(
        SITE + '/' + slug + '/milestones?state=' + state,
        'application/json',
      )
    ).json();
    const repository = data?.payload?.milestonesRoute?.data?.repository;
    if (!repository || repository.nameWithOwner !== slug)
      throw new Error('Invalid milestone response');
    const { edges, totalCount } = repository.milestones;
    if (edges.length !== totalCount)
      throw new Error('Milestones require additional pages');
    return edges.map(({ node: m }) => {
      const number = Number(m.url.split('/').pop());
      if (
        m.state !== state.toUpperCase() ||
        !Number.isSafeInteger(number) ||
        m.url !== SITE + '/' + slug + '/milestone/' + number ||
        !Number.isInteger(m.openIssueCount) ||
        !Number.isInteger(m.closedIssueCount)
      )
        throw new Error('Invalid milestone');
      return {
        state,
        closedAt: itemInstant(m.closedAt),
        name: m.title,
        number,
        url: m.url,
        due: m.dueOn?.slice(0, 10) || null,
        open: m.openIssueCount,
        closed: m.closedIssueCount,
      };
    });
  } catch (error) {
    if (hidden.has(error.status)) throw error;
    return milestonesFromApi(slug, read, state);
  }
}
const REPO_TTL = 3 * 60_000;
async function collectRepo(slug, repoCache, read) {
  const cached = repoCache.get(slug);
  if (cached && Date.now() - Date.parse(cached.capturedAt) < REPO_TTL)
    return cached;
  // Keep notes out of board refreshes. A failed source cannot erase the other two.
  const [open, closed, page] = await Promise.allSettled([
    milestones(slug, read),
    milestones(slug, read, 'closed'),
    publicReleasePage(slug),
  ]);
  if ([open, closed, page].every(result => result.status === 'rejected')) throw new Error('Repository unavailable');
  const releases = page.value?.releases.map(({notes, ...summary}) => summary) ?? null;
  const value = {
    name: slug,
    url: SITE + '/' + slug,
    milestones: open.value || [],
    closedMilestones: closed.value || [],
    milestoneCoverage: open.value && closed.value ? 'complete' : 'partial',
    releases,
    nextReleasePage: page.value?.next ?? null,
    published: releases?.find(row => row.classification === 'stable') || null,
    latestPreRelease: releases?.find(row => row.classification === 'prerelease') || null,
    capturedAt: new Date().toISOString(),
  };
  if (releases && value.milestoneCoverage === 'complete') repoCache.set(slug, value);
  else repoCache.delete(slug);
  return value;
}
async function boundedResults(values, load) {
  const results = [];
  const queue = values.entries();
  async function worker() {
    for (const [i, value] of queue) {
      try {
        results[i] = {status: 'fulfilled', value: await load(value)};
      } catch (reason) {
        results[i] = {status: 'rejected', reason};
      }
    }
  }
  await Promise.all(Array.from({length: Math.min(4, values.length)}, worker));
  return results;
}
function collectorState() {
  return {discover: createProjectDirectory(), repoCache: new Map()};
}
const sharedState = collectorState();

export async function collectPortfolio(loadSettings = publishedOwnerSettings, state = sharedState, read = readGitHub) {
  const {discover, repoCache} = state;
  const {owners, stale} = await loadSettings();
  const directories = await boundedResults(owners, owner =>
    discover(owner, url => read(url, 'application/vnd.github+json')));
  const unavailable = [], boards = [], projects = [];
  if (stale) unavailable.push({owner: 'Portfolio settings', reason: 'Using the last verified owner list'});
  for (const [i, result] of directories.entries()) {
    if (result.status === 'fulfilled') boards.push(...result.value);
    else {
      const limited = result.reason?.status === 429;
      let candidates = limited ? discover.recent?.(owners[i]) : null;
      if (limited && !candidates?.length && state === sharedState) {
        const found = await publicIndexCandidates(owners[i],read).catch(() => []);
        if (found.length) candidates = found;
      }
      if (candidates) boards.push(...candidates);
      unavailable.push({
        owner: owners[i].account,
        reason: candidates ? 'Directory rate limited. Public board coverage may be incomplete' : 'Public project directory unavailable',
      });
    }
  }
  if (!boards.length && directories.length && directories.every((r) => r.status === 'rejected'))
    throw directories.length === 1 ? directories[0].reason : new Error('Public project directories temporarily unavailable');
  const boardsFound = await boundedResults(boards, board => collectBoard(board, read));
  for (const [i, result] of boardsFound.entries()) {
    if (result.status === 'fulfilled') projects.push(result.value);
    else if (!removedBoard.has(result.reason?.status))
      unavailable.push({
        owner: boards[i].account + ' · project ' + boards[i].number,
        reason: 'Public board unavailable',
      });
  }
  if (
    !projects.length &&
    boardsFound.some((r) => r.status === 'rejected' && !removedBoard.has(r.reason?.status))
  )
    throw new Error('Public boards temporarily unavailable');
  const names = [...new Set(projects.flatMap((p) => p.repos))];
  const fetched = await boundedResults(names, slug => collectRepo(slug, repoCache, read));
  const repositories = {};
  for (const [i, result] of fetched.entries()) {
    const name = names[i];
    if (result.status === 'fulfilled') repositories[name] = result.value;
    else {
      repoCache.delete(name);
      unavailable.push({
        owner: name,
        reason: 'Repository release and milestone information unavailable',
      });
    }
  }
  // Complete the board and release reads before spending the optional activity budget.
  const activityDeadline = AbortSignal.timeout(8_000);
  const readActivity = (url, accept, method, signal) => {
    activityDeadline.throwIfAborted();
    return read(url, accept, method, AbortSignal.any([signal, activityDeadline]));
  };
  await boundedResults(Object.keys(repositories), async slug => {
    const activity = await repositoryActivity('repository', slug, readActivity);
    repositories[slug] = {...repositories[slug], activity};
  });
  const active = new Set(names);
  for (const slug of repoCache.keys()) if (!active.has(slug)) repoCache.delete(slug);
  const now = new Date();
  return {
    schemaVersion: 1,
    capturedAt: now.toISOString(),
    timezone: TIMEZONE,
    asOf: new Intl.DateTimeFormat('en-CA', {
      timeZone: TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now),
    owner: owners[0]?.account || null,
    directoryOwners: owners.map((o) => o.account),
    sourceSettings: {
      users: owners.filter(o => o.kind === 'users').map(o => o.account),
      organizations: owners.filter(o => o.kind === 'orgs').map(o => o.account),
      refreshSeconds: settingsRefreshSeconds,
    },
    projects,
    repositories,
    unavailable,
    directoryRefreshSeconds,
    boardRefreshSeconds: 60,
    repositoryRefreshSeconds: 180,
  };
}

export function createPersonalCollector(owner) {
  const state = collectorState();
  const settings = async () => ({owners: [owner], stale: false});
  return async () => {
    // The public owner route has its own work budget and never consumes the shared cache.
    const deadline = AbortSignal.timeout(45_000);
    let remaining = 160;
    const read = (url, accept, method, activitySignal) => {
      deadline.throwIfAborted();
      if (activitySignal && remaining <= 0) throw new Error('Owner activity budget used');
      if (--remaining < 0) throw new Error('Owner exceeds the refresh budget');
      return readGitHub(url, accept, method, activitySignal ? AbortSignal.any([deadline, activitySignal]) : deadline);
    };
    const data = await collectPortfolio(settings, state, read);
    if (deadline.aborted || remaining < 0)
      data.unavailable.push({owner:owner.account, reason:'Owner refresh limit reached. Some boards or releases may be missing'});
    const {sourceSettings, ...snapshot} = data;
    return snapshot;
  };
}
