# Release discovery and delivery evidence

## Public data path

Public owner directory → verified open board → public repository on a board item → GitHub releases and milestones → repository summary → on-demand release notes. Every step uses signed-out requests. The browser cannot supply a GitHub endpoint or credentials. Personal URLs select public owners only.

Atlas reads [published releases](https://docs.github.com/en/rest/releases/releases#list-releases), excluding drafts. A tag without a release does not count. The GitHub `prerelease` flag determines the class. Publication time comes from `published_at`. A release can be in either class at any stage. Atlas never creates a release, changes a flag, assigns a milestone or publishes an app.

The shared and owner feeds carry the first 100 summaries per repository. The original `published` field remains a stable tag projection. `latestPreRelease` is independent. `releases: []` confirms an empty list, `releases: null` means unavailable, and a non-null `nextReleasePage` signals incomplete history. The summary omits notes. Open milestones remain in `milestones` for existing clients. `closedMilestones` carries closed records. When either milestone source fails, `milestoneCoverage` is `partial`. One failed source cannot turn a missing counterpart into a confirmed gap.

The [delivery route](api.md#public-delivery-evidence) checks board membership before serving a cached response. It accepts pages 1–100 with 100 records each. The server constructs each URL locally and only reads the next-page indicator from GitHub. At the ceiling, `partial` remains true. Responses are bounded at 4 MB upstream. Long notes include 16,000 characters and a truncation flag. Use the GitHub link for the complete text. Do not render provider HTML.

The 60-second board and 180-second repository caches remain in place. Anonymous REST quota is shared with other operations. An unchanged signed-out first-page index can reuse the previous REST response for up to one hour. This saves calls on routine refreshes. Edits to older entries may take up to that hour to surface. A changed or unrecognized index causes conditional REST validation. Requests coalesce per page. At most ten release reads run per instance. The release cache retains at most 64 pages and 20 MB of serialized projections. Rate-limit responses honor reset and retry headers and reserve eight REST requests. Failed reads report limited coverage. A visibility denial drops the repository cache from release discovery. Public data previously downloaded by a visitor cannot be recalled.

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

