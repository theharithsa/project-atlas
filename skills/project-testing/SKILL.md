---
name: project-testing
description: Select and run meaningful project and service tests.
---

# Project Testing

- Read the service prerequisites and real test commands. [Service context](../../.agents/skills/app-launchpad/references/services.md).
- Choose unit/API/integration/browser/telemetry/release coverage for risk. [Test contract](../../.agents/skills/app-launchpad/references/testing.md).
- Record actual revision, execution, results and safe artifacts. [Evidence](../../.agents/skills/app-launchpad/references/evidence.md).
- Run `sh scripts/check.sh` for the integrated repository and application checks. [Local tooling](../../docs/testing.md).

For #57, exercise replacement of an expected repository by a new one, explicit storage denial versus a missing object, expired inspection checks, changed visibility, cross-owner denial and restricted projection rejection. Compare the [live operator checks](../../docs/observability.md#coverage-and-deployment-checks) with the test results.

Recheck [release API coverage](../../docs/testing.md) with stable, pre-release and draft fixtures, identity drift, 304 reuse, cooldown and malformed data. Compare the public projection with a signed-out repository view.

Run `node --test tests/releases.test.mjs` and follow the [release guide](../../docs/handbook.md#follow-a-release) for each release UI change. Exercise a shared repository, a pre-release-only board, unknown stages, missing dates, empty versus unavailable pages, linked notes and narrow layouts. Record live and synthetic results separately.

Run `node --test tests/catalog.test.mjs` before changing the authenticated public-release path. Check the PAT boundary, owner scope, draft filtering, private transitions, anonymous recovery, conditional reads and cold discovery. Keep live API evidence separate from IAM invocation evidence.
