---
name: project-implementation
description: Implement application changes using the affected service contracts.
---

# Project Implementation

- Inspect source and register actual services/modules before code. [Service skills](../../.agents/skills/app-launchpad/references/services.md).
- Build the accepted vertical slice with shared domain/policy logic. [Build](../../.agents/skills/app-launchpad/references/build.md).
- Add applicable checks and instrumentation. [Testing](../../.agents/skills/app-launchpad/references/testing.md).
- Before opening the PR, update each affected service’s `SKILL.md` under `skills/` with the changed behavior and how to check it. For workflow-only changes, update the owning project skill. Link those edits in the PR. [Choose a skill](../README.md)
- Deliver the change through its issue and PR. [Delivery](../../.agents/skills/app-launchpad/references/github-release.md).
