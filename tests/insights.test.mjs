import assert from 'node:assert/strict';
import test from 'node:test';
import {samplePortfolio} from './fixtures/portfolio.mjs';
import {customPeriod, elapsedGroups, insightData, outcomes, trendSeries} from '../site/insight-model.js';
import {insights, insightChange} from '../site/insights.js';
import {deliveryTimeframe, timeframeOptions} from '../site/model.js';
import {decodeView, resolveRoute, viewLink} from '../site/sharing.js';
import {changeProduct, primaryNavigation} from '../site/workspace.js';

function fixture() {
  const data = samplePortfolio();
  for (const board of data.projects) for (const item of board.items) {
    item.createdAt = '2026-11-09T08:00:00Z';
    if (item.state==='CLOSED') item.closedAt = '2026-11-17T08:00:00Z';
  }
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
  const {rows} = insightData(data.projects,data.asOf,'opened');
  assert.equal(rows.length,3);
  assert.deepEqual(rows.map(r => [r.issues,r.pulls,r.total]),[[6,3,9],[6,0,6],[6,0,6]]);
  assert.equal(rows[0].items[0].closedAt,'2026-11-18T13:00:00Z');
  assert.equal(insightData([data.projects[1]],data.asOf,'opened').rows.find(r => r.pulls).total,2);
  const counts = outcomes(rows[0].items,'PullRequest');
  assert.deepEqual(counts.map(s => [s.state,s.count]),[['OPEN',1],['MERGED',1],['CLOSED',1]]);
});

test('delivery and opened scopes isolate merged and unmerged PRs', () => {
  const data = fixture();
  const [row] = insightData(data.projects,data.asOf,'closed').rows;
  assert.deepEqual([row.issues,row.pulls,row.items.length],[1,1,2]);
  const [open] = insightData(data.projects,data.asOf,'open').rows;
  assert.deepEqual([open.issues,open.pulls],[5,1]);
  const html = render(data,'scope=closed');
  assert.match(html,/3 issues<\/span>\s*<span class="pull-key">1 PR/);
  assert.doesNotMatch(html,/Closed unmerged/);
  const opened = render(data,'scope=opened&repo=atlas-example%2Ffield-notes&items=PullRequest-CLOSED');
  assert.match(opened,/Closed unmerged/);
  assert.match(opened,/href="https:\/\/github.com\/atlas-example\/field-notes\/pull\/12"/);
  assert.doesNotMatch(opened,/href="https:\/\/github.com\/atlas-example\/field-notes\/pull\/11"/);
});

test('issue and PR series clip to IST, include empty dates and compare the preceding equal window', () => {
  const {projects,asOf} = fixture();
  const board = projects[0], row = board.items[0];
  board.items = ['2026-11-11T18:29:59Z','2026-11-11T18:30:00Z','2026-11-18T18:29:59Z',
    '2026-11-18T18:30:00Z',null].map((closedAt,number) => ({...row,closedAt,number:number+1}));
  board.items.push({...board.items[1],kind:'PullRequest',state:'MERGED',number:6});
  const result = insightData([board],asOf,'closed','7d');
  const {bins} = trendSeries(result.rows[0].items,result.start,result.end);
  assert.deepEqual(bins.map(b => b.issues),[1,0,0,0,0,0,1]);
  assert.deepEqual(bins.map(b => b.pulls),[1,0,0,0,0,0,0]);
  assert.equal(result.missing,1);
  assert.equal(result.rows[0].previous.length,1);
  for (const [key] of timeframeOptions) {
    const period = deliveryTimeframe(asOf,key);
    const model = insightData([board],asOf,'closed',key);
    const series = trendSeries(model.rows[0].items,model.start,model.end);
    assert.equal(series.bins[0].from,period.from);
    assert.equal(series.bins.at(-1).through,period.through);
    assert.equal(series.bins.reduce((n,bin) => n + bin.issues + bin.pulls,0),model.rows[0].total);
  }
});

test('all charts use the chosen date field and timeframe, including old creations with recent closures', () => {
  const {projects,asOf} = fixture();
  const opened = insightData(projects,asOf,'opened','7d');
  assert.ok(opened.rows.every(row=>row.total===0));
  const current = insightData(projects,asOf,'closed','7d');
  assert.deepEqual(current.rows.map(row=>row.total),[2,1,1]);
  assert.deepEqual(elapsedGroups(current.rows[0].items,'PullRequest','closed',current.end).map(g=>g.count),[0,0,1]);
  const all = insightData(projects,asOf,'opened','all');
  assert.equal(all.rows[0].total,9);
  assert.ok(all.rows.every(row=>row.previous.length===0));
  const html = render({projects,asOf},'window=7d&scope=opened');
  assert.match(html,/No matching work/);
  assert.match(html,/No matching items/);
  assert.doesNotMatch(html,/class="web-axis"/);
  assert.match(render({projects,asOf},'window=30d&scope=opened'),/class="web-axis"/);
});

test('undated events never turn into delivery or a fabricated previous comparison', () => {
  const data = samplePortfolio();
  const html = render(data);
  assert.match(html,/3 undated items excluded/);
  assert.doesNotMatch(html,/trend-delta/);
  assert.match(html,/No matching items/);
});

test('repository web has exact accessible counts, recoverable missing repos and no invented axes', () => {
  const data = fixture();
  const full = render(data,'scope=opened');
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
  const data = fixture();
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
  const data = fixture();
  const row = data.projects[2].items[0];
  row.title = '<script>bad()</script>';
  row.url = 'https://elsewhere.example/incorrect';
  data.projects[0].repos.push('demo/<img>');
  const html = render(data);
  assert.doesNotMatch(html,/<script>|<img>|elsewhere.example/);
  assert.match(html,/&lt;script&gt;/);
  assert.match(html,/&lt;img&gt;/);
});

test('fixed dates are inclusive in IST and compare an equally long earlier window', () => {
  const {projects,asOf} = fixture();
  const board = projects[0], base = board.items[0];
  board.items = ['2026-11-04T18:29:59Z','2026-11-04T18:30:00Z','2026-11-06T18:29:59Z',
    '2026-11-06T18:30:00Z','2026-11-08T18:29:59Z','2026-11-08T18:30:00Z']
    .map((instant,index) => ({...base,number:index+1,createdAt:instant,closedAt:instant}));
  for (const measure of ['closed','opened','open']) {
    if (measure === 'open') board.items.forEach(item => item.state='OPEN');
    const model = insightData([board],asOf,measure,'custom','2026-11-07','2026-11-08');
    assert.deepEqual(model.rows[0].items.map(i=>i.number),[4,5]);
    assert.deepEqual(model.rows[0].previous.map(i=>i.number),[2,3]);
    assert.deepEqual(trendSeries(model.rows[0].items,model.start,model.end).bins.map(b=>b.issues),[1,1]);
  }
});

test('custom dates handle leap days, same-day reports, invalid URLs and later feed dates', () => {
  assert.equal(customPeriod('2024-02-28','2024-03-01','2024-03-02').days,3);
  const data = fixture();
  const query = 'window=custom&from=2026-11-17&to=2026-11-17';
  const html = render(data,query);
  assert.equal(html.match(/class="trend-point"/g).length,1);
  assert.match(html,/Change vs 16 Nov 2026/);
  assert.equal(render({...data,asOf:'2026-12-05'},query),html);
  for (const invalid of ['from=2026-11-01','from=2026-02-29&to=2026-03-01',
    'from=2026-11-17&to=2026-11-16','from=2026-11-01&to=2026-11-19','from=bad&to=bad']) {
    const message = render(data,'window=custom&'+invalid);
    assert.match(message,/Custom timeframe unavailable/);
    assert.doesNotMatch(message,/trend-point|rank-list/);
  }
});

test('custom timeframe survives product, repository, state, measure and personal share links', () => {
  const {projects} = fixture();
  const initial = resolveRoute('#insights?scope=opened&group=2&batch=2',projects);
  const dates = {from:'2026-11-01',to:'2026-11-15'};
  const link = insightChange(initial,'insight-window','custom',dates);
  assert.doesNotMatch(link,/group=|batch=/);
  const route = resolveRoute(link,projects);
  const address = viewLink('https://example.org/',{users:['alice'],organizations:[]},route);
  for (const hash of [decodeView(new URL(address).hash).route,changeProduct(route,projects[0].key),
    insightChange(route,'insight-scope','closed'),insightChange(route,'insight-repo',projects[0].repos[0]),
    insightChange(route,'insight-items','Issue-CLOSED')]) {
    const {q} = resolveRoute(hash,projects);
    assert.equal(q.get('window'),'custom');
    assert.equal(q.get('from'),dates.from);
    assert.equal(q.get('to'),dates.to);
  }
  for (const preset of ['all','30d']) assert.doesNotMatch(insightChange(route,'insight-window',preset),/from=|to=/);
});
