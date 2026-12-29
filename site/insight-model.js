import {compare, day, iso, portfolioInventory, recentlyClosed} from './model.js';

export function workCounts(items) {
  const issues = items.filter(item => item.kind === 'Issue');
  const pulls = items.filter(item => item.kind === 'PullRequest');
  return {issues:issues.length, pulls:pulls.length, total:items.length};
}

// Board membership is many-to-many. Within a repository, GitHub assigns
// the same number to an item on every board, regardless of owner casing.
export function repositoryRows(products, scope) {
  const rows = new Map(portfolioInventory(products).repositories.map(repo =>
    [repo.toLowerCase(), {repo, unique:new Map()}]));
  for (const board of products) {
    for (const item of board.items) {
      if (item.archived || !['Issue','PullRequest'].includes(item.kind)) continue;
      const row = rows.get(item.repo.toLowerCase());
      if (!row) continue;
      const key = item.kind + item.number;
      const prior = row.unique.get(key);
      if (!prior || (item.closedAt || '') > (prior.closedAt || '')) row.unique.set(key, item);
    }
  }
  return [...rows.values()].map(({repo,unique}) => {
    const items = [...unique.values()];
    let shown = items;
    if (scope === 'open') shown = items.filter(i => i.state === 'OPEN');
    if (scope === 'closed') shown = items.filter(i =>
      i.kind === 'Issue' ? i.state === 'CLOSED' : i.state === 'MERGED');
    return {repo, items, ...workCounts(shown)};
  }).sort((a,b) => b.total - a.total || compare(a.repo,b.repo));
}

export function outcomes(items, kind) {
  const counts = new Map(kind === 'Issue'
    ? [['OPEN',0],['CLOSED',0]]
    : [['OPEN',0],['MERGED',0],['CLOSED',0]]);
  for (const item of items) {
    if (item.kind !== kind) continue;
    const state = counts.has(item.state) ? item.state : 'OTHER';
    counts.set(state, (counts.get(state) || 0) + 1);
  }
  return [...counts].map(([state,count]) => ({
    state, count, key:kind + '-' + state,
    label:state === 'CLOSED' && kind === 'PullRequest' ? 'Closed unmerged'
      : {OPEN:'Open',CLOSED:'Closed',MERGED:'Merged',OTHER:'Other'}[state],
  }));
}

export function closureSeries(items, timeframe) {
  const rows = items.filter(i => i.kind === 'Issue' && i.state === 'CLOSED').map(i => ({i}));
  const dated = recentlyClosed(rows, timeframe.through, timeframe.days);
  const missing = rows.filter(({i}) => !Number.isFinite(Date.parse(i.closedAt))).length;
  const step = Math.ceil(timeframe.days / 10);
  const start = day(timeframe.from);
  const bins = [];
  for (let index = 0; index < timeframe.days; index += step) {
    bins.push({from:iso(start + index), through:iso(start + Math.min(index + step, timeframe.days) - 1), count:0});
  }
  const midnight = Date.parse(timeframe.from + 'T00:00:00+05:30');
  for (const {i} of dated) {
    const offset = Math.floor((Date.parse(i.closedAt) - midnight) / 86400000);
    bins[Math.floor(offset / step)].count++;
  }
  return {bins, missing, total:dated.length, step};
}
