import { compare, portfolioInventory } from './model.js';
import { insightPeriod } from './insight-model.js';
import { fetchSnapshot } from './portfolio.js';
import { e, empty, url } from './ui.js';
import { flowPage } from './sdlc.js';
import { buildPage, jobDetails, projectBuilds } from './builds.js';

const cache = new Map();
const save = (path, value) => {
  cache.delete(path);
  if (cache.size >= 100) cache.delete(cache.keys().next().value);
  cache.set(path, { at: Date.now(), value });
};
const cached = (path) => {
  const hit = cache.get(path);
  return hit && Date.now() - hit.at < (path.endsWith('/') ? 300000 : 60000) ? hit.value : null;
};
let active;
export function stopDelivery() {
  active?.abort();
  active = null;
}
export const buildSummary = (r) => r.page === 'insights' && r.q.get('view') === 'builds';
export const deliveryRoot = '<div id="delivery" class="delivery"></div>';

function endpoint(products, repo) {
  const board = products.find((p) => p.repos.some((s) => s.toLowerCase() === repo.toLowerCase()));
  const kind = board.url.startsWith('https://github.com/orgs/') ? 'orgs' : 'users';
  return '/api/v1/owners/' + kind + '/' + board.owner + '/delivery/' + repo + '/';
}

export function deliveryChange(r, id, value) {
  const extra = Object.fromEntries(r.q);
  delete extra.product;
  delete extra.batch;
  if (id === 'flow-repo') return url('sdlc', r.product, { repo: value });
  if (id === 'build-repo') {
    extra.repo = value;
    delete extra.workflow;
    delete extra.branch;
  }
  if (id === 'build-workflow') extra.workflow = value;
  if (id === 'build-branch') extra.branch = value;
  if (id === 'build-chart') extra.chart = value;
  if (id === 'build-status') extra.status = value;
  return url(r.page, r.product, extra);
}

export function hydrateDelivery(data, products, r) {
  stopDelivery();
  const root = document.getElementById('delivery');
  if (!root) return;
  const repos = portfolioInventory(products).repositories.sort(compare);
  if (!repos.length) {
    root.innerHTML = empty('No linked repositories', 'Add a public issue or pull request to the selected board.');
    return;
  }
  const requested = r.q.get('repo')?.toLowerCase();
  const repo = requested ? repos.find((s) => s.toLowerCase() === requested) : r.page === 'sdlc' ? repos[0] : null;
  if (requested && !repo) {
    root.innerHTML =
      empty('Repository unavailable', 'This repository is outside the selected boards.') +
      `<a class="text-link" href="${e(url(r.page, r.product))}">Clear selection</a>`;
    return;
  }
  active = new AbortController();
  const { signal } = active;
  const read = async (path) => {
    const hit = cached(path);
    if (hit) return hit;
    const value = await fetchSnapshot(path, signal);
    signal.throwIfAborted();
    save(path, value);
    return value;
  };
  if (r.page === 'sdlc') {
    const path = endpoint(products, repo) + 'flow';
    const draw = (flow, loading) => {
      if (signal.aborted) return;
      const focus = root.contains(document.activeElement) ? document.activeElement.id : null;
      root.innerHTML = flowPage(data, products, r, repos, repo, flow, loading);
      if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
    };
    if (cached(path)) draw(cached(path), false);
    else {
      draw(null, true);
      read(path).then(
        (flow) => draw(flow, false),
        () => draw(null, false),
      );
    }
    return;
  }
  const range = insightPeriod(data.asOf, r.q.get('window'), r.q.get('from'), r.q.get('to'));
  if (range.error) {
    root.innerHTML = empty('Custom timeframe unavailable', range.error);
    return;
  }
  if (r.q.get('window') === 'all') range.from = 'all';
  const entries = (repo ? [repo] : repos).map((name) => {
    const path = endpoint(products, name) + 'runs/' + range.from + '/' + range.through + '/';
    return { repo: name, path, ...(cached(path) || { next: 1 }) };
  });

  const draw = (loading) => {
    if (signal.aborted) return;
    const focus = root.contains(document.activeElement) ? document.activeElement.id : null;
    const expanded = [...root.querySelectorAll('.run-row[open]')].map((el) => el.dataset.run);
    root.innerHTML = buildSummary(r)
      ? projectBuilds(r, products, entries, loading, range)
      : buildPage(r, repos, repo, range, entries, loading);
    for (const el of root.querySelectorAll('.run-row')) if (expanded.includes(el.dataset.run)) el.open = true;
    if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
  };
  let loading = false;
  async function load(list, rounds) {
    if (loading || signal.aborted) return;
    if (!list.length) {
      draw(false);
      return;
    }
    loading = true;
    draw(true);
    root.setAttribute('aria-busy', 'true');
    const queue = list.values();
    async function worker() {
      for (const entry of queue) {
        if (signal.aborted) return;
        const rows = new Map((entry.runs || []).map((a) => [a.id, a]));
        entry.error = false;
        try {
          for (let i = 0; i < rounds && entry.next; i++) {
            const result = await fetchSnapshot(entry.path + entry.next, signal);
            signal.throwIfAborted();
            if (result.repo.toLowerCase() !== entry.repo.toLowerCase()) throw new Error('Unexpected repository');
            for (const row of result.runs) rows.set(row.id, { ...row, repo: entry.repo });
            entry.checkedAt ||= result.checkedAt;
            entry.total = result.total;
            entry.next = result.next;
            entry.partial ||= result.partial;
            entry.runs = [...rows.values()];
            if (!entry.next) entry.partial = result.partial || rows.size !== result.total;
            save(entry.path, { ...entry });
            if (result.partial && !result.runs.length) break;
          }
        } catch {
          if (!signal.aborted) entry.error = true;
        }
        draw(true);
      }
    }
    await Promise.all(Array.from({ length: Math.min(list.length, 3) }, worker));
    loading = false;
    root.removeAttribute('aria-busy');
    draw(false);
  }
  root.addEventListener(
    'click',
    (ev) => {
      if (ev.target.closest('[data-older]'))
        load(
          entries.filter((x) => x.next),
          4,
        );
      if (ev.target.closest('[data-retry-builds]'))
        load(
          entries.filter((x) => x.error),
          1,
        );
    },
    { signal },
  );
  root.addEventListener(
    'toggle',
    async (ev) => {
      const el = ev.target;
      if (!el.open || !el.matches('.run-row')) return;
      const target = el.querySelector('[data-job-list]');
      const run = { id: el.dataset.run, repo: el.dataset.repo };
      try {
        const result = await read(endpoint(products, run.repo) + 'jobs/' + run.id);
        target.innerHTML = jobDetails(result, run);
      } catch (error) {
        const retry = error.retryAfter
          ? ' Retry after ' +
            new Date(Date.now() + error.retryAfter * 1000).toLocaleTimeString('en-GB', {
              timeZone: 'Asia/Kolkata',
            }) +
            ' IST.'
          : '';
        target.textContent =
          'Job details temporarily unavailable.' + retry + ' Open the run on GitHub for details.';
      }
    },
    { capture: true, signal },
  );
  load(
    entries.filter((x) => !x.runs),
    repo || range.days <= 14 ? 6 : 3,
  );
}
