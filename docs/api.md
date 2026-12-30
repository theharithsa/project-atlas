# Public portfolio API

`GET /api/v1/portfolio` returns the public portfolio as JSON. `HEAD` returns the response headers. The route accepts an empty query string and has no authentication requirement. [Inspect the live response](https://pipeline.theharithsanotes.com/api/v1/portfolio)

| Field | Meaning |
| --- | --- |
| `schemaVersion` | Response contract version, currently `1`. The application release version is tracked separately. |
| `capturedAt`, `asOf`, `timezone` | Board check instant in UTC, corresponding calendar date and IANA time zone. |
| `projects[]` | Board key, title, owner, GitHub URL, optional health update, repositories represented by verified public items, iteration windows and published items. Iteration IDs are scoped to their board. |
| `projects[].items[]` | Public issue or pull request URL, title, number, repository, state, status, priority, size, sprint ID, milestone, rollup and permitted parent reference. Missing optional values are null. |
| `projects[].items[].createdAt` | Optional UTC ISO 8601 creation instant of a public issue or PR, null if unavailable. Board membership and edit dates are never substituted. |
| `projects[].items[].closedAt`, `reason` | UTC ISO 8601 closure instant for a closed issue, closed PR or merged PR, null if unavailable or open. The native closure reason is uppercase when available. A merged PR is identified by its state. The timestamp is the source closure event. |
| `sourceSettings` | Shared endpoint only. Active `users` and `organizations` arrays and their `refreshSeconds` (300). A configured empty portfolio returns both arrays empty and no projects. |
| `repositories` | Map keyed by owner/repository. Each entry has its own check time, open and closed milestones, coverage flags, and the first page of public [release summaries](release-discovery.md). |
| `repositories[slug].activity` | Optional 28-day aggregate for the verified public repository’s default branch. The activity contract below also applies to a developer lookup. |
| `unavailable[]` | Source label and bounded explanation for a board or repository whose data could not be included, or a warning that the last validated owner list is in use. |
| `directoryOwners`, `directoryRefreshSeconds` | GitHub owners in scope and the membership refresh period in seconds (600). These fields were added in 0.2.0. |
| `boardRefreshSeconds`, `repositoryRefreshSeconds` | Normal refresh periods for board contents and release metadata (60 and 180 seconds). |

## Select a personal owner

`GET /api/v1/owners/users/{login}` and `GET /api/v1/owners/orgs/{login}` each return one owner’s public portfolio in the same schema. Both support HEAD and use the same product, repository, sprint, history and visibility rules as the shared feed. Use a GitHub login of up to 39 characters. Casing is ignored for lookups. These routes require an empty query string and use anonymous GitHub reads. [Public organization example](https://pipeline.theharithsanotes.com/api/v1/owners/orgs/vitejs)

The browser makes at most two concurrent owner reads and combines results by board key and repository. It uses the oldest successful check for portfolio freshness and the newest available release record for each repository. A valid empty directory returns 200 with zero boards. GitHub’s missing directory response maps to 404 with `public_owner_unavailable`. A temporary upstream failure or busy function returns 503 with a retry interval. Partial results carry warnings. Individual GitHub owner lookups can appear in infrastructure request logs. The service stores no per-visitor owner lists.

Each function instance coalesces duplicate reads, retains up to 16 individual owner caches and runs up to two personal refreshes at once. A personal refresh has a 45-second and 160-request upstream budget. Completed boards can be returned with a coverage warning when a limit is reached. Cold personal REST reads pause when GitHub reports ten or fewer remaining anonymous requests. The shared feed has an independent cache and can still use the remaining allowance.

## Read public commit activity

`GET /api/v1/developers/{login}/activity` returns `{login, activity}` for one validated public GitHub login. HEAD returns headers. The route accepts an empty query string. The developer feed uses anonymous commit search with the public visibility, author login and committed-date qualifiers. A completed search with no matches yields an empty count map. Its coverage describes the public search index. [GitHub commit search](https://docs.github.com/en/rest/search/search#search-commits)

Both activity sources provide `start` and `through` as inclusive India dates, `checkedAt` as a UTC instant, `days` as a map of dates with observed commit counts, and `status` as `complete`, `partial` or `unavailable`. An omitted date is zero only when covered by a complete result. Partial counts are lower bounds and an unavailable result carries no counts. The repository collector counts unique commit hashes per public repository. Developer search counts each distinct hash for that author once across results. Responses contain date counts only. [GitHub list commits API](https://docs.github.com/en/rest/commits/commits#list-commits)

Checks use at most three pages of 100 commits per repository and six per developer. Repositories and developer lookups have separate, bounded in-memory caches. A complete result is reused for up to an hour, and incomplete results retry after five minutes on demand. The window advances at India midnight. GitHub's search rate limit is handled independently of the board directory quota. The public developer endpoint also supports a 200 response with unavailable coverage during an upstream outage. [Activity collector](../functions/activity.js)

### Calendar-year history

The following credential-free GET and HEAD routes load on demand. Each accepts one calendar year from the current India year or its five predecessors, which allows a rolling five-year window to cross six calendar years. They require an empty query string.

| Route | Response |
| --- | --- |
| `/api/v1/developers/{login}/contributions/{year}` | `login`, `year`, `metric` and `activity`. Each count comes from the exact daily value on the signed-out GitHub contribution calendar. GitHub controls attribution and visibility. |
| `/api/v1/developers/{login}/commits/{year}` | The same envelope for public commit search. Counts use the committed timestamp in India time and deduplicate hashes across search results. |
| `/api/v1/owners/{kind}/{login}/projects/{number}/commits/{year}` | Use `users` or `orgs` as the kind. Returns the verified public board key, year and `repositories` map. Each repository listed by that board has its own activity record. Unknown public boards return 404 or a retryable 503 if the owner feed has incomplete coverage. |

Each annual record uses the existing calendar fields and adds `retryAfterSeconds`. Current years stop at the date of the check. The interface clips the first and last year to the selected window and merges repeated repositories only once. It sums the public profile’s original calendar dates for contribution totals. Commit and contribution dates can differ under GitHub’s attribution rules. [Public contribution criteria](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference)

Repository history pages are pinned to the initial public default-branch revision. Commit search splits intervals above GitHub’s 1,000-result ceiling into disjoint time windows. Each function instance coalesces duplicate lookups, retains progress across bounded reads and resumes after upstream rate limits. Requests expose aggregates, coverage and retry intervals. Partial totals are lower bounds. A single source year with 25,000 distinct observed commits can be capped. Current completed years refresh hourly and closed years daily. [History collector](../functions/history.js) · [Example annual count](https://pipeline.theharithsanotes.com/api/v1/developers/theharithsa/contributions/2024)

The share link stores typed owners and route filters in the URL fragment. A recipient requests the existing public owner feeds and can browse the temporary portfolio without a settings write. The server never needs a combined owner list or an issue search term to build a link. [Sharing guide](handbook.md#share-the-current-view)

## Shared settings and discovery

The shared owner scope comes from [config/owners.json](../config/owners.json) on the public default branch. The function reads a fixed GitHub URL anonymously and validates both lists. It checks again on demand after five minutes. During a settings outage, a previously validated list less than ten minutes old is usable with a warning in `unavailable`. A cold instance or an expired list produces a retryable 503. A valid empty configuration returns 200 without a directory request. [Settings reader](../functions/owner-settings.js)

Atlas paginates the public GitHub Projects REST directory for each owner. It rechecks board visibility, owner and number during every board refresh. Closing a board or making it private removes it when the public source reflects that change. A directory outage appears in `unavailable`. A successful empty directory contributes zero boards. A complete directory outage produces a retryable 503. [GitHub Projects REST API](https://docs.github.com/en/rest/projects/projects)

The collector derives repository membership from public issues and pull requests, including closed work. It verifies the public repository flag, repository slug and canonical item URL before it includes an item or uses the repository for releases. An empty board has empty repository and item arrays. A parent reference requires a repository independently verified on the same board. Draft planning items and restricted content are omitted. It uses GitHub’s public web representations, which can change independently of its documented REST API. Milestones use a public REST fallback when the web representation is incomplete. The browser cannot select an arbitrary upstream URL or repository.

| HTTP result | Client behavior |
| --- | --- |
| `200` | Use the data and inspect `unavailable` for partial coverage. Successful board responses are cached up to 60 seconds, partial responses up to 20 seconds. |
| `404` | Check the path and remove query parameters. For a personal owner, verify its login and account type. Product and sprint filters belong in the page URL fragment. |
| `405` | Use GET or HEAD. |
| `503` | The feed could not read the public boards. The error code is `github_unavailable` and the function sends `Retry-After: 30` and disables response caching. |

Cloud and local previews share the settings validator and collector. The local preview reads the owner file in its checkout. The local server exposes the same single-owner paths using a lightweight HTTP adapter and reports `source_unavailable` for an upstream failure. There is no durable application database or user write endpoint.

### Lifetime profile contributions

`GET /api/v1/developers/{login}/contributions/lifetime` returns the developer login and a `lifetime` summary. It also accepts HEAD and requires an empty query string. For example, the [live lifetime total for theharithsa](https://pipeline.theharithsanotes.com/api/v1/developers/theharithsa/contributions/lifetime) includes every published calendar date from GitHub’s UTC account creation date through the dashboard’s current date. The selected chart range is independent.

The summary includes inclusive `start` and `through` dates, `total`, `status`, `yearsChecked`, `yearsTotal` and `retryAfterSeconds`. A `complete` total includes verified empty years. `partial` reports a confirmed minimum and `unavailable` has a null total. Follow the retry interval for an unfinished history. The function reads public account metadata and reuses the same signed-out year calendars as the chart. It returns only the aggregate and coverage. A missing developer or organization login returns 404. A temporary account lookup failure or a busy collector returns 503. [GitHub user lookup](https://docs.github.com/en/rest/users/users#get-a-user) · [Contribution visibility](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference)

## Public delivery evidence

The [v1 delivery contract](delivery-api.json) extends the anonymous owner routes. Use GET or HEAD under `/api/v1/owners/{users|orgs}/{login}/delivery/{repoOwner}/{repo}/`. The server resolves the owner again and requires the repository on an open public board in that directory before reading any cached result. No custom upstream URLs, credentials, query fields, writes, raw logs, artifacts or private job output are accepted.

- `runs/{from}/{through}/{page}` reads public GitHub Actions runs created within inclusive India dates. Use ISO dates or `all` for the start. Page numbers start at 1. Each response covers up to four consecutive GitHub pages. Continue with the returned `next` value. A partial page or a provider limit never establishes a complete total. Distinct run IDs count once, including reruns under the same ID. Durations are GitHub’s displayed run times in seconds. Missing times stay null.
- `flow` reads the optional [repository profile](../.github/atlas-sdlc.json) from the public default branch and returns default and active branch names, workflow names, recent runs and the newest reported deployment status per observed environment in a bounded public sample. Missing sources remain null. An environment record is evidence for that deployment only. A published release or green build alone cannot establish production status.
- `releases/{page}` returns published stable and pre-release records with plain-text notes, release evidence, a nullable next page and a partial flag. Pages 1–100 contain up to 100 records. No query parameters. A missing repository returns 404. A provider failure or rate limit returns 503 with retry guidance. [Metadata and privacy](release-discovery.md)
- `jobs/{runId}` reads up to 100 latest-attempt jobs for that repository and run. Records include step outcomes and timestamps. Use the original GitHub run for additional jobs and logs.

Unknown routes, invalid dates, unlisted repositories and missing owners return 404. Other methods return 405. Capacity and upstream failures return 503 with Retry-After. The function coalesces identical reads, caps concurrent requests and caches bounded, projected data in memory. Client requests are read-only snapshots. Provider request logs are the audit boundary. The browser sends no telemetry. The public feed uses in-memory caches.

If enabled, a 403 or quota response for jobs can trigger a private, workload-authenticated lookup of the same public projection. The server verifies public board membership and the inspector checks repository visibility before and after the read. A failed lookup preserves the original error and retry information. The [restricted API and worker contract](observability.md) describes the separate operator paths, credentials and checkpoint store. Neither function has a Hosting rewrite.

### Repository SDLC paths

To define a repository’s own delivery order, copy the [Atlas example](../.github/atlas-sdlc.json) to `.github/atlas-sdlc.json` on that public repository’s default branch. Use version 1 and an ordered list of unique stages. Start with `ideas` and include `plan`, `code`, `review`, `ci`, `merge`, `release` and `prod`. Optional stages are `pre`, `store`, `approve`, `deploy`, `monitor` and `rollback`. Each stage has a key and 1–200 characters of plain-text guidance. Keep the file under 8,192 characters. Invalid or absent files use the inferred App Launchpad path. Open board items awaiting pre-production verification still appear. The file controls ordering and guidance only. It cannot assert deployment success.

The GitHub Actions source is the signed-out workflow list. Each batch covers up to four pages through page 100. Totals at the source ceiling of 2,500 workflow runs remain partial. The server checks at most six concurrent delivery keys and retains at most 120 entries for one minute, or three minutes for a flow. Browser run batches are reused for five minutes. The flow checks the default branch, up to 20 active branches, the first page of workflow runs and up to four persistent environments from the latest 50 deployments. Missing deployment status, absent timings and incomplete runs remain distinct from zero. Upstream responses are capped at 4 MB each.

Public release and milestone response shapes stay unchanged when the [IAM-only reader](release-discovery.md#optional-private-reader) is enabled. Only the server chooses upstream credentials. There is no public reader route, owner-supplied GitHub endpoint, or browser token parameter.
