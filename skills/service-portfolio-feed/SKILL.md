---
name: service-portfolio-feed
description: Maintain public portfolio collection, authenticated build inspection and scheduled GitHub delivery logs.
---

# Portfolio feed

The product owner is theharithsa. The shared owner lists live in [config/owners.json](../../config/owners.json). `functions/owner-settings.js` validates and caches the published settings. `functions/discovery.js` owns the paginated directory and ten-minute membership cache. `functions/github.js` owns board and repository visibility and URL checks, flat pagination, native field extraction, milestones and release tags. `functions/feed.js` shares cache entries and in-flight refresh work. `functions/owner-feed.js` validates single-owner paths and bounds concurrent reads and per-owner caches. `functions/index.js` exposes GET and HEAD, controls CDN cache lifetime and bounds the public error response. The browser and the local preview share the [portfolio contract](../../docs/api.md).

Construct upstream paths from the tracked GitHub owner, confirmed project number and verified public repository evidence. Drop restricted and unrecognized content and retain the original capture timestamp on the client during a full outage. Use synthetic data for request, privacy and pagination tests. The public function uses Node.js 22 in us-east1 with zero minimum and two maximum instances. It performs signed-out reads, optionally invokes the private release reader with workload identity, and stores no durable application data.

Run `npm ci --prefix functions --engine-strict --ignore-scripts` and `npm test`. Check live coverage when GitHub changes its public presentation. For recovery, redeploy the last known compatible function and lockfile from a checked tag. [Operations](../../docs/delivery.md) · [Continuation](continuation.md)

When updating `firebase-functions`, inspect the generated HTTPS endpoint locally and compare the region, public invocation, memory, timeout and instance limits with the delivery configuration. Test method rejection and retry responses without credentials before considering deployment.

The activity collector aggregates public default-branch commits for verified repositories and indexed public commits for a developer login. Retain partial counts and the original check time when upstream coverage is incomplete. [Activity contract](../../docs/api.md#read-public-commit-activity)

Annual history in `functions/history.js` verifies board membership, pinned repository revisions, search pagination and exact profile day counts. Retain coverage and retry intervals when a year cannot be completed in a single read. [Calendar-year API](../../docs/api.md#calendar-year-history)

The lifetime collector in `functions/lifetime.js` uses a validated public account creation date and cached annual contribution calendars. Preserve bounded batches, creation-day clipping and coverage counts. [Lifetime contract](../../docs/api.md#lifetime-profile-contributions)

Run the install under the configured Node 22 runtime, then `npm audit --prefix functions --omit=dev`. Keep the database compatibility override only while the newer transitive pair requires a later runtime. Before lifting it, verify a strict clean install, anonymous request tests, the dependency audit and a live shared and owner feed after an authorized deployment.

After an SDK deployment, verify the active function revision separately from the Hosting release. Compare the anonymous portfolio and typed owner endpoints on the custom domain. Check the public issue state against GitHub and record source coverage before closing the release issue.

For [repository insights](../../docs/handbook.md#compare-repositories), extract `createdAt` and `closedAt` from verified public issue and PR events. GitHub’s `issueCreatedAt` and `issueClosedAt` are also used for PRs. Check the native Created and Closed fallback fields. Never substitute project membership, edit or snapshot times. Keep open closures null. Count merged PRs by their closure date and state, without any per-item requests. [Portfolio contract](../../docs/api.md)

## Delivery evidence

Use [delivery routes](../../functions/delivery.js) inside the existing owner rewrite. Validate public repository membership before serving cached results. Keep explicit empty searches separate from parser failures. Project allowlisted branch, deployment, run and job data only. Treat repository profiles as plain-text guidance. Preserve batch, response, time and concurrency limits. [Verification](../../docs/testing.md#delivery-and-builds)

## Scheduled collection and build inspection

Keep [operator scope](../../docs/observability.md) independent of dashboard settings. Bind the PAT only to the restricted sync, inspector and optional release reader functions. Bind the ingest token only to the worker. Public job recovery needs a public board match, a fixed workload-identity path and two visibility checks. Retain the anonymous route and retry response when recovery is unavailable. Never forward raw provider responses.

Test the five streams, repository snapshot, incomplete pages, pending runs, bounded retries and cursor advancement with `node --test tests/sync.test.mjs`. Check that only fully accepted batches advance progress. Keep names and payloads out of checkpoint documents. Separate a successful dry run from tenant verification.

Bind secrets by name on each private function. Firebase resolves codebase-wide secret parameters before applying function filters. Verify a public-only dry run without either secret, plus both private endpoint manifests, before changing bindings.

Use the dedicated `atlas-sync/v1/` prefix in the existing Firebase Storage bucket. Check the generation of each read before replacing a checkpoint. A precondition failure must never overwrite another invocation’s lease.

For manual dispatch, cap the scheduled time at the worker clock before rounding to an even UTC hour. Keep the original time for late retries. Verify that checkpoint repair retains pending IDs and only reopens streams with premature boundaries.

Use a dedicated `atlas-feed` runtime with no secret bindings in both recovery modes. Keep discovery independent of the optional coverage baseline. A new repository must never offset a missing fingerprint. Check the storage denial before leasing and restrict inspector verification to short-lived, inventory-matched samples. [Operator checks](../../docs/observability.md#coverage-and-deployment-checks)

For [release discovery](../../docs/release-discovery.md), keep notes out of the board summary and require public membership before serving cached pages. Use the GitHub flag for class and an explicit publisher assertion for stage. Preserve closed milestones, distinct source failures, conditional validation and retry limits. Never bind the worker token to the feed. Only the isolated reader may supply an authenticated publication page.

During a directory quota pause, reuse recent discovery addresses for the configured owner and type. Revalidate every board signed out and require an open, public board with the original owner and number. Show partial coverage, expire the address list after an hour, and use the signed-out index for cold shared candidates only. Fail closed when candidate verification fails. Test a board becoming private during the pause.

Keep [release recovery](../../docs/release-discovery.md#optional-private-reader) off until activated through the rollout gates. Recheck public identity on both sides of authenticated reads, including 304. Never pass private fields, provider response bodies or a GitHub token through the feed. Keep directory recovery signed out. Limit the cold web-index fallback to shared settings, label partial coverage and verify every discovered board.

For the production release reader, verify the effective revision, secret binding and reader-specific invoker grant. Confirm a successful invocation from the public feed in runtime logs. A successful browser response alone can also come from the anonymous fallback.
