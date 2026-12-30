# Service inventory

| Service | Owner | Entry and boundary | Maintainer notes |
| --- | --- | --- | --- |
| Dashboard web | theharithsa | Dashboard, static guide and 404 in `site/` and built Astryx controls and Phosphor icons from `scripts/build.mjs`; workspace with repository SDLC paths, build analytics and repository insights, responsive sprint inspection, linked release milestones and publications, interactive board terrain, timeframed delivery metrics, linked views and public activity | [Skill](../skills/service-dashboard-web/SKILL.md) · [Continuation](../skills/service-dashboard-web/continuation.md) |
| Portfolio feed | theharithsa | Firebase functions in `functions/` with a [separately authorized scheduled export and private inspector](observability.md), shared users and organizations in [config/owners.json](../config/owners.json), anonymous portfolio with public workflow, job, branch and deployment evidence, source issue and PR creation and closure dates, repository history, developer commit search and public profile calendar reads from account creation with bounded in-memory caches | [Skill](../skills/service-portfolio-feed/SKILL.md) · [Continuation](../skills/service-portfolio-feed/continuation.md) |
| Repository tooling | theharithsa | Local and CI checks, service registration, event-scoped intake, public file staging and opt-in branch rules | [Skill](../skills/service-foundation-tooling/SKILL.md) · [Continuation](../skills/service-foundation-tooling/continuation.md) |

React and React DOM render controls at build time. The [build](../scripts/build.mjs) includes local font notices and the [Astryx license](../licenses/astryx.txt). The [staging step](../scripts/stage-hosting.mjs) uses the same [public inventory](../scripts/site-files.mjs) as preview. Only the feed uses the Firebase Functions SDK.

The local preview in `scripts/serve.mjs` serves the same web files and imports the collector directly. The optional `scripts/snapshot.py` tool is for a maintainer comparing the authenticated GitHub view. Its output may include private planning data and stays in the ignored `local-archive/` directory. It is outside Hosting, repository releases and the public feed.

The service catalog is the machine-readable ownership record. Update the matching skill and continuation with material changes. [Catalog](../skills/catalog.json) · [API](api.md) · [Operations](delivery.md)

The portfolio feed owns the anonymous [release collection and milestone reconciliation contract](release-discovery.md), including access checks, bounded response pages and the optional metadata convention.

The dashboard web service owns the [release views, public matching rules and activity metrics](release-discovery.md#dashboard-reconciliation). The existing Hosting allowlist and delivery route carry these changes. No new service, authenticated runtime or telemetry destination is required.

The existing portfolio feed codebase includes an optional [IAM-only release reader](release-discovery.md#optional-private-reader) with a fixed GitHub scope, its own invocation policy and no browser route. See [activation](delivery.md#release-reader-activation).
