---
name: project-observability
description: Maintain Dynatrace runtime and development lifecycle instrumentation.
---

# Project Observability

- Read the actual service identity, initialization and recovery paths. [Service context](../../.agents/skills/app-launchpad/references/services.md).
- Apply Dynatrace RUM, OTel, durable events and SDLC contracts. [Signal contract](../../.agents/skills/app-launchpad/references/observability.md).
- Verify each applicable signal at the authorized destination. [Evidence authority](../../.agents/skills/app-launchpad/references/evidence.md).

For Atlas, follow the [delivery log contract](../../docs/observability.md). Use a fixed environment and named secrets. Keep private repository metadata within the authorized destination. Check account coverage, missing streams, accepted batches and searchable records separately. Deduplicate by `event.id`. A log receipt alone establishes neither a production deployment nor searchable telemetry.

Use Bearer authentication for platform tokens and Api-Token for classic tokens. Query `atlas.event_type` because the ingest service may filter the reserved event type. Separate setup probes from actual delivery events. Treat partial ingestion as a failure and retain the previous cursor.

Compare repository snapshot source times with ingestion times after a manual run. Record the worker’s `repaired` count and verify deduplicated coverage in the next complete window. [Window recovery](../../docs/observability.md#verification-and-recovery)

Read `expected`, `missing` and `isolated` from the worker receipt independently of `accepted` and `failed`. Verify optional inspector results in their separate receipt. Keep repository fingerprints, sample IDs and provider response bodies out of public evidence.
