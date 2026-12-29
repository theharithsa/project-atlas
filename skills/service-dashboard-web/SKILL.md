---
name: service-dashboard-web
description: Maintain the Project Atlas interface, planning rules and public static assets.
---

# Dashboard web

The product owner is theharithsa. The browser enters through `site/index.html` and `site/app.js`. The latter polls the same-origin feed, handles partial and delayed states, and preserves the visitor’s route and active issue search on refresh. `site/model.js` owns sprint and backlog classifications and deduplication of closed issues across boards. `site/overview.js` and `site/work.js` render the calendar, work lists and release views. `site/ui.js` escapes dynamic text and restricts outbound links to GitHub.

Keep sprint IDs scoped to a product. Count leaf issues for workload and exclude archived items and PRs. Use source dates in India time and show the original check time when data is delayed. The interface accepts public planning metadata and the server discovers each tracked owner’s open public boards. The product selector must handle new titles and empty boards without a UI edit. The portfolio selector switches every view. `site/portfolio.js` owns browser-local settings and combines the selected public feeds. Abort obsolete reads and preserve unsaved form input during refresh. There is no browser login or telemetry SDK. Update the [handbook](../../docs/handbook.md) when changing these definitions.

Run `npm test`, exercise a sprint drilldown and inspect narrow navigation for layout changes. Publish through the dedicated Firebase Hosting site and use its release history to restore a previous frontend. [API](../../docs/api.md) · [Operations](../../docs/delivery.md) · [Continuation](continuation.md)

When the static renderer changes, verify the activity link, native submit buttons and `share-view` hook. Confirm issue status text and its title both display escaped labels.

Version 0.5 adds route serialization in `site/sharing.js` and project and developer streak presentation in `site/activity.js`. Preserve owner settings when entering a linked view. Keep project-scoped delivery measures and global developer search independently labeled. [Guide](../../docs/handbook.md#explore-coding-streaks)

The range model in `site/activity-range.js` clips multiple source years to inclusive calendar windows. Keep daily and month selections accessible and shareable. Missing dates must stay distinguishable from confirmed zeros. [Dashboard guide](../../docs/handbook.md#explore-coding-streaks)

The developer view shows contributions for the selected range and the account lifetime. Keep the lifetime cache scoped to the login and preserve coverage labels as range, month and streak settings change. [Guide](../../docs/handbook.md#explore-coding-streaks)

The workspace uses Astryx’s Neutral theme, site tokens in `site/console.css` and build-time Button and Badge markup from `scripts/build.mjs`. The boot and route transitions live in `site/atlas-motion.js`. `site/appearance.js` resolves the browser-local appearance before CSS loads. `site/terrain.js` maps prepared open issues to rotatable, keyboard-accessible terrain. Keep the opening dismissible, keep data fetches independent of motion and verify the reduced-motion branch.

Keep Astryx Core and the Neutral theme at the exact same release. Check the rebuilt stylesheet and static controls in light and dark layouts, including keyboard use of the share dialog.

Use `deliveryTimeframe` for Overview and its date-sensitive drilldowns. The visible menus share `selectPicker` and Astryx tokens. Keep the native select semantics, date inclusivity and filter state across links.

Light uses white page, card and field surfaces. Keep the selected value in the native select. Shared field geometry and focus styles live in `site/console.css`. Project badges derive their initials from discovered board names.

Check JetBrains Mono on the sprint search, the selected dropdown value and the share dialog. Verify the variable font loads from the same origin and leaves room for the leading icon and caret at phone width.

## Repository insights

Use [the insight model](../../site/insight-model.js) for board deduplication by repository, item type and number. Preserve parent issues, omit archived items and distinguish merged PRs from closed unmerged PRs. Filter once by event and the inclusive India-time window before building the trend, web, ranking, breakdown and item list. Use closure dates for closed issues and merged PRs, creation dates for Opened and Still open. Compare the immediately preceding equal-length window only with complete date coverage. Validate fixed dates in `customPeriod` against the snapshot date. Keep drafts separate from the active filters until Apply, preserve `window=custom`, `from` and `to` on Insights links, and remove the dates when selecting a preset. Use [the chart renderer](../../site/insights.js) with the existing escaped UI helpers. Verify keyboard and numbered mobile spokes, large portfolios, the one and two repository fallback and personal link recovery. [Counting rules](../../docs/handbook.md#compare-repositories)

## Navigation and first load

Overview, Work, SDLC, Builds, Releases, Insights and Activity are the main destinations. Sources opens owner settings and feed coverage. In Work, an All products sprint link carries the board key as well as the board-local sprint ID. Preserve that distinction when changing `site/workspace.js` or the sprint inspector. Check two boards with the same native sprint ID, browser Back and a personal share link. On a phone, Back to sprints returns to the list. Under Releases, keep Upcoming, Published and Release history distinct. Follow the [release model](../../docs/release-discovery.md#dashboard-reconciliation) when changing classification, matching or timeframe metrics. Never derive stage from a tag or GitHub class. Keep notes behind accessible disclosures, escape publisher content and retain filters in public share links. [Dashboard guide](../../docs/handbook.md)

On the first feed request, `site/index.html` supplies the pending survey sheet. In `site/app.js`, `pendingPage()` reuses it while the request is in flight. Delay the response to check that appearance controls work before data arrives, then check the handoff to the real terrain and the retry action on a failed request. [Loading change](https://github.com/theharithsa/project-atlas/pull/28)

After a Space Grotesk update, check the hero heading and navigation before and after `document.fonts.ready`. Verify the white and dark surfaces retain readable wrapping without horizontal overflow.

The favicon, opening emblem and navigation brand all reference `site/assets/atlas-mark.svg`. If the asset URL changes, update the references in `site/index.html` and `site/app.js`, plus the preview allowlist in `scripts/serve.mjs`. Check the mark in a returning browser and a fresh tab. [Brand asset change](https://github.com/theharithsa/project-atlas/pull/22)

Keep the [guide](../../site/help.html) and [recovery page](../../site/404.html) usable without JavaScript. Use root-relative assets for nested errors. Exercise missing routes and products separately from empty boards. When sharing, capture the visible inspector’s board, sprint and resolved Open, Closed or All state. Keep mobile list-only links free of hidden selections and test a changed issue count on reopen.

For a maintenance release, verify the deployed shared sprint URL in a fresh browser context. Compare the board, sprint, issue filter and search term before returning to the recipient’s dashboard. Check both fonts after the actual network load.

## Delivery evidence

Use [the delivery loader](../../site/delivery.js) for SDLC, Builds and the Insights project summary. Keep repository selectors and shared links scoped to public board membership. Preserve inclusive India dates and deduplicate by repository and run ID. Use the [build model](../../site/build-model.js) for classification, duration and pass-rate calculations. Keep inferred paths, observed deployments and runtime checks separate. [Verification](../../docs/testing.md#delivery-and-builds)
