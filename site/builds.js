import { e, icon, external, url, productMark, selectPicker, empty } from './ui.js';
import { buildSeries, duration, groupedRuns, isBuild, metrics, outcome, projectMetrics } from './build-model.js';
import { fmt, span } from './model.js';

const number = (n) => n.toLocaleString('en-GB');
const percent = (n) => (n === null ? '—' : n + '%');
const checked = (value) =>
  new Date(value).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
const states = ['passed', 'failed', 'active', 'other'];
const label = { passed: 'Passed', failed: 'Failed', active: 'Active', other: 'Other' };
const key = (run) => run.file || run.name;
const workflow = (run) => 'file:' + run.repo + '/' + key(run);
const repoUrl = (r) => 'https://github.com/' + r.repo + '/actions/runs/' + r.id;
const dateParams = (r) => ({ window: r.q.get('window'), from: r.q.get('from'), to: r.q.get('to') });
const change = (r, params) => url('builds', r.product, { ...Object.fromEntries(r.q), batch: null, ...params });
function stack(row, peak = row.count) {
  return states.map((s) => `<i class="${s}" style="--n:${(100 * row[s]) / (peak || 1)}%"></i>`).join('');
}
function coverage(entries, loading, range) {
  const available = entries.filter((x) => x.runs);
  const missing = entries.filter((x) => x.error);
  const incomplete = entries.some((x) => x.partial || x.next || !x.runs);
  const more = entries.some((x) => x.next && !x.error);
  const oldest = available.map((s) => s.checkedAt).sort()[0];
  const message = loading
    ? 'Reading GitHub Actions…'
    : incomplete
      ? 'Partial coverage · counts reflect loaded runs'
      : 'All available pages checked';
  const expected = available.reduce((n, s) => n + (s.total ?? s.runs.length), 0);
  const count = available.reduce((n, s) => n + s.runs.length, 0);
  return `<div class="coverage-line"><span role="status">${range.from === 'all' ? 'All available history' : range.from === range.through ? range.from : span(range.from, range.through, true)} · ${message} · ${available.length}/${entries.length} repositories · ${number(count)}${expected > count ? ' of ' + number(expected) : ''} workflow runs${oldest ? ' · Checked ' + checked(oldest) + ' IST' : ''}</span>
    ${!loading && more ? '<button type="button" data-older>Load older runs</button>' : ''}
    ${!loading && missing.length ? '<button type="button" data-retry-builds>Retry missing</button>' : ''}
    ${missing.length ? `<span>Unavailable · ${missing.map((x) => e(x.repo)).join(', ')}</span>` : ''}
    ${!loading && entries.some((x) => x.partial && !x.next) ? '<span>Some records could not be reconciled. Choose a shorter period.</span>' : ''}</div>`;
}
export function projectBuilds(r, products, entries, loading, range) {
  const rows = projectMetrics(products, entries);
  const runs = entries.flatMap((x) => x.runs || []).filter(isBuild);
  const peak = Math.max(1, ...rows.map((x) => x.count));
  const href = (product) => e(url('builds', product, { repo: r.q.get('repo'), ...dateParams(r) }));
  return `<section class="panel project-builds">
    <div class="delivery-head"><h2>Builds by project</h2><a class="text-link" href="${href(r.product)}">Explore builds ${icon('arrow', 16)}</a></div>
    ${coverage(entries, loading, range)}
    <div class="build-project-row column-names"><span>Project</span><span>Builds</span><span>Passed</span><span>Failed</span><span>Failed time</span></div>
    ${rows
      .map(
        (
          row,
        ) => `<a class="build-project-row" href="${href(row.product.key)}"><span>${productMark(row.product, true)}<b>${e(row.product.label)}${!row.linked ? ' · No repository' : row.partial ? ' · Partial' : ''}</b></span>
       <span><span class="row-track">${stack(row, peak)}</span>${row.coverage ? number(row.count) : '—'}</span>
       <span>${row.coverage ? row.passed : '—'}</span><span>${row.coverage ? row.failed : '—'}</span><span>${row.coverage ? (row.failedTimed < row.failed && row.failedTimed ? '≥ ' : '') + duration(row.failedTime) : '—'}</span></a>`,
      )
      .join('')}
    <div class="delivery-note">${entries.some((a) => a.runs) ? number(runs.length) + ' unique CI and build runs. ' : ''}Shared repositories count once per project. Based on run creation dates, independent of the issue measure.</div></section>`;
}

function trend(runs, range, r) {
  const time = r.q.get('chart') === 'runtime';
  const bins = buildSeries(runs, range);
  const peak = Math.max(1, ...bins.map((x) => (time ? x.runtime.count : x.count)));
  const ticks = new Set([0, Math.floor(bins.length / 2), bins.length - 1]);
  return `<section class="panel build-plot"><div class="delivery-head">${selectPicker(
    'build-chart',
    'Build trend',
    [
      ['volume', 'Run volume'],
      ['runtime', 'Runtime'],
    ],
    time ? 'runtime' : 'volume',
    { leading: 'clock' },
  )}
    <div class="build-key">${states.map((s) => `<span><i class="${s}"></i>${label[s]}</span>`).join('')}</div></div>
    <div class="volume"><div class="scale"><span>${time ? duration(peak) : peak}</span><span>0</span></div>
    <div class="columns">${bins
      .map((row, i) => {
        const date =
          row.from === row.through
            ? fmt(row.from, { month: 'short', day: 'numeric', year: 'numeric' })
            : span(row.from, row.through, true);
        const description = time
          ? date +
            ' · ' +
            duration(row.runtime.count) +
            ' total · ' +
            duration(row.runtime.failed) +
            ' failed · ' +
            row.runtime.timed +
            ' of ' +
            row.count +
            ' timed'
          : date +
            ' · ' +
            row.count +
            ' runs · ' +
            row.passed +
            ' passed · ' +
            row.failed +
            ' failed · ' +
            row.active +
            ' active · ' +
            row.other +
            ' other';
        return `<div tabindex="0" role="img" aria-label="${description}" class="volume-bin ${i < bins.length / 3 ? 'start' : i >= (bins.length * 2) / 3 ? 'end' : ''}">${stack(time ? row.runtime : row, peak)}
       <span class="bar-tip">${description}</span></div>`;
      })
      .join('')}</div></div>
    <div class="volume-dates">${[...ticks].map((i) => '<span>' + fmt(bins[i].from, { month: 'short', day: 'numeric', year: '2-digit' }) + '</span>').join('')}</div></section>`;
}
function tiles(m) {
  const timing = m.timed + ' of ' + (m.count - m.active) + ' completed runs timed';
  const cards = [
    ['Runs', number(m.count), m.active + ' active · ' + m.other + ' other'],
    ['Pass rate', percent(m.rate), m.passed + ' passed · ' + m.failed + ' failed'],
    ['Total runtime', duration(m.total), timing],
    ['Failed runtime', duration(m.failedTime), m.failedTimed + ' of ' + m.failed + ' failures timed'],
    ['Mean runtime', duration(m.mean), 'Median · ' + duration(m.median)],
    ['95th percentile', duration(m.p95), 'Slowest · ' + duration(m.max)],
  ];
  return `<section class="panel build-tiles">${cards.map(([title, value, caption]) => `<div><span>${title}</span><strong>${value}</strong><small>${caption}</small></div>`).join('')}</section>`;
}
function ranking(runs, repo, r) {
  const groups = groupedRuns(runs, repo ? workflow : (a) => a.repo);
  const peak = groups[0]?.count;
  const names = new Map(runs.map((run) => [workflow(run), run.name]));
  return `<section class="panel build-rank"><div class="delivery-head"><h2>${repo ? 'Workflows' : 'Repositories'}</h2><small>Runs / failed</small></div><div>
    ${groups.map((row) => `<a href="${e(change(r, repo ? { workflow: row.name } : { repo: row.name }))}"><b>${e(repo ? names.get(row.name) : row.name)}</b><span>${row.count} / ${row.failed}</span><span class="row-track">${stack(row, peak)}</span></a>`).join('')}
    </div></section>`;
}

function runLog(runs, r) {
  const batchSize = 15;
  const page = Math.max(
    1,
    Math.min(Math.ceil(runs.length / batchSize), Number.parseInt(r.q.get('batch'), 10) || 1),
  );
  const at = (page - 1) * batchSize;
  const button = (name, offset) =>
    `<a class="text-link" href="${e(change(r, { batch: page + offset }))}">${name}</a>`;
  return `<section class="panel run-log"><div class="delivery-head"><h2>Workflow runs</h2>
    <small>${at + 1}–${Math.min(runs.length, at + batchSize)} of ${number(runs.length)}</small>
    ${page > 1 ? button('Previous', -1) : ''}${at + batchSize < runs.length ? button('Next', 1) : ''}</div>
    ${runs
      .slice(at, at + batchSize)
      .map(
        (run) => `<details class="run-row" data-run="${run.id}" data-repo="${e(run.repo)}">
      <summary><span class="run-badge ${outcome(run)}">${e(run.result.replaceAll('_', ' '))}</span>
        <span class="run-name"><b>${e(run.title || run.name)}</b><small>${e(run.repo)} · ${e(run.name)} #${run.number ?? '—'}</small></span>
        <span>${e(run.branch || '—')}<small>${e(run.event || 'Trigger unavailable')}</small></span>
        <span>${checked(run.created)}<small>Created · IST</small></span>
        <strong>${duration(run.seconds)}</strong>${icon('down', 16)}</summary>
      <div class="run-jobs"><div class="delivery-head">${external(repoUrl(run), 'Run on GitHub ' + icon('external', 14), 'text-link')}
        <a class="text-link" href="${e(url('sdlc', r.product, { repo: run.repo }))}">Repository SDLC ${icon('arrow', 14)}</a></div>
        <div data-job-list>Loading jobs…</div></div>
    </details>`,
      )
      .join('')}</section>`;
}
export function jobDetails(result, run) {
  const elapsed = (job) =>
    job.started && job.ended ? duration(Math.max(0, Date.parse(job.ended) - Date.parse(job.started)) / 1000) : '—';
  return (
    (result.jobs
      .map(
        (job) => `<details><summary><b>${e(job.name)}</b> <span>${e(job.state)} · ${elapsed(job)}</span></summary>
    <p>Attempt ${e(job.attempt)} · ${e(job.sha)} · ${job.started ? checked(job.started) + ' → ' + (job.ended ? checked(job.ended) + ' IST' : 'In progress') : 'Start unavailable'} · ${external(repoUrl(run) + '/job/' + job.id, 'View job', 'text-link')}</p>
    ${job.steps.map((step) => `<div class="job-step"><span>${e(step.name)}</span><span>${e(step.state)} · ${elapsed(step)}</span></div>`).join('')}</details>`,
      )
      .join('') || '<p>No jobs reported for this run.</p>') +
    (result.total > result.jobs.length ? '<p>Additional jobs on GitHub.</p>' : '')
  );
}
export function buildPage(r, repos, repo, range, entries, loading) {
  const all = entries.flatMap((x) => x.runs || []).sort((a, b) => b.created.localeCompare(a.created));
  const selected = r.q.get('workflow') || 'ci',
    status = r.q.get('status') || 'all';
  const workflows = new Map(
    all.map((run) => [workflow(run), repos.length > 1 && !repo ? run.repo + ' · ' + run.name : run.name]),
  );
  if (selected.startsWith('file:') && !workflows.has(selected)) workflows.set(selected, selected.slice(5));
  const types = [['ci', 'CI & builds'], ['all', 'All workflows'], ...workflows];
  const outcomes = [
    ['all', 'All outcomes'],
    ...states.map((s) => [s, label[s]]),
    ['cancelled', 'Cancelled'],
    ['skipped', 'Skipped'],
  ];
  const branch = r.q.get('branch') || '';
  const branches = [...new Set([...all.map((a) => a.branch), branch].filter(Boolean))].sort();
  const runs = all.filter(
    (a) =>
      (!branch || a.branch === branch) &&
      (selected === 'ci' ? isBuild(a) : selected === 'all' || selected === workflow(a)) &&
      (status === 'all' || status === outcome(a) || status === a.result),
  );
  const m = metrics(runs);
  return `<div class="build-tools">
    ${selectPicker('build-repo', 'Repository', [['', 'All repos'], ...repos.map((s) => [s, s])], repo || '', { leading: 'repo', caption: true })}
    ${selectPicker('build-workflow', 'Workflow', types, selected, { leading: 'hammer', caption: true })}
    ${selectPicker('build-branch', 'Branch', [['', 'All branches'], ...branches.map((s) => [s, s])], branch, { leading: 'road', caption: true })}
    ${selectPicker('build-status', 'Outcome', outcomes, status, { leading: 'filter', caption: true })}
    ${repo ? `<a class="text-link" href="${e(url('sdlc', r.product, { repo }))}">SDLC ${icon('arrow', 16)}</a>` : ''}</div>
    ${coverage(entries, loading, range)}
    ${
      !runs.length
        ? empty(
            loading
              ? 'Reading build history…'
              : entries.every((a) => !a.runs)
                ? 'Build data unavailable'
                : 'No matching runs loaded',
            'Choose All workflows, change the dates or check GitHub Actions.',
          )
        : tiles(m) +
          `<div class="build-charts">${trend(runs, range, r)}${ranking(runs, repo || repos.length === 1, r)}</div>`
    }
    <details class="build-definition"><summary>Counting rules · ${m.cancelled} cancelled · ${m.skipped} skipped</summary>
    <p>CI &amp; builds matches workflow names and files for build, test and verification tasks. All workflows includes deployment, administrative and unclassified automation. Each run ID counts once, including retries. Select a run for its latest jobs and steps.</p>
    <p>Created in India time. Pass rate uses passed and failed runs only. Failures include timeouts and startup failures. Runtime sums GitHub’s reported durations, including overlapping runs. Failed runtime sums only failed runs. It does not measure downtime or billed minutes. Missing durations are excluded. Other includes skipped and cancelled runs.</p></details>
    ${runs.length ? runLog(runs, r) : ''}`;
}
