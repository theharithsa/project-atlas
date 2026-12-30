# Changelog

## 0.15.0 · 30 December 2026

- Add an optional [private release reader](docs/release-discovery.md#optional-private-reader) for verified public repositories and signed-out board discovery during directory throttling. No credentials are added to the browser or public feed.
- Discover [published releases and pre-releases](https://github.com/theharithsa/project-atlas/issues/61) with paged history and explicit delivery evidence.
- Review [upcoming milestones, latest versions and release notes](https://github.com/theharithsa/project-atlas/issues/62) on desktop or mobile. Find missing milestone or publication matches without changing GitHub.
- Compare [release activity](https://github.com/theharithsa/project-atlas/issues/63) by timeframe and platform while keeping each repository’s versions independent. [Release notes](docs/release-notes-0.15.0.md)

## 0.14.0 · 29 December 2026

- Add an optional [two-hour delivery export](https://github.com/theharithsa/project-atlas/issues/57) to Dynatrace and a private build inspector. Operators can enable public job recovery after access checks. [Setup and limitations](docs/observability.md)
- Follow each repository’s delivery stages in SDLC and inspect public GitHub Actions runs, timings, failures, jobs and steps in Builds. Compare build counts in Insights by project and timeframe. [Delivery views](https://github.com/theharithsa/project-atlas/issues/55)

## 0.13.0 · 29 December 2026

- Compare issue and PR trends with the previous period in **Insights**. One timeframe controls the repository web, ranking, breakdowns and source items. Use **Custom** for a single day or a fixed date range. Share the selected view in My portfolio. [Repository insights](https://github.com/theharithsa/project-atlas/issues/53)
- Compare issues and PRs on a repository spider chart and ranked bars. Inspect one repository for turnaround, open work and links to the original items.
- Include public issue and PR creation dates and PR closure dates in the existing feed. The delivery measure excludes PRs closed without merging. Missing dates are reported separately. [API contract](docs/api.md)

## 0.12.1 · 19 December 2026

- Update Astryx Core and Neutral together to 0.7.26 and both variable font packages to 5.3.1. Preserve the Astryx license and verify the complete font notices and WOFF2 file lengths. [Dashboard dependencies](https://github.com/theharithsa/project-atlas/pull/46)
- Render static controls with matching React and React DOM 19.3.1. Test links, native submit buttons and escaped badge labels. Group future React and Astryx updates by compatible pairs. [Renderer and automation](https://github.com/theharithsa/project-atlas/pull/49)
- Update Firebase Functions to 7.4.1 on Node 22. Existing public links, owner settings and API schema 1 require no migration. [Feed and release](https://github.com/theharithsa/project-atlas/pull/45) · [Release verification](https://github.com/theharithsa/project-atlas/issues/51)

## 0.12.0 · 19 December 2026

- Open the [dashboard guide](https://pipeline.theharithsanotes.com/help.html) for sharing, privacy and support. Recover from unknown views, missing projects and broken paths.
- Keep the visible board, sprint and issue state when sharing a live view, even as issues close.
- Stage only reviewed public files for Hosting. Update the feed lockfile, enforce Node 22 compatibility and check both npm dependency trees.
- Adopt the merged App Launchpad guidance, validate metadata and anchors, and scope GitHub intake to the triggering item. [Audit and release scope](https://github.com/theharithsa/project-atlas/milestone/17)

## 0.11.0 · 24 November 2026

- Navigate through Overview, Work, Releases and Activity with a persistent product selector, cobalt workspace accents and a separate Sources utility.
- See current sprints and upcoming releases below the workload terrain. Inspect sprint issues alongside the list on desktop or drill into a row on a phone. Product selection, timeframe, shared links and browser Back carry the relevant context.
- Compare planned milestones with the latest published GitHub release for each selected repository. [Workspace navigation](https://github.com/theharithsa/project-atlas/issues/31)

## 0.10.2 · 24 November 2026

- Switch Light to a pure white workspace. Refresh navigation, metrics and actions with Phosphor icons and identify products by their board initials.
- Align native dropdown values, carets, text fields and action buttons. Keep the full option titles available on narrow screens. [Controls issue](https://github.com/theharithsa/project-atlas/issues/29)

## 0.10.1 · 24 November 2026

- Show an empty survey grid while the first GitHub board request is pending. The loading view uses the selected appearance and hands over to the real terrain when the feed arrives. [Loading view](https://github.com/theharithsa/project-atlas/issues/27)

## 0.10.0 · 24 November 2026

- Explore open work as a rotatable terrain. Select a board’s peak, read its exact workload and open the filtered overview.
- Choose System, Light or Dark across the workspace, including planning views and the contribution calendar. The opening, theme change and page transitions honor reduced motion. [Design issue](https://github.com/theharithsa/project-atlas/issues/25)
- Restore assigned issue rows and their visible GitHub status labels in sprint and backlog views.

## 0.9.0 · 18 November 2026

- Select 7–365 days on Overview to compare issue closures, sprint windows and upcoming release targets. The linked views use the same dates.
- Match dropdown triggers and supported popups to the dark palette, and give the typed opening 3.1 seconds to play. [Overview controls](https://github.com/theharithsa/project-atlas/issues/23)

## 0.8.1 · 18 November 2026

- Serve the new Atlas mark at a dedicated URL for returning visitors. Match the navigation scrollbar to the dark theme. [Asset fix](https://github.com/theharithsa/project-atlas/issues/21)

## 0.8.0 · 18 November 2026

- Use the dark Astryx developer workspace across all pages. It includes a new Atlas mark, a short terminal opening and a rotating globe on Overview.
- Open **Activity** for selected-range and lifetime totals, monthly history and a Monday-first calendar with keyboard navigation. Earlier shared activity links keep their settings. [Redesign](https://github.com/theharithsa/project-atlas/issues/19)

## 0.7.0 · 18 November 2026

- Compare a developer’s contributions in the selected range with their lifetime total since joining GitHub. Older accounts show how many calendar years have been checked as the total fills in. [Lifetime contributions](https://github.com/theharithsa/project-atlas/issues/17)

## 0.6.0 · 18 November 2026

- Choose activity ranges from four weeks to five years for projects and developers. Inspect monthly and daily counts and share the same range and month. [Activity history](https://github.com/theharithsa/project-atlas/issues/15)
- See total commits in the selected window and GitHub’s public profile contribution count for a developer. Switch the streak measure to inspect consecutive contribution days.

## 0.5.0 · 18 November 2026

- Share a personal portfolio with its current product, sprint, issue filters and search. Recipients can browse the live view and return to their saved portfolio. [Shareable views](https://github.com/theharithsa/project-atlas/issues/12)
- Open seven-day closures, sprint completion, milestone-only issues and undated releases from the overview. Inspect daily commits and streaks for selected projects or a GitHub developer over 28 India calendar dates. [Metrics and activity](https://github.com/theharithsa/project-atlas/issues/13)

## 0.4.0 · 18 November 2026

- Choose **Shared portfolio** or **My portfolio** for every dashboard view. Visitors can save up to 12 public GitHub users and organizations in their browser, reload or switch back to shared, and clear their list. [Personal portfolios](https://github.com/theharithsa/project-atlas/issues/10)
- Read individual public owners through the versioned API. Independent owner caches, bounded work and visible partial results support live personal sprints, backlog, roadmaps and closed history.

## 0.3.0 · 18 November 2026

- Maintainers can add or remove shared GitHub users and organizations from Data sources through a checked settings PR. Owner changes take effect without a Firebase deployment. [Owner settings issue](https://github.com/theharithsa/project-atlas/issues/7)
- Browse and search closed issues across the portfolio or by product, sorted by GitHub closure time. History includes unscheduled issues and parent issues, with links to their sprints and complete repository history. Sprint details now open with both open and closed work. [Issue history](https://github.com/theharithsa/project-atlas/issues/8)

## 0.2.0 · 18 November 2026

- Discover open public projects in the tracked owner directories and populate sprint, backlog and roadmap views without maintaining a per-board list.
- Discover release repositories from public board items. Report availability per owner and keep empty boards visible.
- Track Atlas issues, pull requests and sprints on its own public Project. [Planning board](https://github.com/users/theharithsa/projects/5) · [Discovery issue](https://github.com/theharithsa/project-atlas/issues/5)

## 0.1.0 · 18 November 2026

First GitHub source release of the existing Project Atlas dashboard.

- Browse public product boards, current sprints, unscheduled work, planned milestones and published releases.
- Serve the public read-only feed through Firebase with shared refreshes, partial coverage reporting and source timestamps.
- Run the dashboard locally, verify changes on Linux and Windows, and contribute through issue-linked pull requests.

[Source publication issue](https://github.com/theharithsa/project-atlas/issues/1) · [GitHub releases](https://github.com/theharithsa/project-atlas/releases)
