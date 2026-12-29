import {compare, day, defaultTimeframe, fmt, iso, span, timeframeOptions} from './model.js';
import {customPeriod, elapsedGroups, insightData, insightPeriod, measures, outcomes, trendSeries, workCounts} from './insight-model.js';
import {e, empty, external, icon, selectPicker, url} from './ui.js';

const groupSize = 20;
const batchSize = 8;
const number = n => n.toLocaleString('en-GB');
const nameOf = row => row.repo.split('/')[1];
const pageIndex = (value, length, size) =>
  Math.min(Math.max(0, Math.ceil(length / size) - 1), Math.max(0, parseInt(value,10) - 1 || 0));

function href(r, changes) {
  const {repo,group,items,batch,window,scope,from,to} = {...Object.fromEntries(r.q), ...changes};
  if (r.page==='builds' || r.q.get('view')==='builds') {
    return url(r.page, r.product, {view:r.q.get('view'),repo,workflow:r.q.get('workflow'),branch:r.q.get('branch'),chart:r.q.get('chart'),status:r.q.get('status'),window,
      ...(window === 'custom' ? {from,to} : {})});
  }
  return url('insights', r.product, {repo,group,items,batch,window,scope,
    ...(window === 'custom' ? {from,to} : {})});
}
export function insightFilters(r) {
  const window = r.q.get('window') || defaultTimeframe;
  return (r.page==='builds' || r.q.get('view')==='builds' ? '' : selectPicker('insight-scope','Measure',measures,r.q.get('scope') || measures[0][0],{caption:true,leading:'filter',kind:'web'}))
    + `<div class="insight-timeframe">${selectPicker('insight-window','Timeframe',
      [...timeframeOptions,['all','All time'],['custom','Custom']],window,
      {caption:true,leading:'calendar',kind:'timeframe'})}
      ${window === 'custom' ? '<button type="button" id="edit-dates" aria-haspopup="dialog">Edit dates</button>' : ''}</div>`;
}

export function insightChange(r, id, value, dates = {}) {
  if (id === 'insight-scope') return href(r,{scope:value,group:null,items:null,batch:null});
  if (id === 'insight-window') return href(r,{window:value,from:dates.from,to:dates.to,group:null,batch:null});
  return href(r, id === 'insight-repo' ? {repo:value, group:null, items:null, batch:null}
    : {items:value, batch:null});
}

function previousLabel(start,end) {
  const before = start - (end-start+1);
  if (before < day('0001-01-01')) return 'the previous period';
  return start === end ? fmt(iso(before),{day:'numeric',month:'short',year:'numeric'})
    : span(iso(before),iso(start-1),true);
}

// The dialog lives outside the refreshed dashboard. An edit is local until
// Apply, and Escape or Cancel leaves the previous selection and URL intact.
export function editInsightDates(r, asOf, apply) {
  const dialog = document.getElementById('insight-dates');
  const form = dialog.querySelector('form');
  const {from,to} = form.elements;
  const preview = dialog.querySelector('#dates-preview');
  const current = insightPeriod(asOf,r.q.get('window'),r.q.get('from'),r.q.get('to'));
  const range = current.error ? insightPeriod(asOf,defaultTimeframe) : current;
  from.max = to.max = asOf;
  from.value = range.from;
  to.value = range.through;
  function validate() {
    const result = customPeriod(from.value,to.value,asOf);
    const invalid = Boolean(result.error);
    preview.classList.toggle('date-error',invalid);
    preview.textContent = result.error || (r.page==='builds' || r.q.get('view')==='builds' ? `${number(result.days)} ${result.days===1?'day':'days'} · Run creation time` :
      `${number(result.days)} ${result.days === 1 ? 'day' : 'days'} · Previous period ${previousLabel(day(from.value),day(to.value))}`);
    form.querySelector('#apply-dates').disabled = invalid;
    return !invalid;
  }
  form.oninput = validate;
  form.onsubmit = event => {
    event.preventDefault();
    if (!validate()) return;
    dialog.close();
    apply(insightChange(r,'insight-window','custom',{from:from.value,to:to.value}));
  };
  dialog.querySelector('#cancel-dates').onclick = () => dialog.close();
  validate();
  dialog.showModal();
  from.focus();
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
  if (!max) return empty('No matching work','Try a longer timeframe or another measure.');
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

function trend(items, previous, model, selected, incomplete) {
  const {measure,start,end,all} = model;
  const {bins,unit} = trendSeries(items,start,end);
  const now = workCounts(items), prior = workCounts(previous);
  const peak = Math.max(1,...bins.flatMap(bin => [bin.issues,bin.pulls]));
  const top = peak < 5 ? peak : Math.ceil(peak/4)*4;
  const x = i => 1000*(i+.5)/bins.length;
  const y = count => 150 - count/top*146;
  const names = measure === 'closed' ? ['Issues closed','PRs merged']
    : measure === 'open' ? ['Issues still open','PRs still open'] : ['Issues opened','PRs opened'];
  const summary = (key,label) => {
    const delta = now[key]-prior[key];
    return `<div><span class="trend-label">${label}</span><strong>${number(now[key])}</strong>
      ${all || incomplete ? '' : `<span class="trend-delta" title="Previous period · ${number(prior[key])}">${delta > 0 ? '+' : ''}${number(delta)}</span>`}</div>`;
  };
  const series = key => {
    const points = bins.map((bin,i) => `${x(i)},${y(bin[key])}`).join(' ');
    return `<g class="trace-${key}"><polygon fill="url(#wash-${key})" points="${x(0)},150 ${points} ${x(bins.length-1)},150"/>
      <polyline points="${points}" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" fill="none"/></g>`;
  };
  const tick = bin => unit === 'Yearly' ? bin.from.slice(0,4)
    : unit === 'Monthly' ? fmt(bin.from,{month:'short',year:'2-digit'}) : fmt(bin.from);
  const ticks = new Set(Array.from({length:5},(_,i) => Math.round(i*(bins.length-1)/4)));
  const period = start === end ? fmt(iso(end),{day:'numeric',month:'short',year:'numeric'}) : span(iso(start),iso(end),true);
  const columns = bins.map((bin,i) => {
    const dates = bin.from === bin.through ? fmt(bin.from,{day:'numeric',month:'short',year:'numeric'}) : span(bin.from,bin.through,true);
    const label = `${dates} · ${bin.issues} issues · ${bin.pulls} PRs`;
    return `<button class="trend-point" type="button" id="bin-${i}" tabindex="${i === bins.length-1 ? 0 : -1}" aria-label="${e(label)}">
      <i style="top:${y(bin.issues)/1.5}%"></i><i style="top:${y(bin.pulls)/1.5}%"></i>
      <span class="trend-tip" style="--shift:${x(i)/10}%"><b>${e(dates)}</b><span>${number(bin.issues)} issues · ${number(bin.pulls)} PRs</span></span>
    </button>`;
  }).join('');
  return `<section class="panel trend" aria-labelledby="trend-heading">
    <div class="trend-heading"><h2 id="trend-heading" tabindex="-1">${measure==='closed'?'Delivery trend':'Opening trend'}${selected ? ` · ${e(selected.repo)}` : ''}</h2>
      <span>${e(period)} · ${unit} · IST</span></div>
    <div class="trend-body">
      <div class="trend-summary">${summary('issues',names[0])}${summary('pulls',names[1])}
        <small>${incomplete ? 'Partial coverage · comparison unavailable' : all ? 'All dated items' : 'Change vs ' + e(previousLabel(start,end))}</small>
      </div>
      <div class="trend-chart" role="group" aria-label="Inspect trend values with the left and right arrow keys">
        <div class="trend-scale" aria-hidden="true"><span>${number(top)}</span><span>${top%2 ? '' : number(top/2)}</span><span>0</span></div>
        <svg viewBox="0 0 1000 150" preserveAspectRatio="none" aria-hidden="true">
          <defs>${['issues','pulls'].map(key => `<linearGradient id="wash-${key}" x2="0" y2="1">
            <stop stop-color="var(--${key})" stop-opacity=".2"/><stop offset="1" stop-color="var(--${key})" stop-opacity=".01"/></linearGradient>`).join('')}</defs>
          ${series('issues')}${series('pulls')}
        </svg>
        <div class="trend-columns">${columns}</div>
        <div class="trend-ticks" aria-hidden="true">${[...ticks].map(i=>`<span style="left:${x(i)/10}%;transform:translateX(-${x(i)/10}%)">${e(tick(bins[i]))}</span>`).join('')}</div>
      </div>
    </div>
  </section>`;
}

export function stepTrend(event) {
  const point = event.target;
  if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
  const next = {ArrowLeft:point.previousElementSibling,ArrowRight:point.nextElementSibling,
    Home:point.parentElement.firstElementChild,End:point.parentElement.lastElementChild}[event.key];
  if (!next) return;
  event.preventDefault();
  point.parentElement.querySelector('[tabindex="0"]').tabIndex = -1;
  next.tabIndex = 0;
  next.focus({preventScroll:true});
}

function itemList(items, issues, pulls, r, measure) {
  const applies = s => measure === 'opened' || (measure === 'open' ? s.state === 'OPEN'
    : ['Issue-CLOSED','PullRequest-MERGED'].includes(s.key));
  const options = [['','All items'], ...[...issues,...pulls].filter(applies).map(segment =>
    [segment.key,(segment.key.startsWith('Issue-') ? 'Issues' : 'PRs') + ' · ' + segment.label])];
  const filter = options.find(([key]) => key === r.q.get('items'))?.[0] || '';
  const group = item => item.kind === 'Issue' ? issues : pulls;
  const segment = item => group(item).find(s => s.state === item.state) || group(item).at(-1);
  const rows = items.filter(item => !filter || segment(item).key === filter)
    .sort((a,b) => b.instant.localeCompare(a.instant) || compare(a.repo,b.repo) || b.number-a.number);
  const index = pageIndex(r.q.get('batch'),rows.length,batchSize);
  return `<section class="panel insight-list">
    <div class="insight-head"><h3>GitHub items <span>· ${number(rows.length)}</span></h3>
      ${selectPicker('insight-items','Filter GitHub items',options,filter,{leading:'filter'})}
    </div>
    ${rows.length ? rows.slice(index*batchSize,(index+1)*batchSize).map(item => {
      const issue = item.kind === 'Issue';
      return `<div class="insight-item">${icon(issue ? 'issue' : 'pull',18)}
        <div><small>${issue ? 'Issue' : 'PR'} · ${e(item.repo)}#${e(item.number)} · ${e(iso(item.date))}</small>
        ${external(item.url,e(item.title)+' '+icon('external',14))}</div>
        <span>${segment(item).label}</span></div>`;
    }).join('') : empty('No matching items')}
    ${pages(r,'batch',index,batchSize,rows.length)}
  </section>`;
}

export function insights(data, products, r) {
  const model = insightData(products,data.asOf,r.q.get('scope'),r.q.get('window'),r.q.get('from'),r.q.get('to'));
  if (model.error) return empty('Custom timeframe unavailable',model.error+' Use Edit dates or choose a preset.');
  const {rows,measure,missing} = model;
  if (!rows.length) return empty('No linked repositories','Add a public issue or pull request to a selected GitHub board.');
  const requested = r.q.get('repo')?.toLowerCase();
  const selected = rows.find(row => row.repo.toLowerCase() === requested);
  if (requested && !selected) return `<section class="panel source-intro"><h2>Repository unavailable</h2>
    <p>This repository isn’t on the selected public boards. <a class="text-link" href="${e(insightChange(r,'insight-repo',''))}">Show all repositories</a></p></section>`;

  const index = selected ? Math.floor((selected.rank-1)/groupSize) : pageIndex(r.q.get('group'),rows.length,groupSize);
  const visible = rows.slice(index*groupSize,(index+1)*groupSize);
  const items = selected ? selected.items : rows.flatMap(row => row.items);
  const issues = outcomes(items,'Issue'), pulls = outcomes(items,'PullRequest');
  const previous = selected ? selected.previous : rows.flatMap(row => row.previous);
  const missingTrend = !items.length && (selected?.missing ?? missing) > 0;
  const note = measure === 'closed' ? 'Issue closures and merged PRs by closure date. PRs closed without merging are excluded.'
    : measure === 'open' ? 'Items opened during this period that remain open at the latest check. Age is measured at that check.'
    : 'Items created during this period, grouped by their current state.';
  const breakdown = (kind,states) => {
    const noun = kind === 'Issue' ? 'Issues' : 'Pull requests';
    if (measure === 'opened') return outcomeChart(noun,states);
    const label = measure === 'open' ? noun+' · Age' : kind === 'Issue' ? 'Time to close' : 'Time to merge';
    return outcomeChart(label,elapsedGroups(items,kind,measure,day(data.asOf)));
  };
  const picker = selectPicker('insight-repo','Inspect repository',
    [['','All repositories'], ...rows.map(row => [row.repo,row.repo])], selected?.repo || '', {leading:'repo'});
  const totals = visible.reduce((sum,row) => ({
    issues:sum.issues+row.issues, pulls:sum.pulls+row.pulls,
  }),{issues:0,pulls:0});
  const web = visible.length >= 3;
  return `<div class="insights">
    ${missingTrend ? empty('Dates unavailable for a complete trend','No dated work matched this period. Check Sources or choose a different measure.')
      : trend(items,previous,model,selected,Boolean(missing || data.unavailable?.length))}
    <p class="insight-note">${note}${missing ? ` <strong>${number(missing)} undated items excluded across the selected boards.</strong>` : ''}</p>
    <div class="insight-grid${web ? '' : ' compact-mix'}">
      <section class="panel repo-web">
        <div class="insight-head"><h2>${web ? 'Repository web' : 'Work mix'}</h2>
          ${web ? countKey(totals) : ''}
          ${pages(r,'group',index,groupSize,rows.length)}
        </div>
        ${web ? spider(visible,selected,r) : `<div class="mix-rows">${visible.map(distribution).join('')}</div>`}
        ${rows.length > 1 ? `<div class="repo-focus">${picker}${selected ? countKey(selected) : ''}<div class="chart-links">${missingTrend ? '' : `<button type="button" id="inspect-trend">Trend ${icon('down',16)}</button>`}<button type="button" id="inspect-repo">Breakdown ${icon('down',16)}</button></div></div>` : ''}
      </section>
      ${web ? ranking(visible,selected,r) : ''}
    </div>
    <div class="detail-title"><h2 tabindex="-1" id="insight-detail" aria-live="polite">${e(selected?.repo || (rows.length === 1 ? rows[0].repo : 'All repositories'))} <span>${e(measures.find(([key]) => key===measure)[1])}</span></h2>
      ${selected ? `<a class="text-link" href="${e(insightChange(r,'insight-repo',''))}">Clear selection ${icon('close',15)}</a>` : ''}</div>
    <div class="insight-charts">${breakdown('Issue',issues)}${breakdown('PullRequest',pulls)}</div>
    <p class="insight-note">Parent issues count once. Archived items are excluded. Item dates are shown in India time.</p>
    ${itemList(items,issues,pulls,r,measure)}
  </div>`;
}
