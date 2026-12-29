import assert from 'node:assert/strict';
import test from 'node:test';
import {samplePortfolio} from './fixtures/portfolio.mjs';
import {closureSeries, outcomes, repositoryRows} from '../site/insight-model.js';
import {insights, insightChange} from '../site/insights.js';
import {deliveryTimeframe, timeframeOptions} from '../site/model.js';
import {decodeView, resolveRoute, viewLink} from '../site/sharing.js';
import {changeProduct, primaryNavigation} from '../site/workspace.js';

function fixture() {
  const data = samplePortfolio();
  const [a,b] = data.projects;
  const base = a.items[0];
  base.rollup = true;
  const pulls = ['OPEN','MERGED','CLOSED'].map((state,i) => ({
    ...base, kind:'PullRequest', state, number:10+i, rollup:false,
    url:'https://github.com/' + base.repo + '/pull/' + (10+i),
  }));
  a.items.push(...pulls, {...pulls[1],number:30,archived:true}, {...base, number:31,archived:true});
  b.repos.push(base.repo.toUpperCase());
  b.items.push({...base,repo:base.repo.toUpperCase(),closedAt:'2026-11-18T13:00:00Z'},pulls[1]);
  return data;
}

function render(data, query = '') {
  const r = resolveRoute('#insights?' + query,data.projects);
  return insights(data,data.projects,r);
}

test('one repository per slug, one issue or PR across boards, parents included and archives excluded', () => {
  const data = fixture();
  const rows = repositoryRows(data.projects);
  assert.equal(rows.length,3);
  assert.deepEqual(rows.map(r => [r.issues,r.pulls,r.total]),[[6,3,9],[6,0,6],[6,0,6]]);
  assert.equal(rows[0].items[0].closedAt,'2026-11-18T13:00:00Z');
  assert.equal(repositoryRows([data.projects[1]]).find(r => r.pulls).total,2);
  const counts = outcomes(rows[0].items,'PullRequest');
  assert.deepEqual(counts.map(s => [s.state,s.count]),[['OPEN',1],['MERGED',1],['CLOSED',1]]);
});

test('closed issues and merged PRs filter excludes closed unmerged PRs and keeps full outcomes', () => {
  const data = fixture();
  const [row] = repositoryRows(data.projects,'closed');
  assert.deepEqual([row.issues,row.pulls,row.items.length],[1,1,9]);
  const [open] = repositoryRows(data.projects,'open');
  assert.deepEqual([open.issues,open.pulls],[5,1]);
  const html = render(data,'scope=closed&repo=atlas-example%2Ffield-notes&items=PullRequest-CLOSED');
  assert.match(html,/3 issues<\/span>\s*<span class="pull-key">1 PR/);
  assert.match(html,/Closed unmerged/);
  assert.match(html,/href="https:\/\/github.com\/atlas-example\/field-notes\/pull\/12"/);
  assert.doesNotMatch(html,/href="https:\/\/github.com\/atlas-example\/field-notes\/pull\/11"/);
});

test('closure series uses India dates, distinguishes missing dates and excludes PRs', () => {
  const row = {kind:'Issue',state:'CLOSED'};
  const items = ['2026-11-11T18:29:59Z','2026-11-11T18:30:00Z','2026-11-18T18:29:59Z',
    '2026-11-18T18:30:00Z',null].map(closedAt => ({...row,closedAt}));
  items.push({...items[1],kind:'PullRequest'},{...items[2],state:'OPEN'});
  const range = deliveryTimeframe('2026-11-18','7d');
  const result = closureSeries(items,range);
  assert.deepEqual(result.bins.map(b => b.count),[1,0,0,0,0,0,1]);
  assert.equal(result.missing,1);
  assert.equal(result.total,2);
  for (const [key] of timeframeOptions) {
    const period = deliveryTimeframe('2026-11-18',key);
    const {bins,total} = closureSeries(items,period);
    assert.equal(bins[0].from,period.from);
    assert.equal(bins.at(-1).through,period.through);
    assert.equal(bins.reduce((n,bin) => n + bin.count,0),total);
  }
});

test('repository web has exact accessible counts, recoverable missing repos and no invented axes', () => {
  const data = fixture();
  const full = render(data);
  assert.equal(full.match(/class="web-axis"/g).length,3);
  assert.match(full,/Inspect atlas-example\/field-notes, 6 issues, 3 pull requests/i);
  assert.match(render(data,'repo=other%2Funknown'),/Repository unavailable/);
  data.projects.pop();
  assert.doesNotMatch(render(data),/web-axis/);
  for (const p of data.projects) p.items = [];
  assert.doesNotMatch(render(data),/NaN|Infinity/);
  data.projects = [];
  assert.match(render(data),/No linked repositories/);
});

test('large portfolios keep all repositories reachable and selected links reveal the right group', () => {
  const data = samplePortfolio();
  data.projects[0].repos.push(...Array.from({length:20},(_,i) => 'test/extra-'+i));
  const first = render(data);
  assert.equal(first.match(/class="web-axis"/g).length,20);
  assert.match(first,/Next repositories/);
  const last = render(data,'repo=test%2Fextra-19');
  assert.match(last,/No matching work/);
  assert.equal(last.match(/class="rank-data"/g).length,3);
  assert.match(last,/21–23 of 23/);
  assert.doesNotMatch(last,/NaN|Infinity/);
  assert.match(last,/No matching items/);
});

test('repository selection and filters survive sharing but clear on product changes', () => {
  const data = fixture();
  const hash = '#insights?repo=atlas-example%2Ffield-notes&items=PullRequest-MERGED&window=14d&batch=2&scope=closed';
  const route = resolveRoute(hash,data.projects);
  assert.match(primaryNavigation(route),/aria-current="location"[^>]*>.*Insights/);
  const link = viewLink('https://example.org/',{users:['example'],organizations:[]},route);
  const linked = resolveRoute(decodeView(new URL(link).hash).route,data.projects);
  for (const [key,value] of route.q) assert.equal(linked.q.get(key),value);
  const swapped = changeProduct(linked,'atlas-example-2');
  assert.doesNotMatch(swapped,/repo=|items=|batch=/);
  assert.match(swapped,/window=14d/);
  assert.doesNotMatch(insightChange(route,'insight-items','Issue-CLOSED'),/batch=/);
});

test('rendered GitHub names are escaped and untrusted links are inert', () => {
  const data = samplePortfolio();
  const row = data.projects[0].items[0];
  row.title = '<script>bad()</script>';
  row.url = 'https://elsewhere.example/incorrect';
  data.projects[0].repos.push('demo/<img>');
  const html = render(data);
  assert.doesNotMatch(html,/<script>|<img>|elsewhere.example/);
  assert.match(html,/&lt;script&gt;/);
  assert.match(html,/&lt;img&gt;/);
});
