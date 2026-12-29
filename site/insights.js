import {compare, defaultTimeframe, deliveryTimeframe, fmt, span, timeframeOptions} from './model.js';
import {closureSeries, outcomes, repositoryRows} from './insight-model.js';
import {e, empty, external, icon, selectPicker, url} from './ui.js';

const groupSize = 20;
const batchSize = 8;
const number = n => n.toLocaleString('en-GB');
const nameOf = row => row.repo.split('/')[1];
const pageIndex = (value, length, size) =>
  Math.min(Math.max(0, Math.ceil(length / size) - 1), Math.max(0, parseInt(value,10) - 1 || 0));

function href(r, changes) {
  const {repo,group,items,batch,window,scope} = {...Object.fromEntries(r.q), ...changes};
  return url('insights', r.product, {repo,group,items,batch,window,scope});
}
export function webFilter(r, count) {
  const label = count < 3 ? 'Work mix' : 'Web and ranking';
  return selectPicker('insight-scope',label,[
    ['','All board items'], ['open','Open items'], ['closed','Closed issues & merged PRs'],
  ], r.q.get('scope') || '', {caption:label,leading:'filter',kind:'web'});
}

export function insightChange(r, id, value) {
  if (id === 'insight-scope') return href(r,{scope:value,group:null});
  return href(r, id === 'insight-repo' ? {repo:value, group:null, items:null, batch:null}
    : {items:value, batch:null});
}

function pages(r, key, index, size, length) {
  if (length <= size) return '';
  const title = key === 'group' ? 'repositories' : 'items';
  const control = (step, glyph, label) => {
    const next = index + step;
    const changes = key === 'group' ? {group:next+1, repo:null, batch:null} : {batch:next+1};
    return next < 0 || next * size >= length ? '<span></span>'
      : `<a id="insight-${key}-${glyph}" href="${e(href(r, changes))}" aria-label="${label} ${title}">${icon(glyph)}</a>`;
  };
  return `<nav class="insight-pages" aria-label="Browse ${title}">${control(-1,'left','Previous')}
    <span>${index * size + 1}–${Math.min(length,(index+1)*size)} of ${number(length)}</span>
    ${control(1,'right','Next')}</nav>`;
}

function repoLink(r, row, selected, id) {
  const active = row === selected;
  const group = Math.ceil(row.rank / groupSize);
  const target = href(r, {repo:active ? null : row.repo, group:group > 1 ? group : null, items:null, batch:null});
  return `id="${id}" href="${e(target)}" ${active ? 'aria-current="true"' : ''}
    aria-label="${active ? 'Clear selection' : 'Inspect'} ${e(row.repo)}, ${row.issues} issues, ${row.pulls} pull requests"`;
}

function countKey(row) {
  return `<span class="insight-key"><span class="issue-key">${number(row.issues)} ${row.issues === 1 ? 'issue' : 'issues'}</span>
    <span class="pull-key">${number(row.pulls)} ${row.pulls === 1 ? 'PR' : 'PRs'}</span></span>`;
}

// Keep text in two columns. Each half of the web gets evenly spaced spokes,
// including odd portfolios. The same coordinates draw the grid and the two traces.
function spider(rows, selected, r) {
  const radius = 164;
  const max = Math.max(...rows.flatMap(row => [row.issues, row.pulls]));
  if (!max) return empty('No matching work','Choose All board items to see the full distribution.');
  const right = Math.ceil(rows.length / 2);
  const axes = [...rows].sort((a,b) => compare(nameOf(a), nameOf(b))).map((row,i) => {
    const side = i < right ? 1 : -1;
    const fraction = i < right ? (i+.5)/right : (rows.length-i-.5)/(rows.length-right);
    const angle = fraction * Math.PI;
    const point = distance => [side*Math.sin(angle)*distance, -Math.cos(angle)*distance]
      .map(n => Number(n.toFixed(2)));
    return {row, side, point, y:Math.round((fraction-.5)*414)};
  });
  const polygon = fn => axes.map(axis => axis.point(fn(axis.row)).join(',')).join(' ');
  const grid = [.25,.5,.75,1].map(f => `<polygon points="${polygon(() => f*radius)}"/>`).join('');
  const trace = key => {
    const distance = row => radius * Math.sqrt(row[key] / max);
    const marks = axes.map(({row,point}) => {
      if (!row[key]) return '';
      const [x,y] = point(distance(row));
      return key === 'issues' ? `<circle cx="${x}" cy="${y}" r="4.6"/>`
        : `<rect x="${x-3.6}" y="${y-3.6}" width="7.2" height="7.2" transform="rotate(45 ${x} ${y})"/>`;
    }).join('');
    return `<g class="trace trace-${key}"><polygon points="${polygon(distance)}"/>${marks}</g>`;
  };
  const labels = axes.map(({row,side,point,y}) => {
    const [x0,y0] = point(radius);
    const [x1,y1] = point(196);
    const name = nameOf(row);
    const short = name.length > 26 ? name.slice(0,16) + '…' + name.slice(-9) : name;
    const x = 219*side;
    return `<a ${repoLink(r,row,selected,'axis-'+row.rank)} class="web-axis">
      <title>${e(row.repo)} · ${row.issues} issues · ${row.pulls} PRs</title>
      <path class="ray" d="M0 0 L${x0} ${y0}"/>
      <path class="ray-target" d="M${point(28).join(' ')} L${x0} ${y0}"/>
      <g class="web-wide">
        <path class="leader" d="M${x0} ${y0} L${side*192} ${y} H${side*211}"/>
        <circle cx="${x0}" cy="${y0}" r="2.8"/>
        <rect x="${side===1 ? 212 : -398}" y="${y-20}" width="186" height="40" rx="7"/>
        <text class="${short.length > 16 ? 'long-name' : ''}" ${short.length > 21 ? 'textLength="171" lengthAdjust="spacingAndGlyphs"' : ''} x="${x}" y="${y-3}" text-anchor="${side===1 ? 'start' : 'end'}">${e(short)}</text>
        <text x="${x}" y="${y+13}" text-anchor="${side===1 ? 'start' : 'end'}" class="axis-count"><tspan>${number(row.issues)} ${row.issues === 1 ? 'issue' : 'issues'}</tspan>  ·  <tspan>${number(row.pulls)} ${row.pulls === 1 ? 'PR' : 'PRs'}</tspan></text>
      </g>
      <g class="web-small" transform="translate(${x1} ${y1})">
        <circle r="19"/><text text-anchor="middle" y="6">${row.rank}</text>
      </g>
    </a>`;
  }).join('');
  return `<div class="web-plot">
    <svg viewBox="-220 -220 440 440" role="group" aria-label="Repository spider chart. Circle for issues, diamond for pull requests. Select a spoke to inspect a repository.">
      <g class="web-grid">${grid}</g>${labels}
      ${trace('issues')}${trace('pulls')}
    </svg>
    </div>
    <p class="scale-note">Square root scale · Outer ring = ${number(max)} ${max===1 ? 'item' : 'items'}<span class="web-small"> · Numbers match the ranking</span></p>`;
}

function ranking(rows, selected, r) {
  const peak = Math.max(1,rows[0].total);
  return `<section class="panel ranking"><div class="insight-head"><h2>Work by repository</h2>
    <span class="insight-counter">Total</span></div>
    <div class="rank-list" data-group="${rows[0].rank}">${rows.map(row => `<a ${repoLink(r,row,selected,'rank-'+row.rank)} title="${e(row.repo)}">
      <span class="rank-n">${String(row.rank).padStart(2,'0')}</span>
      <span class="rank-data"><strong>${e(row.repo)}</strong>${countKey(row)}
        <span class="rank-bar"><i style="width:${row.issues/peak*100}%"></i><i style="width:${row.pulls/peak*100}%"></i></span>
      </span><b>${number(row.total)}</b>
    </a>`).join('')}</div></section>`;
}

function distribution(row) {
  const pct = key => row.total ? row[key]/row.total*100 : 0;
  return `<div class="repo-pair"><strong>${e(row.repo)}</strong>${countKey(row)}
    <span class="rank-bar"><i style="width:${pct('issues')}%"></i><i style="width:${pct('pulls')}%"></i></span></div>`;
}

function outcomeChart(title, segments) {
  const total = segments.reduce((n,part) => n + part.count,0);
  let end = 0;
  const arcs = segments.map(({state,count}) => {
    const start = end;
    end += total ? count/total*100 : 0;
    return `var(--${state}) ${start}% ${end}%`;
  });
  return `<section class="panel status-plot"><h3>${title}</h3>
    <div class="status-body">
      <div class="outcome-ring" style="background:${total ? 'conic-gradient('+arcs.join(',')+')' : 'var(--border)'}">
        <strong>${number(total)}</strong>
      </div>
      <dl>${segments.map(({state,count,label}) => `<div><dt><i style="background:var(--${state})"></i>${label}</dt><dd>${number(count)}</dd></div>`).join('')}</dl>
    </div></section>`;
}

function timeline(items, timeframe) {
  const {bins,missing,total,step} = closureSeries(items,timeframe);
  const peak = Math.max(1,...bins.map(bin => bin.count));
  return `<section class="panel closure-plot">
    <div class="insight-head"><h3>Issue closures <span>· ${number(total)}</span></h3>
      ${selectPicker('insight-window','Issue closure timeframe',timeframeOptions,timeframe.key,{leading:'calendar'})}
    </div>
    <div class="closure-bars">${bins.map(bin => {
      const label = bin.from === bin.through ? fmt(bin.from) : span(bin.from,bin.through);
      return `<div tabindex="0" role="img" aria-label="${e(label)} · ${bin.count} closed">
        <span>${bin.count}</span><i style="height:${bin.count/peak*78}%"></i>
        <small>${e(label)}</small></div>`;
    }).join('')}</div>
    <div class="closure-axis"><span>${fmt(timeframe.from)}</span><span>${step===1?'Daily':step+'-day groups'} · IST</span><span>${fmt(timeframe.through)}</span></div>
    ${missing ? `<p class="insight-note">${number(missing)} closed ${missing === 1 ? 'issue has' : 'issues have'} no date and ${missing === 1 ? 'is' : 'are'} omitted.</p>` : ''}
  </section>`;
}

function itemList(items, issues, pulls, r) {
  const options = [['','All items'], ...[...issues,...pulls].map(segment =>
    [segment.key,(segment.key.startsWith('Issue-') ? 'Issues' : 'PRs') + ' · ' + segment.label])];
  const filter = options.find(([key]) => key === r.q.get('items'))?.[0] || '';
  const group = item => item.kind === 'Issue' ? issues : pulls;
  const segment = item => group(item).find(s => s.state === item.state) || group(item).at(-1);
  const rows = items.filter(item => !filter || segment(item).key === filter)
    .sort((a,b) => a.repo === b.repo ? b.number - a.number : compare(a.repo,b.repo));
  const index = pageIndex(r.q.get('batch'),rows.length,batchSize);
  return `<section class="panel insight-list">
    <div class="insight-head"><h3>GitHub items <span>· ${number(rows.length)}</span></h3>
      ${selectPicker('insight-items','Filter GitHub items',options,filter,{leading:'filter'})}
    </div>
    ${rows.length ? rows.slice(index*batchSize,(index+1)*batchSize).map(item => {
      const issue = item.kind === 'Issue';
      return `<div class="insight-item">${icon(issue ? 'issue' : 'pull',18)}
        <div><small>${issue ? 'Issue' : 'PR'} · ${e(item.repo)}#${e(item.number)}</small>
        ${external(item.url,e(item.title)+' '+icon('external',14))}</div>
        <span>${segment(item).label}</span></div>`;
    }).join('') : empty('No matching items')}
    ${pages(r,'batch',index,batchSize,rows.length)}
  </section>`;
}

export function insights(data, products, r) {
  const rows = repositoryRows(products,r.q.get('scope'));
  if (!rows.length) return empty('No linked repositories','Add a public issue or pull request to a selected GitHub board.');
  rows.forEach((row,index) => row.rank = index+1);
  const requested = r.q.get('repo')?.toLowerCase();
  const selected = rows.find(row => row.repo.toLowerCase() === requested);
  if (requested && !selected) return `<section class="panel source-intro"><h2>Repository unavailable</h2>
    <p>This repository isn’t on the selected public boards. <a class="text-link" href="${e(insightChange(r,'insight-repo',''))}">Show all repositories</a></p></section>`;

  const index = selected ? Math.floor((selected.rank-1)/groupSize) : pageIndex(r.q.get('group'),rows.length,groupSize);
  const visible = rows.slice(index*groupSize,(index+1)*groupSize);
  const items = selected ? selected.items : rows.flatMap(row => row.items);
  const issues = outcomes(items,'Issue'), pulls = outcomes(items,'PullRequest');
  const timeframe = deliveryTimeframe(data.asOf,r.q.get('window')) || deliveryTimeframe(data.asOf,defaultTimeframe);
  const picker = selectPicker('insight-repo','Inspect repository',
    [['','All repositories'], ...rows.map(row => [row.repo,row.repo])], selected?.repo || '', {leading:'repo'});
  const totals = visible.reduce((sum,row) => ({
    issues:sum.issues+row.issues, pulls:sum.pulls+row.pulls,
  }),{issues:0,pulls:0});
  const web = visible.length >= 3;
  return `<div class="insights">
    <div class="insight-grid${web ? '' : ' compact-mix'}">
      <section class="panel repo-web">
        <div class="insight-head"><h2>${web ? 'Repository web' : 'Work mix'}</h2>
          ${web ? countKey(totals) : ''}
          ${pages(r,'group',index,groupSize,rows.length)}
        </div>
        ${web ? spider(visible,selected,r) : `<div class="mix-rows">${visible.map(distribution).join('')}</div>`}
        ${rows.length > 1 ? `<div class="repo-focus">${picker}${selected ? countKey(selected) : ''}<button type="button" id="inspect-repo">View breakdown ${icon('down',16)}</button></div>` : ''}
      </section>
      ${web ? ranking(visible,selected,r) : ''}
    </div>
    <div class="detail-title"><h2 tabindex="-1" id="insight-detail" aria-live="polite">${e(selected?.repo || (rows.length === 1 ? rows[0].repo : 'All repositories'))} <span>All states</span></h2>
      ${selected ? `<a class="text-link" href="${e(insightChange(r,'insight-repo',''))}">Clear selection ${icon('close',15)}</a>` : ''}</div>
    <div class="insight-charts">${outcomeChart('Issues',issues)}${outcomeChart('Pull requests',pulls)}${timeline(items,timeframe)}</div>
    <p class="insight-note">Counts include parent issues and exclude archived items. Only the closure chart uses dates. GitHub supplies no PR merge dates in this feed.</p>
    ${itemList(items,issues,pulls,r)}
  </div>`;
}
