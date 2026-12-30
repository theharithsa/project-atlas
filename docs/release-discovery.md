# Release discovery and delivery evidence

## Public data path

Public owner directory → verified open board → public repository on a board item → GitHub releases and milestones → repository summary → on-demand release notes. Board discovery, visibility and membership use signed-out requests. The [optional private reader](#optional-private-reader) can supply public release pages and milestone REST fallbacks. The browser cannot supply a GitHub endpoint or credentials. Personal URLs select public owners only.

Atlas reads [published releases](https://docs.github.com/en/rest/releases/releases#list-releases), excluding drafts. A tag without a release does not count. The GitHub `prerelease` flag determines the class. Publication time comes from `published_at`. A release can be in either class at any stage. Atlas never creates a release, changes a flag, assigns a milestone or publishes an app.

The shared and owner feeds carry the first 100 summaries per repository. The original `published` field remains a stable tag projection. `latestPreRelease` is independent. `releases: []` confirms an empty list, `releases: null` means unavailable, and a non-null `nextReleasePage` signals incomplete history. The summary omits notes. Open milestones remain in `milestones` for existing clients. `closedMilestones` carries closed records. When either milestone source fails, `milestoneCoverage` is `partial`. One failed source cannot turn a missing counterpart into a confirmed gap.

The [delivery route](api.md#public-delivery-evidence) checks board membership before serving a cached response. It accepts pages 1–100 with 100 records each. The server constructs each URL locally and only reads the next-page indicator from GitHub. At the ceiling, `partial` remains true. Responses are bounded at 4 MB upstream. Long notes include 16,000 characters and a truncation flag. Use the GitHub link for the complete text. Do not render provider HTML.

The 60-second board and 180-second repository caches remain in place. Anonymous REST quota is shared with other operations. An unchanged signed-out first-page index can reuse the previous REST response for up to one hour. This saves calls on routine refreshes. Edits to older entries may take up to that hour to surface. A changed or unrecognized index causes conditional REST validation. Requests coalesce per page. At most ten release reads run per instance. The release cache retains at most 64 pages and 20 MB of serialized projections. Rate-limit responses honor reset and retry headers and reserve eight REST requests. Failed reads report limited coverage. A visibility denial drops the repository cache from release discovery. Public data previously downloaded by a visitor cannot be recalled.

## Local check

Start the [local preview](../README.md) on port 4179. Read the public directory first, then use an owner and public repository from that response. Replace the example identifiers if the selection changes.

```sh
curl -fsS http://127.0.0.1:4179/api/v1/portfolio
curl -fsS http://127.0.0.1:4179/api/v1/owners/users/theharithsa/delivery/theharithsa/project-atlas/releases/1
```

The second response includes `repo`, `page`, `releases`, `next` and `partial`. A successful empty page contains `releases: []`. A missing or inaccessible membership returns 404. On 503, honor the retry header and check coverage again later.

## Optional App Launchpad convention

Place one JSON comment in the published GitHub release notes, authored by the release workflow or maintainer after verifying the actual delivery stage. A release pipeline can adopt this independently of its build tool. No changes to historic notes are necessary.

```markdown
<!-- atlas-release:v1 {"platform":"android","stage":"internal-testing","build":"42","milestone":12} -->
```

| Field | Meaning |
| --- | --- |
| `platform` | `android`, `ios`, `web`, `backend` or `other` |
| `stage` | `development`, `internal-testing`, `closed-testing`, `open-beta`, `production` or `unknown` |
| `build` | Digit string up to 16 characters. Preserve leading zeros. |
| `milestone` | Positive milestone number in this release's repository |

All fields are optional. Record a confirmed stage only. For example, an internal build pending closed-track review stays in internal testing. A rollout request, passing CI, version suffix or GitHub class alone cannot establish availability. Stage is an assertion from the publisher at the time of the release. Atlas does not query an app store. Use a new metadata version for incompatible changes.

Without a v1 comment, Atlas accepts a single exact `Release stage: Closed testing` line using one of the labels above, or an explicit Google Play availability confirmation for internal, closed or open beta testers. Unknown, duplicate or malformed declarations remain unverified. A build number may come from `Build 42` in the release title. Public issue and pull request links in release notes should use canonical, same-repository GitHub URLs.

## Private portfolio design

Private access is **not enabled**. The scheduled delivery export and IAM-only inspector are separate services. Neither serves as a dashboard fallback for private history. Never use the operator PAT, Dynatrace data, private names, counts, notes or IDs in the public paths, errors, search, analytics, screenshots or share hashes.

A future private deployment requires its own authenticated origin, service identity, rate budgets and storage. Authenticate the user server-side with a secure HTTP-only session. Use a narrowly scoped GitHub App installation for repository access. Intersect current user and installation permissions with approved inventory on every read, including cache hits. Keep installation tokens and refresh secrets in the server's secret store. Revoke or expire sessions on permission changes. Fail closed if verification fails. Return identical missing responses for inaccessible and unknown resources.

Use a separate cache keyed by tenant, user, repository ID and permission generation. Mark responses `private, no-store`, disable shared CDN caching and service-worker persistence, and prohibit public-link serialization. Audit authorization outcomes with bounded reason codes. Before enabling access, test account switching, revoked membership, transfers, cache poisoning, mixed-visibility boards, logs, exports, direct links and public/private origin isolation.

## Dashboard reconciliation

[The release model](../site/release-model.js) groups verified board repositories case-insensitively. It sorts by publication time and retains same-platform comparisons per repository. The explicit milestone number takes priority. Otherwise a unique matching version token in that repository is required. A leading `v` is optional. Pre-release suffixes and build metadata remain significant. An ambiguous match stays unresolved. The UI labels gaps only when the corresponding source has complete coverage.

Explicit platform metadata takes precedence. For older records the model checks repository name tokens and title prefixes before the version or description separator, then a consistent platform hint across that repository. Conflicting or missing hints default to Others. This heuristic never assigns a stage. Notes render as escaped text with basic emphasis and GitHub links. Atlas lists completed issues from selected board records, omits issues closed as not planned, and includes PRs linked in a matching milestone or canonical same-repository note links. Missing board items can limit coverage. A GitHub comparison spans tags and cannot establish store rollout.

The [release workspace](../site/releases.js) requests notes when a disclosure opens. It keeps at most eight validated page responses in memory for three minutes. Older summary pages belong to the current repository snapshot and are discarded when the source capture changes. A shared hash carries filters and display size, never the notes or an authorization decision. [User guide](handbook.md#follow-a-release)

## Directory quota recovery

The board directory normally refreshes after ten minutes. When GitHub explicitly limits REST capacity, Atlas pauses REST requests until the reported reset. For up to one hour after successful discovery, Atlas can reuse the list of board addresses for the same owner and account type. It fetches each board again signed out and verifies the number, owner, visibility and open state before using any items. Sources shows a coverage warning because new boards may be missing. On a shared cold start or after address expiry, the signed-out GitHub Projects web index can supply up to 30 candidate links from its first page per configured owner. Coverage is explicitly partial. Every candidate must pass the same live board verification. Unrecognized or empty index markup cannot establish a complete directory. A personal directory with no cache stays unavailable during a quota pause. A visibility denial never extends the lifetime of cached data.

## Optional private reader

The public dashboard never receives a GitHub credential. The feed discovers public board items signed out. For repositories within the operator scope, `atlasPublicFeed` can use Google workload identity to call the IAM-only `atlasReleaseReader` in the existing portfolio feed codebase. The reader binds only `ATLAS_GITHUB_PAT` through Firebase Secret Manager. It has no Hosting rewrite. The feed cannot invoke private inspection through this route. Keep job recovery and the scheduled export independent.

The internal POST at `/` accepts a repository slug, `kind` of `releases` or `milestones`, page 1–100 and either an optional release ETag or a milestone state of `open` or `closed`. It accepts no endpoint, headers or arbitrary parameters. Both processes enforce an operator owner allowlist and field projection. Each request is limited to 100 records and 4 MB upstream. Error bodies never contain provider details.

1. Check the signed-out releases index for the exact owner, repository and numeric ID.
2. Verify the same repository’s ID, canonical name, `private: false` and `visibility: public` before and after the authenticated page read, including conditional 304 responses. Never follow redirects.
3. Exclude drafts and project only public fields. Drop author, reaction, asset, permission and other nested records. Public notes and milestone text are publisher-controlled. GitHub content already published in a public record is inherently public. Previously downloaded data cannot be revoked.
4. If an authenticated read is unavailable, discard its response. An independent signed-out request may still succeed. Never substitute private data, interpolate provider errors or turn failure into a confirmed empty list.

The reader has a rolling 1,200-call hourly budget per warm instance, including identity checks. Each successful page costs three authenticated REST calls. It backs off on throttling and reserves capacity for other account activity. Restarting an instance resets its local counter. GitHub enforces the account-wide limit. The PAT cannot eliminate [GitHub rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). Directories, the public web index and unrelated API endpoints keep independent availability constraints. [Activation and rollback](delivery.md#release-reader-activation)
