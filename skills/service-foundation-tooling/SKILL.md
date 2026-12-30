---
name: service-foundation-tooling
description: Maintain Project Atlas repository checks, service registration and GitHub intake workflows.
---

# Repository tooling

The maintainer is theharithsa. This module runs in CI and on contributor machines. `scripts/check.sh` invokes the repository, link, PR-documentation and skill-update checks followed by Python tooling tests and the Node application suite. `scripts/check_repository.py` validates template provenance and catalog records and checks tracked paths and credential markers at publication time. `scripts/add_service_skill.py` registers a service using the catalog schema.

Use [GitHub intake](../../scripts/github_intake.py) for event-specific classification and missing milestones. Keep privileged checkout on the default branch and scheduled or dispatched repairs limited to open work. Preserve labels, native types and release milestones assigned by maintainers. Validate workflow events with `actionlint` and a real run. GitHub blocks `pull_request_target` on Atlas. Use `workflow_run` after Project Atlas CI, read only the associated PR number from GitHub and never execute or download the PR’s code or artifacts. Use open-work repair for missing or ambiguous references. PR changes and test suites run without production credentials. `scripts/repository_ruleset.py` reads the target and previews the policy by default. Its apply mode changes the named ruleset on explicit authorization. [Protection](../../docs/repository-ruleset.md)

Run `sh scripts/check.sh` with Python 3.11+ and Node 22. Keep test commands and CI aligned across Linux and Windows. [Testing](../../docs/testing.md) · [Continuation](continuation.md)

Pin `react` and `react-dom` to identical versions. A successful installation alone can miss a mismatch that stops `react-dom/server` during the static control build. Run `npm run build:hosting` and the rendered control tests on Node 22.

The preview server in `scripts/serve.mjs` reads the owner file from the local checkout. It calls the production settings validator and GitHub collector. [Preview guide](../../README.md#run-locally)

Serve the personal portfolio browser module and the same typed owner endpoint as Hosting from local preview. Keep the static allowlist and Firebase rewrites covered by the HTTP suite.

Install the root design dependencies with `npm ci --ignore-scripts` before the foundation check. Build the public Astryx assets with `npm run build`. Use `npm run build:hosting` to rebuild the disposable `dist/hosting` directory from [the shared preview inventory](../../scripts/site-files.mjs). Never publish the working site directory. Leave generated assets out of Git.

Update both Astryx packages together and check their peer declarations. Verify [the bundled MIT notice](../../licenses/astryx.txt) against the matching upstream tag on each upgrade. The build reads the checked-in copy so a missing notice in the npm tarballs cannot silently drop attribution.

Load the appearance script from the preview allowlist before styles and app modules. Its control must work while the feed is pending.

Keep the Space Grotesk preload, `@font-face` source and staged filename aligned. Compare the Latin variable WOFF2 and its notice with the last checked build when changing the font package.

The build also extracts the selected Phosphor SVG symbols and includes their MIT notice with the font and Astryx licenses. Serve the sprite at `generated/icons.svg` in preview and Hosting.

Run the Hosting tests after a Fontsource upgrade. Both staged WOFF2 headers and lengths must be valid and the notices must include both complete font licenses.

The preview serves the workspace navigation module, stylesheet and brand mark from the static MIME allowlist in `scripts/serve.mjs`. When an asset moves, update its allowlist entry and exercise the new URL in `tests/http.test.mjs`. Check the favicon, loader and navigation in a fresh and a returning browser. [Brand asset change](https://github.com/theharithsa/project-atlas/pull/22)

When changing repository charts, verify that `insights.js`, `insight-model.js` and `insights.css` are present in the [preview and Hosting inventory](../../scripts/site-files.mjs). Run the HTTP suite and confirm the generated Phosphor sprite includes the Insights and pull request symbols. Keep snapshots and duplicate local assets outside the inventory.

## Skill updates in CI

Run `python3 scripts/check_skill_updates.py --base origin/main` to compare committed work on a branch. The Linux and Windows foundation jobs run the same check using the PR event’s revisions. Every update needs an edit to a registered `SKILL.md` under `skills/`. For service-owned code and continuation files, the check names each missing service skill. A documentation-only PR can update its registered workflow skill. [Skill ownership](../README.md)

For a CI dependency upgrade, record which workflow uses the dependency and the job that exercises it. Review the proposed edit for accuracy along with the implementation. [Testing](../../docs/testing.md)

For template upgrades, compare the recorded source revision to the upstream tag using [the upgrade report](../../scripts/template_upgrade.py). Distinguish published tags from merged guidance. Validate local Markdown anchors, schema fields and exact skill descriptions before updating the [adoption record](../../docs/versioning.md).

The [Dependabot groups](../../.github/dependabot.yml) keep routine React renderer and Astryx theme updates paired. If a package publishes separately, check the companion version before accepting the proposed lockfile. Keep documentation and skill checks active for dependency PRs.

For a dependency release, compare the [reviewed bundle](../../scripts/site-files.mjs) from the candidate and the final merge. Include both WOFF2 files and the complete font and Astryx notices. Verify grouped upgrades with the [dependency checks](../../docs/testing.md#dependency-verification) and distinguish configuration validation from the next scheduled Dependabot run.

## Delivery evidence

Serve the [delivery contract](../../docs/api.md#public-delivery-evidence) through the production parser and membership check in preview. Keep all delivery browser modules, styles and Phosphor symbols in the staged inventory. The repository profile and API schema stay outside Hosting. [Verification](../../docs/testing.md#delivery-and-builds)

Keep `release-model.js`, `releases.js` and `releases.css` in the shared [preview and Hosting inventory](../../scripts/site-files.mjs). Build from a clean checkout and check that no raw notes, capture files or credentials enter the static output.

When tagging a release, match the root package and lockfile versions with the changelog. Confirm the merge tree matches the tested candidate before staging the Hosting allowlist.
