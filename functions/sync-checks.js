import { check, id, SyncError } from './sync-github.js';
import { digest } from './sync-records.js';
import { workloadToken } from './sync-public.js';

// A coverage baseline is an independent set, never a list of allowed targets.
// A newly discovered repository cannot hide the disappearance of an old one.
export function coverage(repos, baseline = '') {
  if (!baseline) return {};
  const expected = new Set(baseline.split(','));
  check(expected.size <= 1000 && [...expected].every((hash) => /^[a-f0-9]{16}$/.test(hash)), 'coverage_config');
  const total = expected.size;
  for (const repo of repos) expected.delete(digest(String(repo.id)).slice(0, 16));
  return { expected: total, missing: expected.size };
}

// Optional post-deploy smoke test. Numeric samples must match this invocation's
// verified inventory. Never take a URL, header or request path from a caller.
export async function verifyInspector(repos, env, { clock = Date.now, token = workloadToken, send = fetch } = {}) {
  if (!env.ATLAS_VERIFY_UNTIL) return;
  const deadline = Date.parse(env.ATLAS_VERIFY_UNTIL);
  const now = clock();
  if (deadline <= now) return;
  const project = env.GCLOUD_PROJECT;
  check(deadline - now <= 3600000 && /^[a-z][a-z0-9-]{4,29}$/.test(project || ''), 'probe_config');
  function sample(value, isPublic) {
    const match = /^([1-9]\d{0,14}):([1-9]\d{0,14})$/.exec(value || '');
    check(match, 'probe_config');
    const repo = repos.find((r) => r.id === Number(match[1]) && r.public === isPublic);
    check(repo, 'probe_inventory');
    return { repo: repo.repo, run: Number(match[2]) };
  }
  const visible = sample(env.ATLAS_VERIFY_PUBLIC, true);
  const restricted = sample(env.ATLAS_VERIFY_RESTRICTED, false);
  const audience = 'https://us-east1-' + project + '.cloudfunctions.net/atlasGitHubDetails';
  const bearer = await token(audience);
  check(bearer, 'probe_identity');
  async function get({ repo, run }, projection, expected) {
    const path = projection ? '/v1/public/' + repo + '/jobs/' + run : '/v1/repos/' + repo + '/runs/' + run;
    const response = await send(audience + path, {
      headers: { Authorization: 'Bearer ' + bearer },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (expected !== 200 || response.status !== 200) {
      await response.body?.cancel();
      if (response.status !== expected) throw new SyncError('probe_status', response.status);
      return;
    }
    check(response.headers.get('cache-control')?.includes('no-store'), 'probe_cache');
    const result = await response.json();
    check(
      Array.isArray(result.jobs) && result.jobs.every((j) => id(Number(j.id)) && Array.isArray(j.steps)),
      'probe_jobs',
    );
    if (projection) {
      check(result.total === result.jobs.length && !('run' in result) && !('artifacts' in result), 'probe_projection');
    } else {
      check(result.run?.id === run && Array.isArray(result.artifacts), 'probe_run');
    }
    return result.jobs.length;
  }
  // The invalid owner is rejected before any GitHub request.
  await get({ repo: 'atlas_invalid/sentinel', run: 1 }, false, 404);
  const publicJobs = await get(visible, false, 200);
  check((await get(visible, true, 200)) === publicJobs, 'probe_projection');
  await get(restricted, true, 404);
  const privateJobs = await get(restricted, false, 200);
  return { publicJobs, privateJobs, restrictedProjectionDenied: true };
}
