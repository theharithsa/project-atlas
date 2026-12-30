# Portfolio feed continuation

The three runtime JavaScript files, package manifest and lockfile in the import matched the deployed function source archive. The verified provider revision was `atlaspublicfeed-00003-zuq`; the corresponding imported source is `f37b0e9e8b568f49c3295ae497beac3c1e161cda`. A signed-out public request returned all five configured projects and eight repositories during publication.

Version 0.2.0 discovers board membership from the two anonymous owner directories and discovers repositories from verified public board items. A directory refresh can introduce an empty board. A later board read can remove a closed or private one before the directory cache expires. Exercise pagination, membership changes and source outages when modifying discovery. [Discovery issue](https://github.com/theharithsa/project-atlas/issues/5) When changing field mapping, add an offline regression and inspect Data sources with a live smoke request. No Dynatrace tenant or application instrumentation is configured for this baseline. [API](../../docs/api.md) · [Import issue and checks](https://github.com/theharithsa/project-atlas/issues/1)

The 0.3.0 collector reads the public owner file every five minutes on demand. A valid empty file can remove all owners. Test replacing the owner list, retaining a last-known list only within the documented window, and accepting canonical GitHub login casing. Keep closure timestamps nullable and source-derived. [Owner settings](https://github.com/theharithsa/project-atlas/issues/7) · [Issue history](https://github.com/theharithsa/project-atlas/issues/8)

The 0.4.0 personal routes accept a single validated user or organization login. Personal collectors isolate membership and release caches, enforce a finite refresh budget, and reserve remaining REST quota for the shared feed. Check successful empty owners, partial coverage, coalescing, quota and a real owner outside shared settings. [API](../../docs/api.md#select-a-personal-owner)

Version 0.5.0 adds per-repository activity aggregates and a separately bounded developer search. Exercise completed, capped and unavailable GitHub reads, date rollover, single-owner coverage and duplicate hashes. [Contract](../../docs/api.md#read-public-commit-activity)

Version 0.6.0 adds annual activity routes. Exercise disjoint search partitions, concurrent cache reads, source outages, profile tooltip validation and prior-year completion. Check the selected range against public GitHub sources. [History issue](https://github.com/theharithsa/project-atlas/issues/15)

For the lifetime summary, verify every account year, including years with no contributions. Exercise cold partial reads, missing profiles, retries and the New Year transition. [Lifetime issue](https://github.com/theharithsa/project-atlas/issues/17)

The v0.12.0 lock refresh uses websocket-driver 0.8.3 and @firebase/database-compat 2.1.7 with @firebase/database 1.1.5 to support Node 22. Reassess the override on the next SDK or runtime update. The v1 API, shared owners and collector behavior are unchanged.

[Firebase Functions 7.4.1](https://github.com/theharithsa/project-atlas/pull/45) passed a strict Node 22 install. The generated v2 endpoint still declares public invocation, us-east1, 512 MiB, a 100-second timeout and zero to two instances. Recheck the actual deployed revision on the next authorized release.

For [v0.12.1](https://github.com/theharithsa/project-atlas/issues/51), the strict locked Node 22 install and both production dependency audits passed. Keep the existing runtime and database compatibility override. Confirm the active revision, the response to an unexpected query and the rejection of a write during rollout.

[Repository insights](https://github.com/theharithsa/project-atlas/issues/53) adds public item creation and PR closure instants. On the next collector change, compare issue and PR dates with GitHub, especially a PR merged before it was added to a project. Exercise an open PR with stale closure data, missing dates and both fallback columns. Check updated shared and personal feeds before verifying the new web version.

[Delivery views](https://github.com/theharithsa/project-atlas/issues/55) · Compare a dated public Actions search with the API by run ID. Exercise missing workflow data, a private or removed repository, abbreviated durations, an interrupted page, an empty search, a missing environment status and a rerun. Recheck the optional repository profile after the default branch changes. [Walkthrough](../../docs/testing.md#delivery-and-builds)

[Issue #57](https://github.com/theharithsa/project-atlas/issues/57) adds `atlasGitHubSync` and `atlasGitHubDetails` to the existing codebase. Deployment and acceptance remain independent of the public route. Check the runtime PAT against the expected account and organization inventory, verify IAM denial, then compare a scheduled delivery receipt with a tenant query. Preserve per-stream state and event IDs across retries. [Operator runbook](../../docs/observability.md)

The v0.14.0 public rollout targets only `atlasPublicFeed` and Hosting. Check the new SDLC, runs and jobs routes on the custom domain. Keep the export activation and query evidence on [#57](https://github.com/theharithsa/project-atlas/issues/57).

For [#57](https://github.com/theharithsa/project-atlas/issues/57), verify the checkpoint prefix and IAM condition. Test a denied unrelated key and a successful worker write. Confirm a full 204 receipt separately from the tenant query.

For #57, test manual dispatch and delayed retries with a fixed clock. The [recovery procedure](../../docs/observability.md#verification-and-recovery) explains how to check previously premature windows without clearing checkpoints.

For [#57](https://github.com/theharithsa/project-atlas/issues/57), inspect the actual feed identity and compare approved IDs with the worker inventory. Record the aggregate missing count separately from stream failures. Confirm a successful in-scope checkpoint, an outside 403, private inspection, projection denial and expiry of the temporary invoker binding. [Procedure](../../docs/observability.md#coverage-and-deployment-checks)

For [#61](https://github.com/theharithsa/project-atlas/issues/61), compare public pre-release-only, stable-only and empty histories against GitHub. Run `node --test tests/releases-api.test.mjs tests/delivery.test.mjs`. The [architecture](../../docs/release-discovery.md) describes older entries, stale windows and the private boundary. Release requires separate review.

For [release discovery](https://github.com/theharithsa/project-atlas/issues/61), include a ten-minute directory refresh under anonymous rate limiting. Check the warning, expiry, account type and revocation test in `functions/test/discovery.test.js`. Fresh public board reads are required even if release summaries remain cached.

For [#61](https://github.com/theharithsa/project-atlas/issues/61), check the reader-specific secret binding and the feed’s lack of bindings. Test an inaccessible directory and a repository that changes visibility mid-read. Compare the [reader activation gates](../../docs/delivery.md#release-reader-activation) with actual IAM after authorized deployment. A local transport test cannot establish cloud invocation policy.

Use [the v0.15.0 release record](https://github.com/theharithsa/project-atlas/issues/66) for the previous and current revisions. Recheck actual unauthenticated denial, restricted requests and a public repository with pre-releases. Preserve independent operator function revisions.
