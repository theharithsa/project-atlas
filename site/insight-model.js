import {compare, day, defaultTimeframe, deliveryTimeframe, iso, portfolioInventory} from './model.js';

const DAY = 86400000;
const IST = 330 * 60000;
const indiaDay = instant => Math.floor((Date.parse(instant) + IST) / DAY);
export const measures = [
  ['closed','Closed & merged'], ['opened','Opened'], ['open','Still open'],
];

export function workCounts(items) {
  const issues = items.filter(item => item.kind === 'Issue').length;
  return {issues, pulls:items.length - issues, total:items.length};
}

// Board membership is many-to-many. The same item has the same number on
// every board, even when the spelling of the repository differs in case.
function uniqueRows(products) {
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
  return rows;
}

// Dates in URLs are calendar days in India. Reject rollover (e.g. 31 April)
// before calculating the range so an invalid share never shows other totals.
export function customPeriod(from, to, asOf) {
  const valid = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '0001-01-01' &&
    Number.isFinite(day(value)) && iso(day(value)) === value;
  if (!valid(from) || !valid(to)) return {error:'Choose a valid start and end date.'};
  if (from > to) return {error:'Choose an end date on or after the start date.'};
  if (to > asOf) return {error:'Choose dates through ' + asOf + ', the latest board check.'};
  return {from,through:to,days:day(to)-day(from)+1};
}

export function insightPeriod(asOf, window, from, to) {
  if (window === 'custom') return customPeriod(from,to,asOf);
  return deliveryTimeframe(asOf,window) || deliveryTimeframe(asOf,defaultTimeframe);
}

export function insightData(products, asOf, scope, window, from, to) {
  const measure = measures.find(([key]) => key === scope)?.[0] || measures[0][0];
  const all = window === 'all';
  const range = insightPeriod(asOf,window,from,to);
  if (range.error) return range;
  const end = day(range.through);
  let start = all ? end : day(range.from);
  const rows = [];
  for (const {repo,unique} of uniqueRows(products).values()) {
    const items = [], previous = [];
    let missing = 0;
    for (const item of unique.values()) {
      if (measure === 'open' && item.state !== 'OPEN') continue;
      if (measure === 'closed' && item.state !== (item.kind === 'Issue' ? 'CLOSED' : 'MERGED')) continue;
      const instant = measure === 'closed' ? item.closedAt : item.createdAt;
      const date = indiaDay(instant);
      if (!Number.isFinite(date)) { missing++; continue; }
      if (date > end) continue;
      if (all) start = Math.min(start,date);
      if (date >= start) items.push({...item,date,instant});
      else if (date >= start - range.days) previous.push(item);
    }
    rows.push({repo,items,previous,missing,...workCounts(items)});
  }
  rows.sort((a,b) => b.total - a.total || compare(a.repo,b.repo));
  rows.forEach((row,index) => row.rank = index+1);
  return {rows, measure, start, end, all, missing:rows.reduce((n,row) => n+row.missing,0)};
}

// Group longer periods on calendar boundaries, clipping the first and last
// bins to the inclusive selection. Short ranges have one point per day.
export function trendSeries(items, start, end) {
  const days = end - start + 1;
  const unit = days <= 31 ? 'Daily' : days <= 100 ? 'Weekly' : days <= 1096 ? 'Monthly' : 'Yearly';
  const bins = [];
  let index = 0;
  const ordered = [...items].sort((a,b) => a.date-b.date);
  for (let first=start; first<=end;) {
    const date = new Date(first * DAY);
    let next = first+1;
    if (unit === 'Weekly') next = first + 7 - (date.getUTCDay()+6)%7;
    if (unit === 'Monthly') next = date.setUTCMonth(date.getUTCMonth()+1,1)/DAY;
    if (unit === 'Yearly') next = date.setUTCFullYear(date.getUTCFullYear()+1,0,1)/DAY;
    const bin = {from:iso(first), through:iso(Math.min(end,next-1)), issues:0,pulls:0};
    while (index < ordered.length && ordered[index].date < next) {
      const item = ordered[index++];
      bin[item.kind === 'Issue' ? 'issues' : 'pulls']++;
    }
    bins.push(bin);
    first = next;
  }
  return {bins,unit};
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

export function elapsedGroups(items, kind, measure, end) {
  const groups = [measure === 'open' ? 'Opened today' : 'Under 1 day','1–6 days','7+ days','Undated'].map((label,index) =>
    ({label,count:0,state:['FAST','MEDIUM','SLOW','OTHER'][index]}));
  for (const item of items) {
    if (item.kind !== kind) continue;
    const days = measure === 'closed' ? (Date.parse(item.closedAt)-Date.parse(item.createdAt))/DAY
      : end-item.date;
    const index = !Number.isFinite(days) || days < 0 ? 3 : days < 1 ? 0 : days < 7 ? 1 : 2;
    groups[index].count++;
  }
  return groups.filter((group,index) => index < 3 || group.count);
}
