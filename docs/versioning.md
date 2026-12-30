# Versioning and provenance

Project Atlas uses semantic versions for GitHub releases. The portfolio API identifies its JSON shape with `schemaVersion`. The first source release is `0.1.0` and the feed schema is `1`. [Changelog](../CHANGELOG.md)

GitHub generated this repository from App Launchpad template version `1.14.2`, commit `2e3162b9988a0dec0ec0c1ea12da2e22a5c989fa`. Its initial Git tree matches that source revision. The [project record](../project.json) tracks the latest reviewed adoption. The repository retains App Launchpad’s delivery skills, service registry, issue intake and checked pull request workflow. The product has its own Firebase frontend, feed, documentation and tests. [Upstream template revision](https://github.com/theharithsa/app-launchpad-template/tree/2e3162b9988a0dec0ec0c1ea12da2e22a5c989fa)

Adopt future template changes selectively through an issue-linked PR. Compare the current and proposed upstream commits, preserve the product’s services and settings, and update the recorded template revision after validation.

## v0.15.0 release intelligence

[Discovery](https://github.com/theharithsa/project-atlas/pull/64) and [the release workspace](https://github.com/theharithsa/project-atlas/pull/65) extend schema 1 with public release history and milestone evidence. Existing shared links and owner settings need no migration. Follow [reader activation](delivery.md#release-reader-activation) and the [production record](https://github.com/theharithsa/project-atlas/issues/66) for the split rollout and recovery targets.

## v0.14.0 delivery and builds

[PR #56](https://github.com/theharithsa/project-atlas/pull/56) adds SDLC, Builds, and project build summaries. The existing schema 1 feed gains [public delivery paths](api.md#public-delivery-evidence). Release the public function and verify its routes before switching Hosting. Shared owner settings, links and existing portfolio responses need no migration. Roll back Hosting and the matching public function together. The [optional export](observability.md) uses separate runtime identities, secret bindings, private storage cursors and an explicitly approved destination. A public web release alone does not start the schedule.

## v0.13.0 repository insights

[Repository insights](https://github.com/theharithsa/project-atlas/pull/54) adds a dashboard destination, fixed dates and item-level trends. The [schema 1 feed](api.md) adds nullable public creation and PR closure dates. Existing shared links and owner settings require no migration. Release the updated feed before Hosting so the new charts receive event dates.

## v0.12.1 maintenance release

The [release record](https://github.com/theharithsa/project-atlas/issues/51) tracks the merged source, checks and production revisions. The root package and lockfile carry the application version. The [public feed](api.md) remains at schema 1. The reviewed template revision is unchanged.

## v0.12.0 audit

On 19 December 2026 the latest published template was [v1.14.3](https://github.com/theharithsa/app-launchpad-template/releases/tag/v1.14.3). Atlas adopted the public help and recovery guidance for its existing Firebase dashboard. The [merged template revision](https://github.com/theharithsa/app-launchpad-template/tree/7be4cf0126f6c43d02dbcc781d4a44318262b9a7) identifies itself as 1.19.0. Versions 1.15 through 1.19 were marked unreleased in that revision.

This selective upgrade brings in the workflow skills, intake forms and automation, schema and catalog validation, Markdown fragment checks and read-only upgrade report. The application keeps its service catalog, per-PR skill enforcement, public owner settings, Firebase targets and Node checks. The bundled observability guidance adds no telemetry. Mobile, template publication and generated Pages workflows do not apply to this web service.

For a later published tag, fetch the recorded revision and target without importing template release tags into the application. Set `tag` to the new upstream version including its leading v. Review files with local edits before porting changes.

```sh
upstream=https://github.com/theharithsa/app-launchpad-template.git
base=$(node -p 'require("./project.json").template.revision')
git fetch --no-tags "$upstream" "$base" "refs/tags/$tag:refs/app-launchpad/$tag"
python3 scripts/template_upgrade.py --root . --to "$tag"
```
