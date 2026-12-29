import { randomUUID } from 'node:crypto';
import { check, id, inventory, SyncError, wait } from './sync-github.js';
import { digest, inventoryLog, streams, unavailableLog } from './sync-records.js';

const interval = 2 * 60 * 60 * 1000;
const day = 12 * interval;
const maxBytes = 350000;

// Validate and group the complete payload before making the first request.
// A timeout can hide an accepted batch. Consumers deduplicate by event.id.
function batches(logs) {
  const seen = new Set(),
    output = [];
  let chunk = [],
    size = 2;
  for (const log of logs) {
    const key = log['event.id'];
    check(typeof key === 'string' && /^[a-f0-9]{64}$/.test(key), 'invalid_event');
    if (seen.has(key)) continue;
    seen.add(key);
    const line = JSON.stringify(log),
      bytes = Buffer.byteLength(line) + 1;
    check(bytes < 16000, 'oversize_event');
    if (chunk.length === 100 || size + bytes > maxBytes) {
      output.push('[' + chunk.join(',') + ']');
      chunk = [];
      size = 2;
    }
    chunk.push(line);
    size += bytes;
  }
  if (chunk.length) output.push('[' + chunk.join(',') + ']');
  return { output, count: seen.size };
}

export function logWriter(tenant, token, { send = fetch, sleep = wait, deadline = Date.now() + 490000 } = {}) {
  check(
    typeof tenant === 'string' && /^[a-z0-9]{8}$/.test(tenant) && typeof token === 'string' && /^\S+$/.test(token),
    'ingest_config',
  );
  const url = 'https://' + tenant + '.live.dynatrace.com/api/v2/logs/ingest';
  let stopped = false;
  async function post(body) {
    for (let attempt = 0; attempt < 3; attempt++) {
      check(!stopped && Date.now() < deadline, 'ingest_budget');
      let delay = 500 * 2 ** attempt;
      try {
        const res = await send(url, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(12000),
          headers: { Authorization: 'Api-Token ' + token, 'Content-Type': 'application/json' },
          body,
        });
        if (res.status === 204) return;
        await res.body?.cancel();
        const retry = res.status === 429 || res.status >= 500;
        if (!retry || attempt === 2) {
          stopped = true;
          throw new SyncError(res.status === 200 ? 'ingest_partial' : 'ingest_http', res.status);
        }
        const after = res.headers.get('retry-after');
        if (after)
          delay = Math.max(delay, /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now());
        if (!Number.isFinite(delay) || delay > 10000) {
          stopped = true;
          throw new SyncError('ingest_throttled');
        }
      } catch (error) {
        if (error instanceof SyncError) throw error;
        if (attempt === 2) {
          stopped = true;
          throw new SyncError('ingest_transport');
        }
      }
      await sleep(delay);
    }
  }
  return async (logs) => {
    const { output, count } = batches(logs);
    for (const body of output) await post(body);
    return count;
  };
}

// Transaction callbacks can be replayed, so external calls happen outside
// transactions. Persist the first lower bound even when the first send fails.
export function checkpoints(db, tenant, clock = Date.now) {
  return async (repo, end) => {
    const ref = db.collection('atlasSyncState').doc(digest('v1:' + tenant + ':' + repo.id));
    const lease = randomUUID();
    const state = await db.runTransaction(async (tx) => {
      const doc = (await tx.get(ref)).data() ?? { start: end - interval, streams: {} };
      check(!doc.lease || doc.expires <= clock(), 'sync_busy');
      check(Number.isSafeInteger(doc.start) && doc.start % 1000 === 0 && doc.streams, 'sync_state');
      const data = { start: doc.start, streams: doc.streams };
      tx.set(ref, { ...data, lease, expires: clock() + 600000 });
      return data;
    });
    return {
      state,
      finish: (next) =>
        db.runTransaction(async (tx) => {
          check((await tx.get(ref)).data()?.lease === lease, 'lease_lost');
          tx.set(ref, { start: state.start, streams: next });
        }),
    };
  };
}

export async function runSync({ client, scope, claim, write, scheduleTime, collectors = streams }) {
  const end = Math.floor(Date.parse(scheduleTime) / interval) * interval;
  check(Number.isSafeInteger(end) && end > interval, 'sync_time');
  const repos = await inventory(client, scope);
  const stats = { repositories: repos.length, accepted: 0, unavailable: 0, failed: 0, behind: 0, errors: {} };
  function failure(err, source) {
    const code = err instanceof SyncError ? err.code : 'unexpected';
    const key = source + '.' + code + (err instanceof SyncError && err.status ? '.' + err.status : '');
    stats.errors[key] = (stats.errors[key] || 0) + 1;
    stats.failed++;
  }
  async function syncOne(repo) {
    const { state, finish } = await claim(repo, end);
    const next = { ...state.streams };
    const logs = [];
    if ((next.inventory?.end || 0) < end) {
      logs.push(inventoryLog(repo, end));
      next.inventory = { end };
    }
    for (const [name, collect] of Object.entries(collectors)) {
      const { end: start = state.start, pending = [] } = state.streams[name] ?? {};
      if (start >= end) continue;
      if (state.streams[name]?.unavailableAt >= end) {
        stats.unavailable++;
        continue;
      }
      try {
        check(
          Number.isSafeInteger(start) && start % 1000 === 0 && Array.isArray(pending) && pending.every(id),
          'sync_state',
        );
        const until = Math.min(start + day, end);
        const result = await collect(client, repo, start, until, pending);
        const carry = result.pending ?? [];
        check(carry.length <= 5000 && carry.every(id) && result.logs.length <= 30000, 'stream_limit');
        logs.push(...result.logs);
        next[name] = { end: until, pending: carry };
        if (until < end) stats.behind++;
      } catch (err) {
        // Missing sources do not establish an empty interval. Keep the last
        // cursor, surface the gap, and re-probe on the next scheduled window.
        if (err instanceof SyncError && err.status === 404) {
          logs.push(unavailableLog(repo, name, end));
          next[name] = { end: start, pending, unavailableAt: end };
          stats.unavailable++;
        } else failure(err, name);
      }
    }
    // A failed or partial batch leaves every cursor in this repository intact.
    let committed = state.streams;
    try {
      const accepted = logs.length ? await write(logs) : 0;
      stats.accepted += accepted;
      committed = next;
    } finally {
      await finish(committed);
    }
  }
  let index = 0;
  async function worker() {
    while (index < repos.length) {
      try {
        await syncOne(repos[index++]);
      } catch (err) {
        failure(err, 'repository');
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  return stats;
}
