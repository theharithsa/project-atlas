# Repository tooling continuation

The [adoption record](../../docs/versioning.md) identifies the upstream revision used for template checks. The default branch requires the aggregate `foundation` check. It verifies both OS jobs and the jobs exercise the deployed stack. The repository’s public documentation uses GitHub Markdown and the live site uses Firebase Hosting.

Use the issue, pull request, Actions run and tag as the authoritative source for their own lifecycle state. Verify actual branch rules and deployment details when changing release mechanics. [Import issue](https://github.com/theharithsa/project-atlas/issues/1) · [Actions](https://github.com/theharithsa/project-atlas/actions/workflows/foundation.yml)

[React 19.3.1](https://github.com/theharithsa/project-atlas/pull/48) and [React DOM 19.3.1](https://github.com/theharithsa/project-atlas/pull/49) build together. The staged dashboard matched the previous build byte for byte. On the next update, verify both exact versions and the scheduler lock entry.

For 0.3.0, try settings variations in an isolated preview checkout. Verify an organization-only file and two empty arrays, then run the integrated check. [Settings file](../../config/owners.json)

Version 0.4.0 adds the public owner route and browser module to local preview. Compare the shared route and one external owner route on both preview and the live domain. [Testing](../../docs/testing.md)

The foundation workflow installs the pinned root design dependencies before the app test. The public site serves generated assets from a fixed allowlist in the local preview. [Operations](../../docs/delivery.md)

Astryx 0.7.26 omits the package license files. The [tagged upstream notice](https://github.com/meta/astryx/blob/8cf8dab5fc831cdb37531989b45a7215c3e3f01f/LICENSE) matches the prior bundled notice byte for byte. [PR #46](https://github.com/theharithsa/project-atlas/pull/46) checks its inclusion in the preview. Verify upstream text again before changing the pin.

The preview allowlist includes the pre-paint appearance script and terrain module. Check both paths in the HTTP suite after changing the dashboard entry points.

[Space Grotesk packaging](https://github.com/theharithsa/project-atlas/pull/47) retained the Latin weight file and license path after a clean install. Compare the staged output to the previous build and check the same-origin font request again on the next update.

For 0.10.2, verify that the same-origin icon sprite is served as SVG and the generated notices include Phosphor. [Controls issue](https://github.com/theharithsa/project-atlas/issues/29)

[Font packaging](https://github.com/theharithsa/project-atlas/pull/44) verifies both font files and notices under `dist/hosting/generated/`. The clean build matched the previous public assets. Recheck license paths when a package changes its layout.

For 0.11.0, verify `/workspace.js` and `/workspace.css` in local preview and on the public Hosting domain. Compare the built icon sprite as part of the static asset check. [Workspace navigation](https://github.com/theharithsa/project-atlas/issues/31)

For the skill-update check, run `python3 scripts/check_skill_updates.py --base v0.10.2 --head v0.11.0` to replay the navigation release that updated both service skills. Use `--base v0.10.0 --head v0.10.1` to replay a loading change that updated only the dashboard continuation and catalog. The latter should name the missing dashboard skill. [Maintenance issue](https://github.com/theharithsa/project-atlas/issues/35)

In v0.12.0, preview and Hosting share an explicit asset inventory. Build from the checked tree and compare staged files to the public response bodies. Recheck intake on the next issue event and manual repair with a preassigned milestone. The default-branch workflow must never execute PR code with write permissions.

The public repository blocked the previous PR event before jobs could start. Check the milestone workflow triggered by a completed PR run and confirm its item in GitHub. Use workflow dispatch to repair open items skipped during the change. Keep the repository’s public Actions restrictions enabled.

The separate React DOM proposal could not install against the previous React. [PR #49](https://github.com/theharithsa/project-atlas/pull/49) includes both dependency commits and groups future renderer and theme updates. Check the next scheduled proposals for pair coverage.

The [v0.12.1 release record](https://github.com/theharithsa/project-atlas/issues/51) covers the combined branches. The locked Node 22 build stages 26 files. Check the next scheduled React and Astryx updates for paired versions and review the new dependency checks before accepting them.

[Repository insights](https://github.com/theharithsa/project-atlas/issues/53) adds two browser modules and a stylesheet to the allowlist. Verify all three URLs in preview and compare them to the staged files before publishing. Confirm the icon sprite check still exercises both new symbols.

[Delivery views](https://github.com/theharithsa/project-atlas/issues/55) · Check the delivery modules in preview and the staged output. Verify SDLC and Builds icons, invalid owner requests, and that the repository profile and contract JSON cannot be downloaded from Hosting. [Walkthrough](../../docs/testing.md#delivery-and-builds)

For the [release workspace](https://github.com/theharithsa/project-atlas/issues/63), run `npm run build:hosting`. Compare the three release assets against `site/` and test the existing public delivery rewrite locally. Publishing the branch does not publish the website.

For [v0.15.0](https://github.com/theharithsa/project-atlas/issues/66), check the three release assets against production and keep the project-specific Firebase environment file outside the staged site.
