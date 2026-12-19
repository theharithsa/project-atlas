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
- For overlapping dependency branches, confirm which commits the combined PR contains, then recheck each remaining PR against the latest main. Compare the final merge tree with the candidate and record the application version, previous Hosting version and function revision on the release issue before publishing.
