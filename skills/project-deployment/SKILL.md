---
name: project-deployment
description: Prepare, execute and verify authorized releases and rollback.
---

# Project Deployment

- Read the service operations context and release impact plan. [Service context](../../.agents/skills/app-launchpad/references/services.md).
- Resolve provider/environment/identity and authorization. [Boundaries](../../.agents/skills/app-launchpad/references/safety.md).
- Follow current-head checks, immutable delivery and rollback steps. [Release procedure](../../.agents/skills/app-launchpad/references/github-release.md).
- Record source/deployment/runtime states separately. [Evidence](../../.agents/skills/app-launchpad/references/evidence.md).

- For Atlas, rebuild the [Hosting inventory](../../scripts/site-files.mjs) from a clean, checked revision. Follow the [named deployment targets](../../docs/delivery.md). Verify the Hosting version, function revision, matching public assets, recovery status and anonymous feed independently.
- When Insights needs new feed fields, publish and check the named function before the site. Confirm the same public item's event dates in shared and owner feeds. After the site goes live, compare a fixed range on the custom domain with those events. Restore Hosting first if reverting both services.
- For overlapping dependency branches, confirm which commits the combined PR contains, then recheck each remaining PR against the latest main. Compare the final merge tree with the candidate and record the application version, previous Hosting version and function revision on the release issue before publishing.

Deploy `functions:project-atlas:atlasPublicFeed` individually for public changes. A codebase-wide deployment can activate the two-hour export. Follow the [operator runbook](../../docs/observability.md#operator-setup) for private IAM, dedicated secrets, checkpoint storage and scheduler activation. Verify the named scheduler and tenant separately. Pause only that job for recovery.

For v0.14.0, compare the live SDLC path with the default-branch profile. Inspect a fixed build window and the same project in Insights. Keep the public release independent of the separately verified log schedule.

Before deploying the worker, verify its secret bindings, the storage prefix condition, allowed checkpoint access and a denied unrelated key. Follow the [operator setup](../../docs/observability.md#operator-setup). Pause the schedule before changing cursor storage.

When testing a scheduled release with Run now, check that the worker processes only closed intervals. Verify the generation and last modification time on checkpoint reads and watch for repair counts before evaluating the next scheduled window.

Provision `atlas-feed` without project roles before deploying the public function. Deploy each target separately. Use an expiring inspector-only binding for the [optional worker check](../../docs/observability.md#coverage-and-deployment-checks). Remove it and the sample settings afterwards. Never assign project-wide invocation or impersonation for verification.

For [v0.15.0](https://github.com/theharithsa/project-atlas/issues/66), deploy the private release reader first. Check its invocation policy, signed-out denial and workload access. Compare the public feed and release page with GitHub before switching Hosting. Record the reader, feed and Hosting revisions separately. [Activation and rollback](../../docs/delivery.md#release-reader-activation)
