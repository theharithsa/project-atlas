import { day, deliveryTimeframe, fmt, span } from './model.js';
import {
  addPage,
  classes,
  inventory,
  linkedWork,
  platforms,
  releaseStats,
  selectReleases,
  stages,
} from './release-model.js';
import { e, empty, external, icon, progress, selectPicker, url } from './ui.js';
import { fetchSnapshot } from './portfolio.js';

const dateLabel = (date) =>
  date ? fmt(date, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Unscheduled';
const num = (n, unit) => n + ' ' + unit + (n === 1 ? '' : 's');
const chip = (r) => `<span class="rl-class rl-${e(r.classification)}">${e(classes[r.classification])}</span>`;
const stage = (r) => `<span class="rl-stage">${icon('layers', 14)}${e(stages[r.stage] || 'Unknown')}</span>`;
const boardNames = (row) => row.boards.map((b) => b.label).join(' · ');
const unset = (row) => (row.missing ? 'Unavailable' : row.incomplete ? 'History incomplete' : 'None');
const releaseLink = (r) => external(r.url, e(r.tagName) + ' ' + icon('external', 13), 'rl-tag');
const targetLink = (m) => external(m.url, e(m.name) + ' ' + icon('external', 12));
function historyLink(product, row, r) {
  return e(url('roadmap', product, { view: 'history', repo: row.repo, from: r?.date, to: r?.date }));
}
function filters(r, rows, upcoming, timeframe) {
  const picker = (key, label, options, initial = '') =>
    selectPicker('rl-' + key, label, options, r.q.get(key) || initial, { caption: true });
  const dates = ['from', 'to']
    .map(
      (key) =>
        `<label><span class="picker-label">${key === 'from' ? 'From' : 'Through'}</span><input type="date" aria-label="${key === 'from' ? 'From' : 'Through'}" id="rl-${key}" value="${e(r.q.get(key))}"></label>`,
    )
    .join('');
  const kind = upcoming
    ? picker(
        'kind',
        'Scope',
        [
          ['releases', 'Versions'],
          ['plans', 'Planning'],
          ['all', 'All milestones'],
        ],
        'releases',
      ) +
      picker(
        'when',
        'Target date',
        [
          ['all', 'All dates'],
          ['upcoming', timeframe ? 'Next ' + timeframe.label : 'Upcoming dates'],
          ['dated', 'Dated'],
          ['undated', 'Unscheduled'],
        ],
        'all',
      )
    : picker('class', 'Release type', [['', 'All types'], ...Object.entries(classes)]) +
      picker('stage', 'Stage', [['', 'All stages'], ...Object.entries(stages)]);
  const current = ['repo', 'platform', 'kind', 'class', 'stage', 'from', 'to', 'when'].filter((k) =>
    r.q.get(k),
  );
  return `<button type="button" class="rl-toggle" id="rl-toggle" aria-expanded="false" aria-controls="rl-filters">${icon('filter', 16)} Filters${current.length ? ' · ' + current.length : ''} ${icon('down', 16)}</button>
    <div class="rl-filters" id="rl-filters" role="group" aria-label="Release filters">
    ${picker('repo', 'Repository', [['', 'All repositories'], ...rows.map((row) => [row.repo, row.repo])])}
    ${picker('platform', 'Platform', [['', 'All platforms'], ...Object.entries(platforms)])}${kind}${dates}
    <a class="rl-reset" href="${e(url('roadmap', r.product, { view: r.q.get('view') }))}">${icon('rotate', 15)}Reset</a>
  </div>`;
}
function gapFilter(result, r) {
  const count = result.releases.filter((item) => item.milestoneState === 'unmatched').length;
  const only = r.q.get('match') === 'unmatched';
  if (!count && !only) return '';
  const href = url('roadmap', r.product, {
    ...Object.fromEntries(r.q),
    match: only ? null : 'unmatched',
    batch: null,
  });
  return `<a class="rl-gaps" href="${e(href)}">${icon(only ? 'close' : 'flag', 14)} ${only ? 'Without a matching milestone · Show all' : num(count, 'release') + ' without a matching milestone'}</a>`;
}
function moreData(rows) {
  const missing = rows.filter((row) => row.missing);
  const gaps = rows.filter((row) => row.scopeMissing);
  const extra = rows.filter((row) => row.next);
  const partial = rows.filter((row) => row.incomplete && !row.next && !row.missing);
  const warnings = [
    missing.length && 'Release data unavailable for ' + missing.map((x) => x.repo).join(', '),
    gaps.length && 'Incomplete milestone coverage for ' + gaps.map((x) => x.repo).join(', '),
    partial.length && 'Partial history for ' + partial.map((x) => x.repo).join(', '),
  ].filter(Boolean);
  if (!warnings.length && !extra.length) return '';
  return `<aside class="rl-coverage" role="status">${warnings.map((msg) => `<div>${e(msg)}.</div>`).join('')}
    ${extra.length ? 'Counts and matches cover loaded pages only.' : ''}
    ${extra.map((row) => `<button type="button" data-older="${e(row.repo)}">Load older releases · ${e(row.repo)}</button>`).join('')}
    </aside>`;
}

function targetList(result, r) {
  const byRepo = new Map(result.rows.map((row) => [row.repo, row]));
  const list = result.milestones;
  function line(m) {
    const row = byRepo.get(m.repo),
      total = m.open + m.closed;
    const label =
      m.status === 'published'
        ? 'Published'
        : m.status === 'completed'
          ? row.incomplete
            ? 'Publication unverified'
            : 'No matching release'
          : 'Planned';
    const href = e(url('roadmap', r.product, { view: 'history', repo: m.repo }));
    return `<article class="rl-target">
       <div><strong>${targetLink(m)}</strong><small>${e(m.repo)} · ${platforms[m.platform]}</small></div>
       <div>${m.due ? dateLabel(m.due) : 'Unscheduled'}<small>${m.state === 'closed' ? 'Closed milestone' : 'Open milestone'}</small></div>
       <div>${total ? `${m.closed} of ${total} closed · ${Math.round((100 * m.closed) / total)}%${progress(m.closed, total)}` : 'No linked items'}</div>
       <div>${m.status === 'published' ? `<a href="${href}">${label} ${icon('arrow', 14)}</a>` : `<span class="${m.status === 'completed' ? 'rl-gap' : ''}">${label}</span>`}</div>
     </article>`;
  }
  const sections = [
    ['Planned', (m) => m.status === 'planned' && m.due],
    ['Unscheduled', (m) => m.status === 'planned' && !m.due],
    ['Completed', (m) => m.status === 'completed'],
    ['Published', (m) => m.status === 'published'],
  ];
  return sections
    .map(([title, test]) => {
      const items = list.filter(test);
      if (!items.length) return '';
      const heading = `${title} <span>${items.length}</span>`;
      const dated = items.filter((x) => x.due),
        undated = items.filter((x) => !x.due);
      const body =
        dated.map(line).join('') +
        (undated.length && title !== 'Unscheduled' ? '<h3 class="rl-undated">Unscheduled</h3>' : '') +
        undated.map(line).join('');
      return title === 'Published'
        ? `<details class="rl-group" id="rl-published"><summary>${heading} ${icon('down', 16)}</summary>${body}</details>`
        : `<section class="rl-group"><h2>${heading}</h2>${body}</section>`;
    })
    .join('');
}
function published(rows, product, q) {
  const types = Object.keys(classes).filter((key) => !q.get('class') || q.get('class') === key);
  return rows
    .map(
      (row) => `<article class="rl-pair ${types.length === 1 ? 'single' : ''}">
    <div><small>${e(boardNames(row))}</small><h2>${e(row.repo)}</h2>
    <a class="rl-action" href="${e(url('roadmap', product, { ...Object.fromEntries(q), view: 'history', repo: row.repo }))}">${row.missing ? 'History unavailable' : num(row.releases.length, 'release') + (row.incomplete ? '+' : '')} ${icon('arrow', 15)}</a></div>
    ${types
      .map((key) => {
        const record = row.releases.find((x) => x.classification === key);
        const title = `<span class="rl-kicker rl-${key}">${classes[key]}</span>`;
        if (!record) return `<div>${title}<p class="rl-no">${unset(row)}</p></div>`;
        return `<div>${title}<h3>${releaseLink(record)} ${record.build ? `<small>Build ${e(record.build)}</small>` : ''}</h3>
        <small>${dateLabel(record.date)} · ${platforms[record.platform]}</small>
        <div>${stage(record)}</div></div>`;
      })
      .join('')}</article>`,
    )
    .join('');
}
function comparison(item) {
  const prev = item.previous;
  if (!prev) return '';
  const link =
    'https://github.com/' +
    item.repo +
    '/compare/' +
    encodeURIComponent(prev.tagName) +
    '...' +
    encodeURIComponent(item.tagName);
  const days = day(item.date) - day(prev.date);
  return external(
    link,
    icon('merge', 14) + ' Compare ' + e(prev.tagName) + ' · ' + (days ? num(days, 'day') : 'same day'),
    'rl-compare',
  );
}
function timeline(items, r) {
  const limit = Math.min(500, Math.max(1, parseInt(r.q.get('batch'), 10) || 1)) * 20;
  let month;
  const html = items
    .slice(0, limit)
    .map((item) => {
      const label = fmt(item.date, { month: 'long', year: 'numeric' });
      const isNew = month !== label;
      month = label;
      const heading = item.title === item.tagName ? '' : `<h3>${e(item.title)}</h3>`;
      const tag = item.target
        ? targetLink(item.target)
        : {
            ambiguous: 'Ambiguous milestone',
            unavailable: 'Milestones unavailable',
            unmatched: 'No matching milestone',
          }[item.milestoneState];
      const evidence = {
        metadata: 'Release metadata',
        label: 'Publisher stage label',
        availability: 'Availability confirmed in notes',
      }[item.evidence];
      return `${isNew ? `<h2 class="rl-month">${label}</h2>` : ''}
    <article class="rl-event rl-${item.classification}">
      <time datetime="${e(item.publishedAt)}">${fmt(item.date, { day: '2-digit', month: 'short' })}</time>
      <div class="rl-entry">
        <div class="rl-event-top"><div>${releaseLink(item)}${item.build ? `<span class="rl-build">Build ${e(item.build)}</span>` : ''}${chip(item)}</div>
        <div class="rl-evidence">${stage(item)}${evidence ? `<small>${evidence}</small>` : ''}</div></div>
        <div class="rl-repo">${icon('repo', 14)} ${e(item.repo)} <span>·</span> ${platforms[item.platform]}</div>
        ${heading}
        <div class="rl-meta"><span>${icon('flag', 14)} ${tag}</span>${comparison(item)}</div>
        <details data-release="${e(item.id)}" id="rl-${e(item.id)}">
         <summary id="summary-${e(item.id)}">${icon('down', 16)} Release notes &amp; linked work<span class="sr-only"> for ${e(item.repo)} ${e(item.tagName)}</span></summary>
         <div class="rl-notes" aria-live="polite">Loading notes…</div>
        </details>
      </div>
    </article>`;
    })
    .join('');
  return (
    html +
    (items.length > limit
      ? `<a class="rl-more" href="${e(url('roadmap', r.product, { ...Object.fromEntries(r.q), batch: limit / 20 + 1 }))}">Show ${Math.min(20, items.length - limit)} more · ${items.length - limit} remaining ${icon('down', 15)}</a>`
      : '')
  );
}
export function releasePage(data, products, r) {
  const rows = inventory(data, products);
  const publishedView = r.q.get('view') === 'published',
    history = r.q.get('view') === 'history';
  const upcoming = !publishedView && !history;
  const timeframe = deliveryTimeframe(data.asOf, r.q.get('window'));
  const result = selectReleases(rows, r.q, data.asOf, timeframe, upcoming);
  const count = upcoming
    ? num(result.milestones.length, 'milestone')
    : num(result.releases.length, 'release');
  const hint = upcoming
    ? 'Dates use milestone targets'
    : history
      ? 'Newest first · India time'
      : 'Latest matching version of each type';
  const body = upcoming
    ? targetList(result, r)
    : history
      ? timeline(result.releases, r)
      : published(result.rows, r.product, r.q);
  return `<section class="rl" id="release-view">${filters(r, rows, upcoming, timeframe)}
    <div class="rl-report"><strong aria-live="polite">${count}</strong><span>${hint}</span></div>
    ${!upcoming && !result.invalid ? gapFilter(result, r) : ''}
    ${moreData(result.rows)}
    ${result.invalid ? empty('Check the date range', 'Choose valid dates with the start before or on the end date.') : body || empty(upcoming ? 'No matching milestones' : 'No matching publications', 'Try a broader date range or reset the filters. Only published GitHub releases count toward history.')}
  </section>`;
}

function age(stats) {
  if (!stats.latest) return stats.missing ? 'Unavailable' : '—';
  return (
    dateLabel(stats.latest.date) +
    ' · ' +
    (stats.days === 0 ? 'today' : stats.days > 0 ? num(stats.days, 'day') + ' ago' : 'after snapshot')
  );
}
function distribution(stats) {
  const entries = Object.entries(stats.distribution).sort((a, b) => b[1] - a[1]);
  return `<div class="rl-dist"><div aria-hidden="true">${entries.map(([key, value]) => `<i class="rl-${key}" style="flex:${value}"></i>`).join('')}</div>
    <div>${entries.map(([key, value]) => `<span class="rl-${key}">${platforms[key]} <b>${value}</b></span>`).join('') || 'No publications in available data'}</div></div>`;
}
export function releaseOverview(data, products, route, timeframe) {
  const rows = inventory(data, products);
  if (!rows.length) return '';
  const all = releaseStats(rows, timeframe, data.asOf);
  const statsLabel = (s) => (s.missing ? 'Unavailable' : String(s.count) + (s.partial ? '+' : ''));
  const percent = (s) => (s.completion === null ? '—' : s.completion + '%' + (s.scopePartial ? '*' : ''));
  const count = rows.length;
  const rowHtml = rows
    .map((row) => {
      const s = releaseStats([row], timeframe, data.asOf);
      const field = (title, val, sub = '') =>
        `<div><small>${title}</small>${val}${sub ? `<small>${sub}</small>` : ''}</div>`;
      const tag = (r) =>
        r ? `<a href="${historyLink(route.product, row, r)}">${e(r.tagName)}</a>` : unset(row);
      return `<div class="rl-stat-row">
      <div><small>${e(boardNames(row))}</small><a href="${historyLink(route.product, row)}">${e(row.repo.split('/')[1])} ${icon('arrow', 13)}</a><small>${age(s)}</small></div>
      ${field('Stable', tag(s.stable))}${field('Pre-release', tag(s.pre))}
      ${field('Published', statsLabel(s), s.missing ? '' : s.frequency + ' / week')}
      ${field('Next target', s.next ? targetLink(s.next) : row.scopeMissing ? 'Unverified' : '—', s.next ? dateLabel(s.next.due) : '')}
      ${field('Scope closed', percent(s), s.total ? s.closed + ' of ' + s.total + ' items' : '')}
    </div>`;
    })
    .join('');
  const link = e(
    url('roadmap', route.product, { view: 'history', from: timeframe.from, to: timeframe.through }),
  );
  return `<section class="panel rl rl-summary" aria-label="Release activity">
    <header><h2>Release activity</h2><a href="${link}">${span(timeframe.from, timeframe.through, true)} ${icon('arrow', 14)}</a></header>
    <div class="rl-pulse"><div><strong>${statsLabel(all)}</strong><small>Publications</small></div>
       <div><strong>${all.missing ? '—' : all.frequency}</strong><small>Per week</small></div>
       <div><strong>${percent(all)}</strong><small>Version scope closed</small></div>${distribution(all)}</div>
    <div class="rl-recent"><span>Last publication · ${age(all)}</span>
      ${all.next ? `<span>Next target · ${targetLink(all.next)} · ${dateLabel(all.next.due)}</span>` : ''}</div>
    ${all.partial || all.scopePartial ? `<p class="rl-warning">Partial coverage. Counts reflect loaded releases and milestones. <a href="${e(url('roadmap', route.product, { view: 'published' }))}">Check coverage</a></p>` : ''}
    ${count > 3 ? `<details id="rl-breakdown"><summary>${icon('down', 16)} Versions and next targets · ${count} repositories</summary>${rowHtml}</details>` : rowHtml}
  </section>`;
}

function inline(text) {
  // Escape before emphasis. Never interpret HTML, images or external Markdown as markup.
  const emphasis = (part) =>
    e(part)
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`\n]+)`/g, '<code>$1</code>');
  let html = '',
    pos = 0;
  for (const match of text.matchAll(/!?\[([^\]\n]{1,240})\]\((https?:\/\/[^\s)]+)\)/g)) {
    html += emphasis(text.slice(pos, match.index));
    html += external(match[2], emphasis(match[1]));
    pos = match.index + match[0].length;
  }
  return html + emphasis(text.slice(pos));
}
export function notesHtml(item, boards) {
  const lines = (item.notes || '').split(/\r?\n/);
  const notes = lines
    .map((line) => {
      if (/^#{1,6} /.test(line)) return '<h4>' + inline(line.replace(/^#+ /, '')) + '</h4>';
      if (/^[*-] /.test(line)) return '<p class="rl-point">' + inline(line.slice(2)) + '</p>';
      return line.trim() ? '<p>' + inline(line) + '</p>' : '';
    })
    .join('');
  const work = linkedWork(boards, item, item.notes);
  return `<div>${notes || '<p>No notes published for this version.</p>'}
    ${item.truncated ? external(item.url, 'Continue on GitHub ' + icon('external', 12)) : ''}</div>
    <aside><h4>Linked work</h4>${work.map((i) => external(i.url, `<strong>${i.label} #${e(i.number)}</strong>${i.title ? `<span>${e(i.title)}</span>` : ''}`)).join('') || '<p>No completed issues or PR links found in this board or release.</p>'}</aside>`;
}

const cache = new Map();
let active;
export function hydrateReleases(data, products, r, rerender, opened) {
  active?.abort();
  for (const id of opened) {
    const item = document.getElementById(id);
    if (item) item.open = true;
  }
  const root = document.getElementById('release-view');
  if (!root) return;
  const toggle = root.querySelector('#rl-toggle');
  toggle.addEventListener('click', () =>
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true')),
  );
  const controller = (active = new AbortController());
  const records = inventory(data, products);
  const pending = new Map();
  async function page(row, number) {
    const board = row.boards[0];
    const kind = board.url.startsWith('https://github.com/orgs/') ? 'orgs' : 'users';
    const path =
      '/api/v1/owners/' + kind + '/' + board.owner + '/delivery/' + row.repo + '/releases/' + number;
    const key = path + ':' + data.repositories[row.repo]?.capturedAt;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.time < 180000) return hit.result;
    if (pending.has(key)) return pending.get(key);
    const request = fetchSnapshot(path, controller.signal)
      .then((result) => {
        if (result.repo !== row.repo || result.page !== number || !Array.isArray(result.releases))
          throw Error('Unexpected release data');
        if (cache.size >= 8) cache.delete(cache.keys().next().value);
        cache.set(key, { result, time: Date.now() });
        return result;
      })
      .finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  }
  async function load(details) {
    const content = details.querySelector('.rl-notes');
    if (!content || content.dataset.loaded) return;
    const row = records.find((x) => x.releases.some((item) => item.id === details.dataset.release));
    const item = row?.releases.find((x) => x.id === details.dataset.release);
    if (!item) return;
    content.textContent = 'Loading notes…';
    try {
      const source = await page(row, item.page);
      const record = source.releases.find(
        (x) => x.id === item.id && x.tagName === item.tagName && x.repo === item.repo,
      );
      if (!record) throw Error('Release no longer on page');
      content.innerHTML = notesHtml({ ...item, notes: record.notes }, row.boards);
      content.dataset.loaded = 'true';
    } catch {
      content.innerHTML =
        '<p>Notes temporarily unavailable. <button type="button" data-notes-retry>Retry</button></p>';
    }
  }
  root.addEventListener(
    'toggle',
    (ev) => {
      if (ev.target.open && ev.target.dataset.release) load(ev.target);
    },
    true,
  );
  root.addEventListener('click', async (ev) => {
    if (ev.target.closest('[data-notes-retry]')) return load(ev.target.closest('details'));
    const button = ev.target.closest('[data-older]');
    if (!button) return;
    const row = records.find((x) => x.repo === button.dataset.older);
    button.disabled = true;
    button.textContent = 'Loading ' + row.repo + '…';
    try {
      const source = await page(row, row.next);
      if (controller.signal.aborted) return;
      data.repositories[row.repo] = addPage(data.repositories[row.repo], source);
      rerender(true);
    } catch {
      button.textContent = 'Older history unavailable · Retry ' + row.repo;
      button.disabled = false;
    }
  });
}
