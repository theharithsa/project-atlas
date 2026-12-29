import { day, iso, compare } from './model.js';

// Workflow names are repository conventions, not a GitHub type. Keep every run
// available under All workflows even if the default classifier misses its name.
export function isBuild(run) {
  const key = (
    run.name +
    ' ' +
    run.file
      .split('/')
      .pop()
      .replace(/\.ya?ml$/i, '')
  ).replace(/[_-]/g, ' ');
  return (
    !/\b(dependabot|milestones?|documentation|docs|issue types?|dependency graph|codeql|observability|security|changelog|intake|policy|triage)\b/i.test(
      key,
    ) &&
    /\b(ci|builds?|checks?|test[s]?|verify|verification|validate|validation|compile|assemble|foundation|pull requests?|integration|archive|package)\b/i.test(
      key,
    )
  );
}

export const outcome = (r) =>
  r.status !== 'completed'
    ? 'active'
    : r.result === 'success'
      ? 'passed'
      : ['failure', 'timed_out', 'startup_failure'].includes(r.result)
        ? 'failed'
        : 'other';

export function duration(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const n = Math.round(seconds),
    h = Math.floor(n / 3600),
    m = Math.floor((n % 3600) / 60),
    s = n % 60;
  if (h) return h + 'h ' + m + 'm' + (s ? ' ' + s + 's' : '');
  return (m ? m + 'm ' : '') + s + 's';
}

export function metrics(runs) {
  const result = { count: runs.length, passed: 0, failed: 0, active: 0, other: 0, cancelled: 0, skipped: 0 };
  const times = [],
    failed = [];
  for (const run of runs) {
    const state = outcome(run);
    result[state]++;
    if (['cancelled', 'skipped'].includes(run.result)) result[run.result]++;
    if (state === 'active' || !Number.isFinite(run.seconds)) continue;
    times.push(run.seconds);
    if (state === 'failed') failed.push(run.seconds);
  }
  times.sort((a, b) => a - b);
  const n = times.length,
    decided = result.passed + result.failed;
  const sum = (values) => values.reduce((n, v) => n + v, 0);
  return {
    ...result,
    timed: n,
    failedTimed: failed.length,
    rate: decided ? Math.round((1000 * result.passed) / decided) / 10 : null,
    total: n ? sum(times) : null,
    failedTime: failed.length || !result.failed ? sum(failed) : null,
    mean: n ? sum(times) / n : null,
    median: n ? (times[Math.floor((n - 1) / 2)] + times[Math.floor(n / 2)]) / 2 : null,
    p95: n ? times[Math.ceil(n * 0.95) - 1] : null,
    max: times.at(-1) ?? null,
  };
}

export function buildSeries(runs, range) {
  const dates = runs.map((r) => day(new Date(Date.parse(r.created) + 19800000).toISOString().slice(0, 10)));
  const end = day(range.through);
  const start = range.from === 'all' ? dates.reduce((a, b) => Math.min(a, b), end) : day(range.from);
  const size = Math.ceil((end - start + 1) / 32);
  const bins = Array.from({ length: Math.ceil((end - start + 1) / size) }, (_, i) => ({
    from: iso(start + i * size),
    through: iso(Math.min(end, start + (i + 1) * size - 1)),
    passed: 0,
    failed: 0,
    active: 0,
    other: 0,
    count: 0,
    runtime: { passed: 0, failed: 0, active: 0, other: 0, count: 0, timed: 0 },
  }));
  runs.forEach((run, i) => {
    const bin = bins[Math.floor((dates[i] - start) / size)];
    if (bin) {
      const state = outcome(run);
      bin[state]++;
      bin.count++;
      if (state !== 'active' && Number.isFinite(run.seconds)) {
        bin.runtime[state] += run.seconds;
        bin.runtime.count += run.seconds;
        bin.runtime.timed++;
      }
    }
  });
  return bins;
}

export function groupedRuns(runs, key) {
  const groups = new Map();
  for (const run of runs) {
    const name = key(run);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(run);
  }
  return [...groups]
    .map(([name, list]) => ({ name, ...metrics(list) }))
    .sort((a, b) => b.count - a.count || compare(a.name, b.name));
}

export function projectMetrics(products, entries) {
  return products
    .map((p) => {
      const slugs = new Set(p.repos.map((s) => s.toLowerCase()));
      const selected = entries.filter((s) => slugs.has(s.repo.toLowerCase()));
      const included = selected.filter((s) => s.runs);
      return {
        product: p,
        coverage: included.length,
        linked: selected.length,
        partial: selected.some((s) => s.partial || s.next || !s.runs),
        ...metrics(included.flatMap((s) => s.runs).filter(isBuild)),
      };
    })
    .sort((a, b) => b.count - a.count || compare(a.product.label, b.product.label));
}
