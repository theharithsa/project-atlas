import { GoogleAuth } from 'google-auth-library';
import { check, detailRoute, scopeFrom } from './sync-github.js';

// Keep visitor traffic from exhausting the worker’s GitHub allowance.
// This per-instance guard complements the inspector's per-request cap.
let identity;
const attempts = [];
export async function workloadToken(audience) {
  const client = await (identity ??= new GoogleAuth()).getIdTokenClient(audience);
  return client.idTokenProvider.fetchIdToken(audience);
}

// The caller has checked public board membership. Construct a single private
// service URL from trusted project config. Never proxy arbitrary paths or headers.
export async function recoverPublicJobs(
  repo,
  run,
  { env = process.env, token = workloadToken, send = fetch } = {},
) {
  const project = env.GCLOUD_PROJECT;
  check(
    env.ATLAS_PUBLIC_JOB_RECOVERY === 'true' &&
      typeof project === 'string' &&
      /^[a-z][a-z0-9-]{4,29}$/.test(project),
    'recovery_config',
  );
  const path = '/v1/public/' + repo + '/jobs/' + run;
  const route = detailRoute(path, scopeFrom(env));
  check(route?.publicOnly && route.repo === repo && String(route.runId) === run, 'recovery_scope');
  const now = Date.now();
  while (attempts.length && attempts[0] <= now - 3600000) attempts.shift();
  check(attempts.length < 24, 'recovery_budget');
  attempts.push(now);
  const audience = 'https://us-east1-' + project + '.cloudfunctions.net/atlasGitHubDetails';
  const response = await send(audience + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + (await token(audience)) },
  });
  check(response.ok, 'recovery_status');
  const { jobs, total } = await response.json();
  check(Array.isArray(jobs) && jobs.length <= 500 && jobs.length === total, 'recovery_shape');
  const timing = (row) => ({ name: row.name, state: row.state, started: row.started, ended: row.ended });
  return {
    total,
    jobs: jobs
      .slice(0, 100)
      .map((job) => ({
        ...timing(job),
        id: job.id,
        attempt: job.attempt,
        sha: job.sha,
        steps: job.steps.slice(0, 100).map(timing),
      })),
  };
}
