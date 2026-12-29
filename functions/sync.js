import { coverage, verifyInspector } from './sync-checks.js';
import { checkpointStore } from './sync-storage.js';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { detailRoute, githubClient, inspectRun, scopeFrom, SyncError } from './sync-github.js';
import { checkpoints, logWriter, runSync } from './sync-export.js';

// Bind each secret by name on its function. Global secret parameters would
// require both credentials even when deploying the public feed in isolation.
const github = 'ATLAS_GITHUB_PAT';
const dynatrace = 'ATLAS_DYNATRACE_TOKEN';
const common = { region: 'us-east1', memory: '512MiB', minInstances: 0, maxInstances: 1 };
const account = (name) => name + '@' + (process.env.GCLOUD_PROJECT || 'local-preview') + '.iam.gserviceaccount.com';

export const atlasGitHubSync = onSchedule(
  {
    ...common,
    serviceAccount: account('atlas-sync'),
    schedule: '0 */2 * * *',
    timeZone: 'UTC',
    timeoutSeconds: 540,
    concurrency: 1,
    retryCount: 2,
    minBackoffSeconds: 300,
    maxBackoffSeconds: 900,
    secrets: [github, dynatrace],
  },
  async (event) => {
    let stats;
    try {
      const tenant = process.env.ATLAS_DYNATRACE_ENVIRONMENT_ID;
      const store = checkpointStore(process.env.GCLOUD_PROJECT);
      const isolated = await store.verifyIsolation();
      stats = await runSync({
        onInventory: async (repos) => {
          const counts = coverage(repos, process.env.ATLAS_SYNC_BASELINE);
          try {
            const inspection = await verifyInspector(repos, process.env);
            if (inspection) console.info('atlas.github.inspection', inspection);
          } catch (error) {
            // An optional inspector smoke check must never interrupt delivery.
            console.warn('atlas.github.inspection', error instanceof SyncError ? error.code : 'probe_failed');
          }
          return { isolated, ...counts };
        },
        scheduleTime: event.scheduleTime,
        scope: scopeFrom(process.env),
        client: githubClient(process.env[github]),
        write: logWriter(tenant, process.env[dynatrace]),
        claim: checkpoints(store, tenant),
      });
    } catch (error) {
      // The scheduler wrapper logs thrown messages. Keep provider errors private.
      throw new Error(error instanceof SyncError ? error.code : 'sync_setup');
    }
    if (stats.unavailable || stats.failed || stats.missing) console.warn('atlas.github.sync', stats);
    else console.info('atlas.github.sync', stats);
    if (stats.failed || stats.behind) throw new Error('sync_incomplete');
  },
);

export async function detailsHandler(
  req,
  res,
  env = process.env,
  clientFactory = () => githubClient(process.env[github], { limit: 16, deadline: Date.now() + 35000 }),
) {
  res.set('Cache-Control', 'private, no-store').set('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') return res.set('Allow', 'GET').status(405).end();
  try {
    const route = detailRoute(req.path, scopeFrom(env));
    if (!route || Object.keys(req.query).length) return res.status(404).end();
    return res.json(await inspectRun(clientFactory(), route));
  } catch (error) {
    if (error instanceof SyncError && error.status === 404) return res.status(404).end();
    return res.set('Retry-After', '60').status(503).json({ error: 'details_unavailable' });
  }
}

export const atlasGitHubDetails = onRequest(
  {
    ...common,
    serviceAccount: account('atlas-inspect'),
    invoker: 'private',
    timeoutSeconds: 60,
    concurrency: 3,
    secrets: [github],
  },
  (req, res) => detailsHandler(req, res),
);
