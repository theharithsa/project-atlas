# GitHub delivery logs

## Version 1 contract

Two server-side functions extend the Atlas feed codebase in us-east1. `atlasGitHubSync` runs at minute zero of every second UTC hour. `atlasGitHubDetails` is an IAM-only, read-only HTTPS function. Neither accepts outbound hosts, repository lists, secret values or tenant selectors from callers. The browser never holds an API token. Shared owner settings and visitors’ personal portfolios do not grant collection access.

The worker takes inventory from the authenticated account’s owned repositories and explicitly approved organizations, including public, private, forked and archived repositories visible to that token. Collection is independent of GitHub Projects. Results can be incomplete when organization access, SSO or repository permissions exclude resources. Compare the inventory with the owner’s expected coverage before enabling the schedule.

### Restricted inspection

Use a Google identity token with the private function URL as audience. Grant invocation only to approved operators and the Atlas service identity. Use GET with an exact path and no query. There is no Firebase Hosting rewrite to this function.

| Path | Result |
| --- | --- |
| `/v1/repos/{owner}/{repo}/runs/{id}` | Run identity, timing, conclusion, current attempt, jobs, steps and artifact sizes for an approved repository |
| `/v1/public/{owner}/{repo}/jobs/{id}` | Existing public job projection for a verified public repository, with a second visibility and identity check before returning results |

GitHub URLs are constructed server-side. Unknown, disallowed and restricted public requests return 404. Unsupported methods return 405. Missing configuration, exhausted capacity and invalid provider data return bounded 503 responses. No write operations are supported. Public recovery runs only after the existing board membership check and a quota-limited or forbidden anonymous job request. Recovery allows up to 24 attempts per warm feed instance per hour. It uses Google workload identity and cannot select the restricted route. The public invocation receives no PAT or Dynatrace secrets.

## What goes to Dynatrace

Every record uses `service.name = project-atlas`, `log.source = github.delivery` and `atlas.schema = 1`. It includes repository name, ID, visibility class, source time, a hashed event ID and a source event type in `atlas.event_type`. Dynatrace can discard the reserved `event.type` attribute. Ingestion time is distinct from `github.source_time` so delayed records stay searchable. Filter or group on the source time when reporting on delivery dates.

| Event suffix after `github.` | Evidence |
| --- | --- |
| `collection.unavailable` | A 404 prevented reading a stream. Retry at the next window without advancing its cursor. |
| `repository.snapshot` | Inventory, fork and archive state, push time and combined issue and PR count |
| `issue.snapshot`, `pull_request.snapshot`, `review` | Updated state, number, closure and merge times, available review and change counts, commit IDs |
| `commit` | Default-branch commit SHA, parent count and committer time |
| `release` | Published release ID, version-shaped tag if available and prerelease flag |
| `deployment`, `deployment.status` | ID, commit, coarse environment, production flag and reported result |
| `run` | Workflow, run and attempt IDs, trigger, outcome, start delay on the first attempt, elapsed time to last update and artifact totals when complete |
| `job`, `step`, `artifact` | Run linkage, stable IDs or step numbers, result and measured duration, artifact byte count and expiry |

The allowlist omits actor identities, email, issue and PR text, arbitrary refs, commit messages, source, runner output, filenames, download links, binaries and raw API responses. Private repository names and commit IDs are sensitive even without content. Limit access and retention in the destination and restrict access to platform request logs, which can include the inspection path. The collector does not infer a deployment from a build result. Parallel job durations overlap. Do not add them to estimate wall time.

### Delivery and limits

The first collection covers the preceding two-hour window ending at the last completed even UTC hour. A manual invocation may receive the next scheduled time. The worker caps that time at its start and honors earlier scheduled times on delayed retries. Each stream then advances from its own last accepted boundary, up to one day per invocation. Intervals include the lower bound and exclude the upper bound. The collector revisits pending builds and recent reruns within the newest 100 runs. It checks unfinished deployments for up to seven days. If a repository has issues disabled and the issues endpoint is unavailable, it lists pull requests directly. It samples updated work and current build state. Polling can miss intermediate edits, late pushes with old committer times, older reruns, resources deleted between polls and items hidden by access changes. There is no initial historical backfill.

Each invocation uses at most three concurrent repository collectors, 3,200 GitHub requests and an eight-minute GitHub deadline. A request has a 12-second timeout. Reads reserve API capacity and stop on throttling. Pages hold up to 100 entries. The worker splits dense run windows at the 1,000-run search ceiling. Excessively dense or incomplete results fail the stream. Other bounds include 20 pages for ordinary lists, 30 for releases, 5 each for jobs and artifacts and 50 attempts for rerun history. Check `atlas.github.sync` counts for failures, lag and unavailable streams. A completed invocation with unavailable sources has partial coverage. Address access, budget or density errors before retrying. Other successful streams can advance.

The worker sends JSON arrays up to 100 events and 350 KB to the fixed [Dynatrace log ingestion API](https://docs.dynatrace.com/latest/reference/api-environment-v2/logs/logs-ingest-post). Only HTTP 204 counts as complete acceptance. HTTP 200 indicates partial acceptance. A transport error, 429 or 5xx allows up to two short retries. A failed batch holds the repository’s cursors. Scheduler retries an incomplete invocation twice with backoff. The worker uses storage generation preconditions to claim and commit a checkpoint. Concurrent or stale writes fail without replacing the latest checkpoint. Expiring ten-minute leases prevent concurrent writes. A lost acknowledgement or state write can produce duplicates. Deduplicate by `event.id` before counting events.

## Operator setup

1. Confirm the approved tenant, visibility, account, organizations, runtime identities and data retention outside public source. Keep `config/owners.json` independent. Use the project-specific, ignored `functions/.env.<project-id>` only for non-secret settings. Set `ATLAS_SYNC_ACCOUNT` to the account login, `ATLAS_SYNC_ORGS` to comma-separated approved organization logins and `ATLAS_DYNATRACE_ENVIRONMENT_ID` to the eight-character environment ID. Leave `ATLAS_PUBLIC_JOB_RECOVERY=false` until the inspector passes access checks. There is no caller-supplied URL.
2. Use a dedicated GitHub credential with read access to metadata, Actions, contents, deployments, issues and pull requests. Verify the authenticated account and compare public and restricted inventory per owner. A [fine-grained PAT](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) has one resource owner. An account token can see public organization repositories while missing private ones. Report any difference as partial coverage, including repositories hidden by the selected credential. Never expand token privileges implicitly. Prefer a dedicated Dynatrace platform token with `openpipeline:logs:ingest` or a classic token with `logs.ingest`. The writer uses Bearer for platform tokens and Api-Token for classic credentials. An approved shared token needs coordinated rotation across its consumers. Set each through [Firebase Secret Manager](https://firebase.google.com/docs/functions/config-env#secret-manager) using masked prompts. Never pass values as command arguments.

```sh
firebase functions:secrets:set ATLAS_GITHUB_PAT --project "$PROJECT_ID"
firebase functions:secrets:set ATLAS_DYNATRACE_TOKEN --project "$PROJECT_ID"
```

3. Create dedicated runtime accounts `atlas-feed`, `atlas-inspect` and `atlas-sync` in that project. The public feed always runs as `atlas-feed` and needs no project roles. Grant Secret Accessor per secret. The inspector and worker need the PAT. Only the worker needs the ingestion token. Keep the public feed identity separate and verify it cannot access either secret. Confirm Cloud Scheduler is available and that the project’s `PROJECT_ID.firebasestorage.app` bucket has uniform bucket-level access and public access prevention. Confirm Firebase client rules deny the `atlas-sync/v1/` prefix. Leave other rules and application data unchanged.

   Give the worker the object permissions `storage.objects.get`, `storage.objects.create` and `storage.objects.delete` for conditional replacements only. Limit the binding to the bucket with the IAM condition `resource.name.startsWith("projects/_/buckets/PROJECT_ID.firebasestorage.app/objects/atlas-sync/v1/")`. Replace `PROJECT_ID` with the approved project. Do not grant bucket listing or project-wide database access. Verify an allowed checkpoint read and a denied request for an unrelated sentinel key. Each hashed object contains stream boundaries, a lease expiration and pending numeric IDs. It contains no repository names, tokens or raw records.
4. After release approval, deploy the inspector first. Allow only trusted operator identities to invoke it through Cloud Run IAM. Verify that unauthenticated calls are denied. Verify a public run, a restricted run from an approved identity and a denied public projection for that restricted run. Only enable job recovery after reviewing the IAM boundary. Invoker access covers the entire service, so the trusted Atlas identity must be dedicated and its request builder fixed to the public projection. Keep `atlas-feed` free of secret access. For optional recovery, restrict invocation to the public projection using a path condition on the inspector service, set `ATLAS_PUBLIC_JOB_RECOVERY=true` and redeploy the named feed. Keep recovery off when a dedicated identity is unavailable.
5. Deploying the [scheduled function](https://firebase.google.com/docs/functions/schedule-functions) starts automatic collection. Check activation separately. Do not deploy the whole Firebase project or function group as part of an ordinary web release.

```sh
firebase deploy --project "$PROJECT_ID" --only functions:project-atlas:atlasGitHubDetails
# After access checks and approval to start ingestion
firebase deploy --project "$PROJECT_ID" --only functions:project-atlas:atlasGitHubSync
```

### Coverage and deployment checks

Compare the repository IDs from an independent, authorized owner inventory with what the worker credential sees. To detect missing repositories on each run, set `ATLAS_SYNC_BASELINE` in the worker deployment configuration to comma-separated lowercase fingerprints of the expected numeric repository IDs. For each ID, use the first 16 hexadecimal characters of SHA-256 over its decimal representation. Keep these identifiers private. This optional baseline supports 1,000 distinct fingerprints. It never grants access or filters new discoveries. The worker warns on a nonzero `missing` count and continues collecting the visible repositories. Review transfers and deletions before replacing the baseline. An empty baseline disables the comparison.

The worker checks its own storage boundary before acquiring a lease. It requests only the generation of a random nonexistent key under `atlas-sync-deny/` in the same bucket. A 403 followed by successful checkpoint operations provides evidence of isolation. A visible object or a 404 stops collection with `storage_scope`. Repair the bucket policy before retrying. Each invocation adds one metadata request.

To verify a deployment without a local operator identity token, use a time-limited test from the existing worker. Obtain approval for the scoped invocation and use a Cloud Run invoker binding on the inspector service for `atlas-sync` with a matching expiry. Keep the public feed out of this grant.

1. Select completed public and restricted runs from the approved inventory. In the private worker configuration, set `ATLAS_VERIFY_PUBLIC` and `ATLAS_VERIFY_RESTRICTED` to the respective numeric `repositoryId:runId` pairs. Set `ATLAS_VERIFY_UNTIL` to an ISO UTC timestamp within one hour. Omit these settings in normal deployments.
2. Deploy only the worker and invoke the existing Scheduler job once. The worker requests a Google identity token for the fixed inspector audience. It checks an out-of-scope denial, both operator details, a public projection and denial of the restricted projection. This adds five inspector requests and up to 80 GitHub requests per active test invocation. Paths in protected infrastructure logs can contain repository names.
3. Confirm `atlas.github.inspection` reports both job counts and `restrictedProjectionDenied`. A failed test emits a bounded warning independently of the export. Verify anonymous denial separately. Remove the temporary binding and test settings after verification and confirm normal delivery. The test expires automatically.

## Verification and recovery

Verify the function revisions, scheduler target, UTC cadence, secret version bindings and caller restrictions. Compare a completed run with GitHub. Confirm accepted, failed and behind counts independently from tenant visibility. In the approved environment, use a short query window and match a specific source run ID or event ID. This example avoids printing names or content.

```dql
fetch logs, from: -4h
| filter service.name == "project-atlas" and log.source == "github.delivery"
| dedup event.id
| summarize {records = count(), repositories = countDistinct(github.repository.id)}, by: {atlas.event_type, github.visibility}
```

Compare the repository snapshot boundary in `github.source_time` with its ingestion time. A stored boundary later than its own Cloud Storage write time indicates a premature checkpoint. The worker counts those repositories in `repaired` and reopens affected streams from ten minutes before the write, bounded by the original start. This covers the nine-minute execution limit. Pending IDs survive recovery. Some events can repeat with the same IDs during catch-up. A same-window invocation after repair should report zero new records. Verify both visibility classes and a second scheduled window. Check for missing streams, duplicate keys and unexpectedly high volumes. Budget for 12 scheduled windows daily, private storage reads, writes and retained object versions per repository, Secret Manager, function duration, network egress and ingested bytes. Busy workflows with many steps dominate volume. Track actual costs before increasing limits.

To stop collection, pause the specific Atlas Cloud Scheduler job and confirm no active invocation remains. Disable recovery and redeploy only the public feed, then remove its invoker grant if needed. Rotate compromised credentials at the provider and replace their secret versions. Redeploy only affected functions. Preserve checkpoints for rollback. Restore only a revision using the same checkpoint storage. If migrating an active installation, pause the job and migrate its cursors first to avoid gaps. Confirm catch-up after resuming. Keep raw error bodies, restricted repository details, credentials and tenant identifiers out of tickets and PRs. [Deployment](delivery.md) · [Checks](testing.md)

The optional [public release reader](release-discovery.md#optional-private-reader) uses the GitHub secret independently of the inspector and scheduler. It has its own IAM invocation policy and cannot export telemetry or access the ingest token. Do not grant the dashboard runtime access to the inspector to enable release reads.
