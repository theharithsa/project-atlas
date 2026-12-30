# Testing

Use Node.js 22. The repository checks require Python 3.11 or newer and a POSIX shell. Git for Windows provides Bash for the Windows CI job.

```sh
npm ci --ignore-scripts
npm ci --prefix functions --engine-strict --ignore-scripts
npm audit --omit=dev
npm audit --prefix functions --omit=dev
npm test
sh scripts/check.sh
```

If the default Python is older, select the newer executable, for example `PYTHON=python3.12 sh scripts/check.sh`.

| Layer | What it verifies |
| --- | --- |
| Feed unit tests | Shared owner validation, changes, removals, expiry, failure recovery and empty configurations, owner-directory pagination, removal and outages, empty boards, canonical public repository evidence, flat item pagination, native closure dates and cache sharing. |
| HTTP boundary | The Firebase handler validates typed owner paths and rejects writes and URL selectors. Tests cover isolated caches, shared in-flight reads, bounded errors and the preview asset allowlist. |
| Dashboard model | Current-sprint closure, open leaf work, backlog classification, closed issues across multiple boards and sprints, missing dates and shared milestone deduplication using fictional boards. |
| Repository | Service catalog, template provenance, Markdown links, PR documentation impact, skill edits for changed service paths, tracked-file publication checks and tooling regressions. |

To check a committed branch locally, run `python3 scripts/check_skill_updates.py --base origin/main`. CI uses the PR’s own base and head, and repeats the check on the merge to `main`. Changes to a service’s registered source paths, entrypoints or continuation require a text edit to that service’s `skills/<name>/SKILL.md`. For other paths, including general documentation, update the relevant registered skill. Reviewers check that the edited guidance reflects the actual change. [Choose a skill](../skills/README.md)

The automated suite uses a local ephemeral port and synthetic fixtures, including for upstream failures. The local preview command in the README uses the real public feed. For a release smoke test, open the deployed dashboard, choose a sprint, open a scheduled issue, and check its source timestamp. Open **Work → Closed issues**, compare a closure date with GitHub and try search, pagination and a product filter. Open **Data sources** to verify the account types and settings editor. Test the same views at phone width when navigation or layout changes. [CI results](https://github.com/theharithsa/project-atlas/actions/workflows/foundation.yml)

For personal portfolios, save an owner outside the shared settings and reload the browser. Check the personal closed history, switch back to shared, then return and clear the personal list. Exercise a missing owner alongside a healthy source. Automated cases cover storage failure, empty lists, scope validation, request cancellation and upstream capacity limits.

For shared links, copy a filtered personal sprint, open it while another portfolio is active, and verify the selected sprint, issue state, search, reload and return journey. Check the eight overview tiles against their destination counts. Exercise both streak modes, a selectable date and phone layout. The suite covers India-midnight boundaries, daily deduplication, unknown days, pagination caps, upstream failures and activity-cache renewal.

For activity ranges, compare the selected dates and totals across 28 days and five years. Open an older month containing a leap day, switch streak measure and reload a shared link. Check enrolled repository history against default-branch commits and the developer total against the individual dates on the signed-out GitHub profile calendar. Offline coverage includes multi-year aggregation, date clipping, pagination, retry after rate limits and incomplete calendars.

For lifetime contributions, use a developer with history predating the five-year chart. Compare all public calendar dates starting at account creation. Verify that four weeks and five years change only the range-dependent figures, that switching developers drops earlier results, and that empty and interrupted years have distinct states. Inspect both totals at phone width.

Inspect every dashboard page at desktop and phone widths. Check the opening on a fresh load and with reduced motion, confirm that the calendar supports arrow keys, and open a legacy Overview activity link. Verify the generated Astryx assets, local font files, primary button contrast and the share dialog.

Change the Overview timeframe from 7 to 30 days and compare closures, sprint totals and release targets with their linked detail pages. Check the opened menu, selection and focus at desktop and phone widths. Check the slower opening on a fresh load and verify immediate dismissal on input.

Exercise System, Light and Dark before the feed resolves, after reload and on each route. In Overview, inspect a board, rotate the workload terrain and open its filtered overview. Check keyboard input, reduced motion and a portfolio with more than six boards. A board with no open leaf issues should sit at ground level.

In Light, check the white canvas during loading, on the dashboard and in the share dialog. Open product, timeframe, work and activity filters with a keyboard. Verify that the selected text sits between the leading icon and caret, including at 375px width. Try a long board title and confirm its full text in the menu. Check issue search, owner inputs, developer username and the read-only share link for visible focus and matching heights with nearby buttons.

For workspace navigation, open Work from Overview after choosing a timeframe. Inspect sprints with the same native ID on two different boards, switch products and use Back. Verify that the product scope, sprint state, search and issue page return to their previous values. On a narrow viewport open a row, return to its list, then open a personal sprint link in another browsing context. On Releases compare Upcoming milestones with both published release types for each selected repository, including missing dates and empty results.

## Repository insights

Run `npm test` to build the local controls, exercise [the insight fixtures](../tests/insights.test.mjs) and check staged assets. On **Insights**, compare the two web totals with unique, non-archived issues and PRs on the selected boards. For **Closed & merged**, **Opened** and **Still open**, change the timeframe from seven days to All time. Compare both lines, the previous period, the web, rankings, breakdowns and source list against the same dated items in India time. Exclude unmerged PRs from delivery. Check the arrow keys, calendar boundaries, missing dates and the selected repository. Test a missing repository, an empty board and more than 20 repositories.

For a **Custom** timeframe, check an inclusive single day, a historical week, a leap day and India midnight. Compare the previous window to the same number of days ending just before the start. Reject reversed, nonexistent and future dates, then retry. Check Cancel, Escape, a feed refresh during editing, Back, product and measure changes, and a shared custom link. Switching to a preset should clear both fixed dates.

With light and dark appearances, check a desktop keyboard and narrow touch layout. Open a numbered spoke, compare its ranking and follow an item to GitHub. Share the filtered My portfolio view, reopen it, switch products, and verify that the repository filter clears. Check that the Work, Releases and Activity destinations still fit at phone width.

## Dependency verification

Run `npm ls --all` and `npm ls --prefix functions --all` after the locked installs. Resolve peer mismatches in the manifest and lockfile. React and React DOM must match exactly for the static renderer. Verify the theme’s required version of Astryx Core before building.

The [renderer tests](../tests/rendered-controls.test.mjs) check activity navigation, owner submission, sharing and escaped badge text and titles. The [Hosting tests](../tests/hosting.test.mjs) verify WOFF2 headers, lengths and complete font notices. The [HTTP tests](../tests/http.test.mjs) check the served [Astryx notice](../licenses/astryx.txt). Confirm the upstream license at the selected tag when updating the checked-in copy.

In desktop and narrow browser layouts, wait for both local fonts, inspect the hero and controls, search a sprint and reopen its shared URL. For a Firebase SDK update, compare the function’s runtime and region with the [deployment settings](delivery.md) and check the anonymous feed and rejection of writes.

## Release walkthrough

`npm test` builds a clean Hosting directory. Tests add unreviewed and stale files to a temporary site and check that neither reaches the staged output. Removing a required file must stop staging. The integrated check also validates metadata, local fragments, service skill descriptions and GitHub event handling.

In desktop and phone layouts, choose a product, inspect a completed sprint in My portfolio and copy the view. Reopen it and check the board, sprint, issue state and search. Check Work, closed history, Releases and Activity. A missing `#overview?product=removed` or unknown view should offer recovery. Follow the footer links, switch off scripts and open the guide from the home page. Request a nested unknown path and verify 404 with working root-relative links. Repeat on the public domain with real GitHub responses after deployment.

## Delivery and builds

Run `node --test tests/delivery.test.mjs` after the web build. Verify the [API contract](api.md#public-delivery-evidence) against a public board. Test a repository outside the board, a malformed range and a rejected method. Confirm that adding a workflow, changing a branch or losing a deployment status never supplies a production success by itself.

In desktop and narrow mobile layouts, open SDLC on a repository with pre-production, a mobile repository and a repository without reported production. Use the stage links with the keyboard. Compare open work, workflows and environments with GitHub. Check the [profile](../.github/atlas-sdlc.json) ordering and the fallback when that file is absent.

Open Insights → Builds by project and select a project. Compare the timeframe with Builds. Load older pages and reconcile unique run IDs, outcomes and durations against GitHub for one fixed India-time week. Check explicit zero results, unknown timing, failures, cancellations, the branch filter and Runtime. Expand a job and a step, open a personal link in a new session and verify that dates, branch, chart, outcome and workflow survive. Try an unavailable repository and confirm recovery.

For release, deploy the owner routes before the web assets. Recheck the membership guard, partial results, the configured profile and the job links on the custom domain. Restore the prior Hosting version and matching feed source if the contract fails.

## Scheduled collection and inspection

After the locked Functions install, run `node --test tests/sync.test.mjs`. The suite uses fixtures for private and public sources, paginated responses, replay, throttling, partial ingestion and lease contention. It verifies the generated function bindings, visibility changes during an inspection, failure redaction and absence of private Hosting routes. No secrets or network writes are required.

For an approved activation, follow the [operator checks](observability.md#verification-and-recovery). Confirm the expected owner inventory with the actual runtime credential. Keep scheduler execution, HTTP acceptance and searchable Dynatrace logs as separate results. Record aggregate counts only in public evidence.

Check the private checkpoint prefix, a denied unrelated key, concurrent and stale writes, platform and classic authorization schemes, and the source event field. Confirm that a synthetic transport probe cannot count as a GitHub delivery.

Run `node --test tests/releases-api.test.mjs tests/delivery.test.mjs` after changing the [release API](release-discovery.md). Confirm draft exclusion, exact repository URLs, separate classes, conditional reads, incomplete pages, quota exhaustion, denied membership and zero-open, undated milestones.

Run `node --test tests/releases.test.mjs` for classification, repository identity, explicit and ambiguous milestone matches, cadence, filters, safe notes, missing sources and shared links. Follow the [release walkthrough](handbook.md#follow-a-release) in a local preview. Compare the public Statify, FinBuddy and SalesDrone boards with GitHub, then use controlled fixtures for mixed classes and deeper histories. Test a phone viewport, keyboard disclosures, reduced motion, both themes, expired data, retry and narrow filters. Exact counts can change while testing.

Run `node --test functions/test/discovery.test.js` to simulate a directory pause after a successful board list and verify that a newly private board is removed, an expired address cannot be reused and a different account type cannot borrow the list.

Use `node --test tests/catalog.test.mjs tests/releases-api.test.mjs functions/test/discovery.test.js` for the [release reader](release-discovery.md#optional-private-reader). Verify signed-out identity, repository transfer, private and internal visibility, loss of visibility before a 304, draft and field exclusion, route and scope denial, rate-limit handling and the anonymous fallback. Use controlled inputs for private cases. Keep live receipts to counts and public examples. A local transport test does not verify deployed IAM.
