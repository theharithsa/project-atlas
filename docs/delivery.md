# Delivery, deployment and recovery

Project Atlas tracks its own work on its public GitHub Project. The repository is linked, and its issues and pull requests enter the board through GitHub’s native auto-add rule. Issues opened from the board use the Atlas repository. Use the Sprint iteration for a two-week work window and the issue milestone for release scope. [All work](https://github.com/users/theharithsa/projects/5/views/1) · [Current sprint](https://github.com/users/theharithsa/projects/5/views/2) · [Sprint planning](https://github.com/users/theharithsa/projects/5/views/3) · [Backlog](https://github.com/users/theharithsa/projects/5/views/4) · [Milestones](https://github.com/users/theharithsa/projects/5/views/5) · [Roadmap](https://github.com/users/theharithsa/projects/5/views/6) · [Kanban](https://github.com/users/theharithsa/projects/5/views/7)

New items start in Todo. Reopened issues and PRs return to Todo. Closing work or merging a PR moves it to Done. Review open work at the end of each sprint and assign its next iteration deliberately. This repository has one production branch, `main`, and one deployed Firebase environment.

## From issue to source release

1. Open or reuse an issue and choose a milestone. Classify the work as a bug, feature or task. The issue and milestone workflows reconcile missing classifications or milestones from GitHub metadata.
2. Open a short-lived branch and a linked pull request. Linux and Windows jobs run the app and repository checks with read-only repository access. The required `foundation` check succeeds when both platform jobs succeed. [Workflow](../.github/workflows/foundation.yml) · [Test commands](testing.md)
3. Review the current candidate and resolve conversations. Merge through GitHub after the checks pass. The solo-maintainer baseline requires a pull request with zero mandatory independent approvals, blocks force pushes, and automatically deletes eligible merged branches.
4. Create an unused semantic version tag on the reviewed commit and publish its release notes. Results belong on the issue, PR, Actions run and release. [Source releases](https://github.com/theharithsa/project-atlas/releases)

## Publish a shared owner change

For a settings-only PR, edit the user and organization arrays and run the normal checks. On merge, the running collector will read the published file during its next settings refresh. Verify the active lists and board coverage on **Data sources**. To undo the change, revert the settings edit through a checked PR. [Shared owner file](../config/owners.json) · [Data sources](https://pipeline.theharithsanotes.com/#sources)

## Dependency releases

Use the root [Dependabot groups](../.github/dependabot.yml) to review React with React DOM and Astryx Core with Neutral. If a PR incorporates another dependency branch, verify the included commits and review the combined lockfile. Merge the branch that contains the complete change. Check the state of included PRs on GitHub before taking further action.

Bring each remaining branch up to date with protected `main` and recheck its new commit. Compare the final merge tree with the tested candidate. Match the package and lockfile versions to the changelog and release tag. [Dependency checks](testing.md#dependency-verification)

## Deploy the checked source to Firebase

The GitHub workflow runs checks. A maintainer with deployment access runs Firebase CLI from the reviewed revision after production deployment is authorized.

| Setting | Value |
| --- | --- |
| Firebase project | `the-harithsa-notes-94` |
| Hosting site | `the-harithsa-notes-pipeline` |
| HTTPS function / codebase | `atlasPublicFeed` / `project-atlas` |
| Function runtime / region | Node.js 22 / `us-east1` |
| Custom domain | [pipeline.theharithsanotes.com](https://pipeline.theharithsanotes.com/) |

```sh
npm ci --ignore-scripts
npm ci --prefix functions --engine-strict --ignore-scripts
npm audit --omit=dev
npm audit --prefix functions --omit=dev
sh scripts/check.sh
firebase deploy --project the-harithsa-notes-94 --only functions:project-atlas:atlasPublicFeed,hosting:the-harithsa-notes-pipeline
```

Provision the dedicated `atlas-feed` runtime account without project roles or secret bindings before the first public deployment. Confirm the runtime identity after deployment. Target the public function individually. The codebase also includes a restricted inspector and a scheduled worker. A whole-codebase deploy can start exporting repository metadata. Follow [operator setup](observability.md#operator-setup) separately for those functions. This Firebase project also hosts other products. Check HTTPS, `GET /api/v1/portfolio`, source coverage, a sprint drilldown and closed-issue history against a public GitHub issue. Verify a public single-owner request, then switch between shared and personal in the browser. Open a linked personal sprint in a separate browser tab and verify the return to the recipient’s dashboard. Compare project and developer activity to the corresponding public GitHub commit sources for the reported window. Record the hosting version and function revision separately from the Git commit.

For frontend-only releases, target the named Hosting site with `firebase deploy --project the-harithsa-notes-94 --only hosting:the-harithsa-notes-pipeline`. Hosting builds the pinned Astryx assets before uploading. Verify the compiled assets and the runtime feed independently. The opening runs while the feed loads, dismisses on first input and honors the browser’s reduced-motion setting.

For changes that add public item dates, deploy only `atlasPublicFeed` first. Check the shared and single-owner responses for timestamps on public issues and PRs before deploying Hosting. Compare the same fixed dates, measure and repository in the public trend and GitHub items. [Insights walkthrough](testing.md#repository-insights)

## Recover

For a bad frontend release, restore the previous version of the dedicated Atlas site from Firebase Hosting release history. For a collector or schema regression, redeploy the known-good function source and locked dependencies from its tag. If the response contract changed, restore a compatible frontend and function together. Recheck the feed, the release roadmap and local-file denial. The public feed uses memory caches. Preserve private worker checkpoints during recovery. [Worker recovery](observability.md#verification-and-recovery)

For a history change, open both project and developer five-year views on the custom domain. Compare totals for the displayed dates with the native GitHub sources and verify a historical month on a shared URL.

For lifetime totals, compare the deployed developer aggregate with the public calendar back to account creation. Switch between four weeks and five years, then open a shared link and confirm that the account and both totals are preserved.

## Intake and release boundaries

The [intake script](../scripts/github_intake.py) reads the affected item from GitHub. Issue events act on that number only. When Project Atlas CI completes for a PR, the default-branch milestone job reads the associated open PR through GitHub’s API. It ignores push events, PR code and artifacts. If GitHub omits a unique PR reference, the next repair covers it. Keep the CI workflow name and the milestone trigger in sync. Scheduled and manual repair process open work, including PRs whose milestone was removed. Existing milestones and classifications take precedence. Keep the privileged workflow on trusted default-branch code. Record the candidate, rollout decision, previous version and runtime evidence in the [release form](../.github/ISSUE_TEMPLATE/release.yml) or the implementing PR.

Build from a clean checkout of the checked commit with both locked installs under Node 22. Hosting runs `npm run build:hosting` before deploy. It recreates the disposable `dist/hosting` directory from the [preview inventory](../scripts/site-files.mjs). Add new public paths there and test them first. Compare staged file hashes to the custom domain, confirm the nested 404, check denied paths and verify actual API responses. Record the previous site version and function revision before promotion.

For the v0.14.0 rollout, dry-run the named public function without worker credentials. Before switching Hosting, verify a board member’s SDLC profile, a dated run window, the job result or documented quota response, and rejection of an unlisted repository. Then compare deployed asset hashes with the staged inventory and verify the same project in Builds and Insights. [Release impact](versioning.md#v0140-delivery-and-builds)

## Release reader activation

The [optional public release reader](release-discovery.md#optional-private-reader) defaults to off. It does not change public URLs or require a new token value in a file. Follow the normal review and release gates before any deployment or IAM change.

1. Verify the approved `ATLAS_SYNC_ACCOUNT` and `ATLAS_SYNC_ORGS` settings. Check only Secret Manager version metadata for `ATLAS_GITHUB_PAT`. Use the existing restricted `atlas-inspect` runtime service account. Do not give `atlas-feed` any Secret Manager access.
2. After approval, enable `ATLAS_PUBLIC_RELEASE_RECOVERY=true` in the project-specific function configuration for the reader and feed. Deploy `functions:project-atlas:atlasReleaseReader` separately. Confirm the deployed secret binding and private invocation policy. Grant the `atlas-feed` service account Cloud Run Invoker only on this reader. No public principal, Hosting rewrite, build inspector grant or project-wide role is needed.
3. Verify unauthenticated invocation is denied, an in-scope public release returns only approved fields using workload identity, and restricted, renamed and unknown targets expose no details. Deploy the checked public feed revision. Confirm public membership, notes, conditional refresh and rate-limit behavior on the custom domain. Check production separately from a local reader test.
4. To roll back, disable the release recovery flag on the feed and redeploy the public feed. Remove its reader-specific invoker grant. Leave scheduled exports, existing operator secrets and build inspection unchanged.
