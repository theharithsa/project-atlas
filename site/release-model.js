import { compare, day, iso, portfolioInventory, upcomingTarget } from './model.js';

export const stages = {
  development: 'Development',
  'internal-testing': 'Internal testing',
  'closed-testing': 'Closed testing',
  'open-beta': 'Open beta',
  production: 'Production',
  unknown: 'Unknown',
};
export const platforms = { android: 'Android', ios: 'iOS', web: 'Web', backend: 'Backend', other: 'Others' };
export const classes = { stable: 'Stable', prerelease: 'Pre-release' };
const publicationOrder = (a, b) => compare(b.publishedAt, a.publishedAt) || compare(b.id, a.id);
export const targetOrder = (a, b) =>
  compare(a.due || '9999', b.due || '9999') || compare(a.repo, b.repo) || compare(b.name, a.name);
const normalize = (value) => value?.toLowerCase();
export function platformHint(name) {
  const tokens = normalize(name || '').split(/[^a-z0-9]+/);
  const hits = Object.entries({
    android: ['android'],
    ios: ['ios', 'iphone'],
    web: ['web', 'website', 'frontend'],
    backend: ['backend', 'api', 'server'],
  }).filter(([, words]) => words.some((word) => tokens.includes(word)));
  return hits.length === 1 ? hits[0][0] : null;
}
// Do not collapse a suffix such as -rc.1 into a stable version.
export function version(text) {
  return (
    /^(?:(?:release|android|ios|iphone|web|backend)\s+)?v?(\d+\.\d+(?:\.\d+)*(?:-[\w.-]+)?(?:\+[\w.-]+)?)(?:\s|$)/i.exec(
      text?.trim(),
    )?.[1] || null
  );
}
export function releaseDay(timestamp) {
  return iso(Math.floor((Date.parse(timestamp) + 330 * 60000) / 86400000));
}
export function addPage(record, page) {
  if (
    !record ||
    record.nextReleasePage !== page.page ||
    record.name !== page.repo ||
    !Array.isArray(page.releases) ||
    !page.releases.every((row) => row.repo === record.name) ||
    (page.next !== null && page.next !== page.page + 1)
  )
    throw Error('Unexpected release page');
  const seen = new Set(record.releases.map((row) => row.id));
  const additions = page.releases
    .filter((row) => !seen.has(row.id))
    .map(({ notes, ...row }) => ({ ...row, page: page.page }));
  return {
    ...record,
    releases: [...record.releases, ...additions],
    nextReleasePage: page.next,
    partial: record.partial || page.partial || additions.length !== page.releases.length,
  };
}
export function inventory(data, products) {
  const records = new Map(Object.entries(data.repositories).map(([key, value]) => [normalize(key), value]));
  return portfolioInventory(products)
    .repositories.sort(compare)
    .map((repo) => {
      const source = records.get(normalize(repo));
      const boards = products.filter((p) => p.repos.some((name) => normalize(name) === normalize(repo)));
      const missing = !Array.isArray(source?.releases);
      const next = source?.nextReleasePage;
      const incomplete = missing || !!next || !!source?.partial;
      const scopeMissing = source?.milestoneCoverage !== 'complete';
      // Ignore change descriptions such as “website 1.0 · Android screenshots”.
      // A consistent platform in historical title prefixes can fill older unlabeled entries.
      const titleHint = (r) => platformHint(r.title?.split(/(?:\d+\.\d+|[·—|])/)[0]);
      const hints = new Set((source?.releases || []).map((r) => r.platform || titleHint(r)).filter(Boolean));
      const nameHint = platformHint(repo.split('/')[1]);
      const hint = nameHint || (hints.size === 1 ? [...hints][0] : null);
      const releases = (source?.releases || [])
        .filter((r) => normalize(r.repo) === normalize(repo))
        .map((r) => ({
          ...r,
          repo,
          date: releaseDay(r.publishedAt),
          platform: r.platform || nameHint || titleHint(r) || hint || 'other',
          page: r.page || 1,
        }))
        .sort(publicationOrder);
      const known = new Set(releases.map((x) => x.platform));
      const platform = hint || (known.size === 1 ? releases[0].platform : 'other');
      const milestones = [...(source?.milestones || []), ...(source?.closedMilestones || [])]
        .map((m) => ({
          ...m,
          repo,
          platform: platformHint(m.name) || platform,
          version: version(m.name),
          publications: [],
          status: m.state === 'closed' || (!m.open && m.closed > 0) ? 'completed' : 'planned',
        }))
        .sort(targetOrder);
      const previous = new Map();
      for (const r of [...releases].reverse()) {
        r.previous = previous.get(r.platform);
        previous.set(r.platform, { tagName: r.tagName, date: r.date });
        const tag = version(r.tagName);
        const matches = milestones.filter((m) =>
          r.milestone ? m.number === r.milestone : tag && tag === m.version,
        );
        if (matches.length === 1) {
          const m = matches[0];
          m.status = 'published';
          m.publications.push(r.id);
          r.target = m;
        }
        r.milestoneState = r.target
          ? 'matched'
          : matches.length
            ? 'ambiguous'
            : scopeMissing
              ? 'unavailable'
              : 'unmatched';
      }
      return { repo, boards, releases, milestones, missing, incomplete, scopeMissing, next, platform };
    });
}

export function releaseStats(rows, timeframe, asOf) {
  const releases = rows.flatMap((x) => x.releases).sort(publicationOrder);
  const selected = releases.filter((r) => r.date >= timeframe.from && r.date <= timeframe.through);
  const targets = rows
    .flatMap((x) => x.milestones)
    .filter((x) => x.version || x.status === 'published')
    .sort(targetOrder);
  const next =
    targets.find((m) => m.status === 'planned' && upcomingTarget(m, asOf)) ||
    targets.find((m) => m.status === 'planned' && !m.due);
  const closed = targets.reduce((n, m) => n + m.closed, 0);
  const total = targets.reduce((n, m) => n + m.open, closed);
  const distribution = {};
  for (const item of selected) distribution[item.platform] = (distribution[item.platform] || 0) + 1;
  return {
    latest: releases[0],
    stable: releases.find((r) => r.classification === 'stable'),
    pre: releases.find((r) => r.classification === 'prerelease'),
    days: releases.length ? day(asOf) - day(releases[0].date) : null,
    count: selected.length,
    frequency: Math.round(((selected.length * 7) / timeframe.days) * 10) / 10,
    distribution,
    next,
    completion: total ? Math.round((100 * closed) / total) : null,
    closed,
    total,
    partial: rows.some((x) => x.incomplete),
    scopePartial: rows.some((x) => x.scopeMissing),
    missing: rows.every((x) => x.missing),
  };
}

export function selectReleases(rows, q, asOf, timeframe, upcoming) {
  const validDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(day(s)) && iso(day(s)) === s;
  const from = q.get('from'),
    to = q.get('to');
  const invalid = (from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to);
  const fits = (k, v) => !q.get(k) || q.get(k) === v;
  const inRange = (date) => !invalid && (!from || date >= from) && (!to || (date && date <= to));
  const filtered = rows
    .filter((row) => fits('repo', row.repo))
    .map((row) => {
      const releases = row.releases.filter(
        (r) =>
          fits('match', r.milestoneState) &&
          fits('platform', r.platform) &&
          fits('stage', r.stage) &&
          fits('class', r.classification) &&
          inRange(r.date),
      );
      const milestones = row.milestones.filter((m) => {
        if (!fits('platform', m.platform) || !inRange(m.due)) return false;
        const kind = q.get('kind'),
          when = q.get('when');
        if (kind === 'plans' ? !!m.version : kind !== 'all' && !m.version && m.status !== 'published')
          return false;
        return when === 'upcoming'
          ? upcomingTarget(m, asOf, timeframe)
          : when === 'dated'
            ? !!m.due
            : when === 'undated'
              ? !m.due
              : true;
      });
      return { ...row, releases, milestones };
    })
    .filter(
      (x) =>
        upcoming ||
        x.releases.length ||
        x.incomplete ||
        (!q.get('match') &&
          !q.get('stage') &&
          !q.get('class') &&
          !from &&
          !to &&
          fits('platform', x.platform)),
    );
  return {
    rows: filtered,
    milestones: filtered.flatMap((x) => x.milestones).sort(targetOrder),
    releases: filtered.flatMap((x) => x.releases).sort(publicationOrder),
    invalid: !!invalid,
  };
}

export function linkedWork(boards, release, notes = '') {
  const base = 'https://github.com/' + release.repo + '/';
  const urls = new Set(
    [...notes.matchAll(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/\d+\b/g)]
      .map((m) => m[0])
      .filter((u) => u.startsWith(base)),
  );
  const found = new Map();
  for (const board of boards)
    for (const item of board.items) {
      if (normalize(item.repo) !== normalize(release.repo) || !['Issue', 'PullRequest'].includes(item.kind))
        continue;
      const isIssue = item.kind === 'Issue';
      if (item.url !== base + (isIssue ? 'issues/' : 'pull/') + item.number) continue;
      if (!urls.has(item.url) && (!release.target || item.milestone !== release.target.url)) continue;
      if (isIssue && (item.state !== 'CLOSED' || item.reason === 'NOT_PLANNED')) continue;
      found.set(item.url, {
        ...item,
        label: isIssue ? 'Completed issue' : item.state === 'MERGED' ? 'Merged PR' : 'Linked PR',
      });
    }
  for (const url of urls)
    if (!found.has(url) && url.startsWith(base + 'pull/'))
      found.set(url, { url, label: 'Linked PR', number: url.split('/').pop() });
  return [...found.values()];
}
