# Dashboard guide

Use the top navigation to open **Overview**, **Work**, **SDLC**, **Builds**, **Releases**, **Insights** or **Activity**. The selectors below it set the portfolio and product across those destinations. Choose a different product while viewing a backlog or release plan to see the same view for that product. **Sources** opens owner settings and feed coverage. [Open the live dashboard](https://pipeline.theharithsanotes.com/)

## Choose an appearance

The three controls at the right of the top bar are **System** (monitor), **Light** (sun) and **Dark** (moon). Light uses a white canvas for the dashboard, forms and menus. System follows the device and updates when its appearance changes. Choosing the sun or moon saves an override in this browser. Choose the monitor to follow the device again. A shared link leaves the recipient’s appearance choice to them. With reduced motion enabled, Atlas opens directly into the dashboard and map rotation changes the view immediately.

## Explore the workload terrain

While Atlas checks GitHub, an empty survey grid marks the loading state. The data appears when that request completes.

Open **Overview** and choose **All products**. Each marker represents a discovered board. The tallest peak has the most open leaf issues. Heights use a square-root scale across the whole portfolio so smaller workloads remain visible. The selected marker shows the exact count. A board with zero open issues has a marker at ground level.

Select a marker or use **Inspect previous board** and **Inspect next board** beneath the map. Each sheet holds six boards, and the arrows reach the entire portfolio, starting with the busiest. **Rotate terrain 90 degrees** lets you see peaks that overlap from one angle. Select the board name beneath the map to open its delivery overview with the current timeframe.

## Use a personal portfolio

**Shared portfolio** is the default on a new browser. Open the portfolio selector in the top bar and choose **My portfolio**. An empty personal list opens **Sources**. [Open settings](https://pipeline.theharithsanotes.com/#sources)

1. In **My portfolio owners**, enter GitHub account logins under **GitHub users** or **GitHub organizations**. Separate multiple logins with commas. For example, try `octocat` under users and `vitejs` under organizations. You can track up to 12 accounts across both lists.
2. Choose **Save and view my portfolio**. Open **Work** to explore sprints, backlog or closed issues, or open **Releases** to see milestones and publications. Public projects are discovered for each account, including owners outside the shared settings. An account with no open public boards contributes zero products.
3. Change the selector to **Shared portfolio** to see the maintained dashboard again. Your personal list is available when you switch back or reload. To update it, open **Sources**. To remove every entry, use **Clear list**.

Your browser stores the list and selected mode on this site. Each feed request carries one public GitHub login and its account type. A different browser starts with its own settings. If browser storage is unavailable, selections last for the current tab session. An ordinary page URL opens with the recipient’s saved portfolio. Use **Share view** to include your owner selection.

If an owner fails, check the login and its type in **Sources**. The dashboard can show other available owners and identifies missing coverage. You can edit your list or switch back to shared even during a complete outage.

## Share the current view

In **My portfolio**, open the product, sprint and issue filter you want someone to see. Choose **Share view → Copy link**. You can also select and copy the address directly. The link includes the selected users and organizations, current page, product and filters, including an issue search and its page. Anyone with the link can read these selections. GitHub data stays live, so counts and issue ordering can change.

Recipients see **Linked portfolio**. They can follow links within the portfolio, reload it, or select **Return to my dashboard** to restore their own selection. If a project or sprint has disappeared, Atlas identifies it as unavailable. [Example linked sprint](https://pipeline.theharithsanotes.com/#p/1/theharithsa/-/sprints?product=theharithsa-5&sprint=eb6c9abc&show=closed)

## Read the overview metrics

Current sprints and upcoming releases appear directly below the workload terrain. Use **Timeframe** at the top of Overview to choose 7, 14, 30, 60, 90 or 365 days. The default is 30 days. Closure and sprint periods end on the dashboard’s date in India. The release period starts on that date and extends forward by the same number of calendar dates. Clicking a tile carries the timeframe to its detail page.

| Tile | What it measures and where it opens |
| --- | --- |
| Closed in the selected timeframe | Unique board issues with a GitHub closure timestamp in the selected calendar dates. Opens those issues in Work → Closed issues. |
| Open in sprint windows | Open leaf issue assignments in sprints that overlap the selected dates. Opens those windows in Sprints. |
| Sprint completion | Closed leaf issue assignments divided by all leaf issue assignments in the matching sprint windows. |
| Dated releases | Versioned GitHub targets due in the forward window. Opens the same dates in Releases → Upcoming. |
| Open work and unscheduled backlog | Live counts for the selected boards. The tiles open the matching backlog filters. |
| Needs a sprint | Open leaf issues with a delivery or planning milestone and no assigned sprint. Opens the Milestone only backlog. |
| Undated releases | Open version milestones without a due date, including those with all work closed, counted once per repository milestone. Opens the matching roadmap filter. |

The header counts currently discovered open public boards and unique linked repositories. Atlas checks tracked GitHub owner directories every ten minutes. New empty boards contribute to the board count. A repository counts after the feed can verify a linked public issue or pull request.

## Compare repositories

Open **Insights** with **All products** or choose a single product. The repository web and ranking show work on those public boards by everyone who contributed. They exclude archived items. A parent issue counts as one issue. An item listed on several boards counts once. Work outside the selected boards is absent.

Use **Measure** and **Timeframe** for the trend, repository web, ranking, breakdowns and GitHub items. Insights inherits the Overview window or starts with 30 days. Choose a rolling preset from 7 to 365 days, **All time** for all dated activity on these boards, or **Custom** for fixed dates.

For a custom timeframe, choose **Start date** and **End date** and select **Apply dates**. Both days count in India time. Choose the same date twice for a single day. The end date can be as recent as the latest board check. For example, 14–20 December compares with 7–13 December. **Edit dates** reopens the selection. Cancel or Escape keeps the current view. A shared custom range stays fixed as the dashboard refreshes.

| Measure | Which items count? | What do the rings show? |
| --- | --- | --- |
| Closed & merged | Issues closed in the window, including closures without a planned fix, and merged PRs with a closure date in the window. PRs closed without merging are excluded. | Elapsed time from opening to closure or merge. |
| Opened | All issues and PRs created during the window, even if they later closed. | Current state, including unmerged closures. |
| Still open | Items created during the window that remain open at the latest check. | Age in India calendar days. |

Hover or tap the trend, or focus it and use the arrow keys, Home and End. Blue circles represent issues. Orange diamonds represent PRs. The signed numbers compare totals with the preceding period of equal length. The current day is partial. Comparisons are hidden for All time and incomplete coverage. Buckets use India time, including the first and last dates. Each item contributes at most one event per measure. Reopen history is unavailable. Missing dates are reported and excluded.

Each spoke represents a repository. The web uses a square root scale so smaller repositories remain visible. The outside ring shows the largest individual count in the group. The ranking uses linear bars and sorts by the sum of both counts. On a phone, match the spoke number to the ranking. Groups show up to 20 repositories at a time. With fewer than three, **Work mix** shows the split directly.

Select a spoke, ranking row or repository in the menu, then use **Trend** or **Breakdown** to inspect it. The web and ranking stay visible for comparison. Clear the selection to see totals across all groups. Filter GitHub items by state, then follow a title to the original item. In **My portfolio**, **Share view** carries the repository, measure, timeframe and item filters.

## Follow a repository to production

Select a product and open **SDLC**. Choose a repository if the board covers several. The numbered flow connects the stages in order. Select an icon or press Enter to inspect that stage. On narrow screens the stages stack above the inspector.

**Idea** and **Plan** separate unscheduled and planned issues. **Develop** uses in-progress board statuses. **Review** includes open pull requests and work marked for review. An item on multiple selected boards counts once. The build stage opens recent checks and a link to **Builds**. Select **Production** to inspect the latest reported environment status. A successful deployment alone cannot establish live health.

Atlas uses the repository’s [optional path file](../.github/atlas-sdlc.json) on its default branch when available. Otherwise it displays the App Launchpad reference path. A pre-production branch, workflow, environment or board status adds a verification stage. Mobile repository or workflow names suggest a distribution gate. These are process cues. The flow combines current evidence from independent sources and cannot trace every issue to a specific deployment. Use the source links to check individual work. Unverified production means GitHub did not supply a matching public status. Check the release record or ask the delivery owner for manual and store rollouts.

## Investigate builds

1. Select **Insights → Builds by project**. The same timeframe applies across projects. Each row includes all linked repositories. If two projects share a repository, their counts overlap. The portfolio total counts each run once.
2. Select a row to open **Builds**. Choose **Timeframe → Custom** for inclusive dates in India time. The run creation date controls inclusion. Select **Workflow** to compare individual workflows, **CI & builds** for automated build and test names, or **All workflows** to include administrative jobs and deployments. The default grouping uses workflow names and file names, so a custom workflow may require an explicit selection.
3. Filter by branch and outcome. Switch **Run volume** to **Runtime** to compare time spent across dates. Focus or hover over a bar for the breakdown. Select a run and then a job for the latest attempt, timing, revision, steps and a GitHub link. GitHub may require sign-in for raw logs.
4. A partial result counts only loaded runs. Choose **Load older runs** to extend coverage, **Retry missing** after a source error or shorten the dates if the GitHub history limit is reached. A dash means data is missing. GitHub Actions covers public runs only. Local builds and external CI are outside this dashboard.

The pass rate divides successful runs by successful plus failed runs. Failed includes timeouts and startup failures. Active, cancelled, skipped and other outcomes stay outside that denominator. The runtime tiles sum GitHub’s reported durations for timed completed runs, including concurrent runs. **Failed runtime** is the portion spent on failed runs. Overlapping failures can exceed elapsed wall time. This metric cannot measure service downtime or billing. The mean, median, nearest-rank 95th percentile and maximum use the same timed sample. The same run ID counts once after a retry. A later retry can change the displayed result.

## Explore coding streaks

Open **Activity** in the main navigation or **Explore activity** on Overview. **Projects** counts default-branch commits in the selected boards’ public repositories. A repository on two boards counts once. **Developer** accepts a GitHub username and uses GitHub’s public commit search across repositories. GitHub must associate the commit author with the chosen account. The product filter continues to apply to the delivery tiles while the developer search follows the username across GitHub. [How GitHub searches commits](https://docs.github.com/en/search-github/searching-on-github/searching-commits)

Use **Time range** to choose four weeks, three or six months, or one through five years. Every window ends on the dashboard date. For example, **5 years** on 18 November 2026 covers 19 November 2021 through 18 November 2026, including leap day. In longer views, the year rows show totals for each month and shade months by daily average. Select a month or use the previous and next arrows above its Monday-first calendar. Tab into the current day and use the arrow keys to move one day or one week. Share view includes the range, selected month and streak measure. Earlier links to the streak on Overview open Activity with their original settings. [Five-year Atlas project history](https://pipeline.theharithsanotes.com/#activity?product=theharithsa-5&range=5y)

**Total commits** counts public default-branch commits using the committed date in India time, including merges. The developer’s **Contributions in range** adds the exact daily counts from the public profile calendar for the selected dates. GitHub applies its own rules for eligible commits, issues, pull requests, reviews and other events. A profile may also publicly display anonymous counts of private contributions. **Streak based on** lets you switch between commits and profile contributions. [GitHub’s contribution rules](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference) · [Five-year developer contributions](https://pipeline.theharithsanotes.com/#activity?activity=developer&developer=theharithsa&range=5y&metric=contributions)

**Lifetime contributions** covers the public profile calendar from the day the developer joined GitHub. The tile shows that date beneath the count. Changing **Time range**, opening a month or switching **Streak based on** keeps the lifetime figure for that developer. Enter another username to see that account’s lifetime. Older accounts load in batches. While history loads, the tile shows how many years have been checked and marks a positive subtotal **≥**. A fully checked account with no visible contributions shows **0**. [Open the developer view](https://pipeline.theharithsanotes.com/#activity?activity=developer&developer=theharithsa&range=5y&metric=contributions)

The current streak can end yesterday while today is still open. The longest streak and active days cover the selected dates. Check the coverage line while older years load. A hatched date has unknown activity. **≥** marks a confirmed minimum and a dash means the available data cannot establish a number. GitHub rate limits can delay the commit total after the profile total is already available.

## Change the shared portfolio owners

1. Select **Shared portfolio**, then open **Sources → Shared portfolio owners → Edit owners on GitHub**. Sign in to GitHub to propose a change. The two lists contain account logins, as shown in GitHub profile URLs. [Live settings](https://pipeline.theharithsanotes.com/#sources) · [Shared file](../config/owners.json)
2. Add or remove logins in `users` and `organizations`. Keep both arrays. Either may be empty, and two empty arrays produce an empty dashboard. Repeated logins of the same type count once. Assign each login to exactly one type.
3. Open a pull request. A repository maintainer can merge it after the checks pass. The merged list applies to everyone. While the dashboard is in use the feed checks for changes every five minutes. GitHub and dashboard caching can add a short delay. Settings-only edits take effect without a Firebase deployment. [GitHub file editing](https://docs.github.com/en/repositories/working-with-files/managing-files/editing-files)

For example, this file would track one personal account and one organization. Replace each example login with your own.

```json
{
  "users": ["octocat"],
  "organizations": ["github"]
}
```

## Add a product

1. Create a GitHub Project under a configured user or organization, set its visibility to public and leave it open. Atlas checks those owners’ directories every ten minutes while the dashboard is in use. The visible tab polls the feed every minute.
2. Add a public issue or pull request from each repository the board tracks. That gives Atlas a verified link to the repository’s milestones and published releases. An empty board appears with zero items. A repository by itself does not create a product.
3. Use a native iteration field for sprints. Assign planned work to a sprint and leave unscheduled issues in Todo or Backlog. Set dates on GitHub release milestones when the team has agreed on a target.

Select the product in Atlas to follow its work. Project Atlas uses the same discovery path as every other board. [Atlas sprints](https://pipeline.theharithsanotes.com/#sprints?product=theharithsa-5) · [Atlas backlog](https://pipeline.theharithsanotes.com/#backlog?product=theharithsa-5) · [Atlas roadmap](https://pipeline.theharithsanotes.com/#roadmap?product=theharithsa-5)

## Follow a sprint

Open **Work → Sprints**. Use **Sprint window** to switch between current, upcoming and past sprints. A timeframe selected on Overview also appears here. Current sprints with open work come first. Select a row to inspect its dates, closure and issues alongside the list. On a phone, selecting a row opens the detail. Use **Back to sprints** to return to the same window and product selection.

The issue list opens on outstanding work, or on closed issues for a finished sprint. Choose **All**, **Open** or **Closed**, search by title, number or repository, then select an issue to open it on GitHub. Opening a sprint from **All products** keeps the other boards available. Sprint membership follows the board’s native iteration ID. Both boundary dates count in Asia/Kolkata.

![Sprint dates, closure and searchable issue rows for a fictional product](images/sprint.jpg)

## Interpret the backlog

**Unscheduled** includes open leaf issues with a Backlog, Todo or missing status, no sprint and no delivery milestone. Intake milestones such as Backlog triage can still appear here. **Milestone only** is useful for scoped work that still needs a sprint. **Board backlog** mirrors the board’s own Backlog and Todo statuses. An item can therefore appear in its assigned sprint and in Board backlog.

## Find closed work

Open **Work → Closed issues** for the whole portfolio or select a product to narrow it. Search by title, issue number, repository or closure reason. Each row links to the issue and its product or sprint. An issue on several selected boards appears once with links to each membership. [Portfolio history](https://pipeline.theharithsanotes.com/#history) · [Atlas history](https://pipeline.theharithsanotes.com/#history?product=theharithsa-5)

History includes closed parent issues and issues that never had a sprint. The newest closures appear first using GitHub’s closure timestamp, displayed in India time. If GitHub supplies a reason, such as **Not planned**, the row shows it. Rows with no closure date appear last. When GitHub reopens an issue, it leaves the closed list on refresh. **Repository history** links to GitHub’s full closed-issue list for each represented repository, including issues archived on or removed from the board.

## Follow a release

Anyone can follow public releases without signing in. Choose a product at the top of Atlas and open **Releases**. On a phone, open **Filters** to change the repository, platform or dates.

1. Start in **Upcoming**. Planned work with no target date appears under **Unscheduled**. **Completed** includes closed milestones and open milestones with every linked item closed. Check **No matching release** for completed work awaiting a GitHub publication. Expand **Published** to see matched milestones. A date here is a GitHub target, even when it has passed. Change **Scope** to include planning milestones.
2. Open **Published**. Each repository has independent stable and pre-release versions. Select a tag to open GitHub or the count to explore its history. Type, stage and publication date filters show the latest matching versions. A stable GitHub release alone does not establish production availability. **Unknown** means Atlas found no confirmed stage declaration. [How evidence is interpreted](release-discovery.md)
3. In **Release history**, choose a date range. Both dates count in India time. Open **Release notes & linked work** to read notes and find completed issues or PRs. Select **Compare** to see changes from the previous loaded version on the same platform in that repository. Select the unmatched count to isolate publications without milestones. Use **Show more** to continue through loaded history.
4. If a repository has more pages, choose **Load older releases**. Empty repositories and unavailable sources are labeled separately. Missing source data limits totals and can hide matches. Try **Reset** for an empty selection, check **Sources** and retry after the next refresh for an unavailable source. Shared links retain filters. Load additional pages again after reopening.

On **Overview**, the **Release activity** strip counts publications within the selected timeframe, including pre-releases. Its weekly rate equals the publication count times seven divided by the selected calendar days. The distribution counts releases by platform. Expand **Versions and next targets** on larger portfolios. Set the product selector to see its combined rate and repositories. The latest versions, last publication date, days since publication, next target and percentage of version scope closed use all available history. The next target prefers a future dated version and falls back to an unscheduled plan. Scope weights each issue and PR in version milestones equally. No assigned work shows a dash. Shared repositories count once.

Use **My portfolio** to share a filtered release view of public boards. The shared link carries the public selection and filters. It never grants access to a private repository.

## Investigate a discrepancy

Use the board check time in the top bar and check the selection under **Sources**. A partial feed lists unavailable sources and totals cover the sources that responded. During a temporary full outage an open page retains its previous timestamped view for up to ten minutes. The page retries when it regains visibility or network connectivity. [Source links and counting rules](https://pipeline.theharithsanotes.com/#sources)
