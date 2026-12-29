---
name: project-observability
description: Maintain Dynatrace runtime and development lifecycle instrumentation.
---

# Project Observability

- Read the actual service identity, initialization and recovery paths. [Service context](../../.agents/skills/app-launchpad/references/services.md).
- Apply Dynatrace RUM, OTel, durable events and SDLC contracts. [Signal contract](../../.agents/skills/app-launchpad/references/observability.md).
- Verify each applicable signal at the authorized destination. [Evidence authority](../../.agents/skills/app-launchpad/references/evidence.md).

For Atlas, follow the [delivery log contract](../../docs/observability.md). Use a fixed environment and named secrets. Keep private repository metadata within the authorized destination. Check account coverage, missing streams, accepted batches and searchable records separately. Deduplicate by `event.id`. A log receipt alone establishes neither a production deployment nor searchable telemetry.

Scope the GitHub log worker to the named checkpoint database. A database denial is a failed collection. Do not report it as zero delivery activity. Check the source window and tenant records independently.
