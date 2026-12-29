---
name: service-portfolio-feed
description: Maintain the anonymous public GitHub collector, portfolio cache and Firebase HTTPS function.
---

# Portfolio feed

The product owner is theharithsa. The shared owner lists live in [config/owners.json](../../config/owners.json). `functions/owner-settings.js` validates and caches the published settings. `functions/discovery.js` owns the paginated directory and ten-minute membership cache. `functions/github.js` owns board and repository visibility and URL checks, flat pagination, native field extraction, milestones and release tags. `functions/feed.js` shares cache entries and in-flight refresh work. `functions/owner-feed.js` validates single-owner paths and bounds concurrent reads and per-owner caches. `functions/index.js` exposes GET and HEAD, controls CDN cache lifetime and bounds the public error response. The browser and the local preview share the [portfolio contract](../../docs/api.md).

Construct upstream paths from the tracked GitHub owner, confirmed project number and verified public repository evidence. Drop restricted and unrecognized content and retain the original capture timestamp on the client during a full outage. Use synthetic data for request, privacy and pagination tests. The deployed service uses Node.js 22 in us-east1 with zero minimum and two maximum instances. It performs anonymous reads and stores no durable application data.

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
