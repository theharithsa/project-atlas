# Project Atlas

Project Atlas gives product owners and maintainers one place to see what each team has scheduled, which issues still need a plan, what has closed, and which versions are planned, in testing or published. It reads public GitHub Projects and links each result back to its source. Anyone can use the shared dashboard or build a personal portfolio of public GitHub accounts in their browser, without signing in.

**[Open Project Atlas](https://pipeline.theharithsanotes.com/)** · [Help, privacy and reporting](https://pipeline.theharithsanotes.com/help.html) · [Current sprints](https://pipeline.theharithsanotes.com/#sprints) · [Backlog](https://pipeline.theharithsanotes.com/#backlog) · [Issue history](https://pipeline.theharithsanotes.com/#history) · [SDLC](https://pipeline.theharithsanotes.com/#sdlc) · [Builds](https://pipeline.theharithsanotes.com/#builds) · [Release roadmap](https://pipeline.theharithsanotes.com/#roadmap) · [Repository insights](https://pipeline.theharithsanotes.com/#insights) · [Activity](https://pipeline.theharithsanotes.com/#activity)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/overview-light.jpg">
  <img src="docs/images/overview.jpg" alt="Project Atlas workload terrain, current sprints and upcoming releases for three fictional boards">
</picture>

*The screenshots use fictional products and issues. The live dashboard reads the configured GitHub boards.*

## Read the dashboard

| To answer this question | Open |
| --- | --- |
| Which boards have the most open work? | On **Overview**, the tallest terrain peak has the most open issues. Select a marker or use the arrows to inspect a board, then open its name. |
| Where do I change appearance? | Use the monitor, sun and moon in the top bar for **System**, **Light** and **Dark**. Light uses a pure white workspace. Atlas remembers your choice in this browser. |
| What is in flight for one product? | Choose a product below the main navigation, then open **Work → Sprints**. Select a sprint to see its issues. |
| Which issues still need planning? | **Work → Backlog → Unscheduled** shows open work without a sprint or delivery milestone. **Board backlog** shows the source board’s Backlog and Todo statuses, including scheduled issues. |
| Which issues closed recently? | **Work → Closed issues** lists closed issues newest first. Select a product or search by issue number, title or repository. |
| How do I build my own dashboard? | Choose **My portfolio** at the top, enter GitHub users and organizations, then select **Save and view my portfolio**. Switch back to **Shared portfolio** at any time. |
| How do I share the sprint I’m looking at? | In **My portfolio**, open a product and sprint, apply your filters, then choose **Share view → Copy link**. Anyone who opens it sees that live selection. Both dashboards keep their saved settings. |
| How does a repository ship? | Choose **SDLC**, select the repository and follow the numbered stages. Inspect the work, checks and deployment evidence behind a stage. [Reading the path](docs/handbook.md#follow-a-repository-to-production) |
| Which builds failed or took the most time? | Open **Builds**. Select a timeframe, repository, workflow, branch and outcome. Switch **Run volume** to **Runtime**. Expand a run to inspect its jobs and steps. [Build metrics](docs/handbook.md#investigate-builds) |
| How many builds ran for each project? | Open **Insights → Builds by project**. Select a row to investigate individual runs for the same dates. |
| Where are issues and PRs concentrated? | Open **Insights**. Choose **Measure** and **Timeframe** to compare the issue and PR trend, repository web and ranking. Pick **Custom** to set exact dates. Select a repository and use **Trend** or **Breakdown** to inspect it and open the GitHub items. |
| Where can I see coding activity? | Open **Activity** and choose **Projects** for the selected repositories or **Developer** for a GitHub username. Select a time range from four weeks through five years. Select a month or use the calendar arrows to see daily counts. Compare **Contributions in range** with **Lifetime contributions** since the developer joined GitHub. |
| How do I change the shared accounts? | **Sources → Edit owners on GitHub** opens the shared user and organization list for a pull request. |
| What is expected to ship next? | **Releases → Upcoming** separates milestone targets from completed work. **Published** shows each repository’s latest stable and pre-release versions. **Release history** opens notes, linked work and comparisons. [Release guide](docs/handbook.md#follow-a-release) |
| Which work closed or still needs scheduling? | Use **Timeframe** at the top of Overview to select 7–365 days. The closure, sprint and upcoming release tiles open the same period in their detail views. |
| How fresh are the numbers? | The status at the top shows the last board check in India time. Open **Sources** for coverage or use the refresh button. |

While the page is visible it checks boards every minute. Atlas checks repository milestones and the public release index on demand every three minutes. Older changes can take up to an hour to appear. [Discovery and stage metadata](docs/release-discovery.md) Recent commit activity refreshes hourly on demand. Longer windows load historical years when selected. Completed past years refresh daily. Overview workload counts exclude pull requests, archived entries and parent rollups. Insights counts non-archived issues, including parents, and pull requests separately. Atlas discovers open public boards under the configured users and organizations every ten minutes. It checks for changes to the shared owner settings every five minutes while the dashboard is in use. The dashboard also tracks its own work. [Atlas sprint](https://pipeline.theharithsanotes.com/#sprints?product=theharithsa-5) · [Atlas planning board](https://github.com/users/theharithsa/projects/5) · [Dashboard guide](docs/handbook.md)

## Release v0.14.0

Follow a repository’s path from idea to production in [SDLC](https://pipeline.theharithsanotes.com/#sdlc). Open [Builds](https://pipeline.theharithsanotes.com/#builds) to inspect workflow results, timing, jobs and steps. Compare build counts across projects in [Insights](https://pipeline.theharithsanotes.com/#insights). The optional [operator functions](docs/observability.md) have a separate activation process. [Release notes](CHANGELOG.md#0140--29-december-2026) · [Release record](https://github.com/theharithsa/project-atlas/pull/56)

## Run locally

Use Node.js 22 and a network connection to GitHub. The local server uses the same public collector as the deployed site.

```sh
git clone https://github.com/theharithsa/project-atlas.git
cd project-atlas
npm ci --ignore-scripts
npm start
```

Open [localhost:4179](http://127.0.0.1:4179/). The preview reads the owner list from your local checkout. You can try different logins before proposing a shared change. [Owner settings](config/owners.json) To choose a different port, run `npm start -- 4180`. To test the application, install the locked function dependencies under Node 22 and run the suite.

```sh
npm ci --prefix functions --engine-strict --ignore-scripts
npm test
```

## How it works

The frontend uses Astryx’s Neutral theme in light and dark, CSS tokens and build-time Button and Badge components. It ships static HTML, CSS and JavaScript with self-hosted Phosphor icons and the Space Grotesk and JetBrains Mono fonts. Firebase Hosting routes `GET /api/v1/portfolio` to a Node.js function. The function lists public projects by owner, reads each open board as a signed-out visitor and discovers repositories from verified public issues and pull requests. An empty board can appear as soon as GitHub lists it. Add a public issue or PR from each repository to include its milestones and public release history. Personal mode reads individual public owners through the same collector and combines their boards and releases in the browser. The shared feed and each personal owner have independent caches. The browser never needs a GitHub token. Operators can enable an [IAM-only reader](docs/release-discovery.md#optional-private-reader) to use authenticated GitHub capacity for verified public releases and milestone pages.

Operators can enable an independent [GitHub delivery collector](docs/observability.md). Every two hours it discovers repositories in the approved account and organizations, including permitted private repositories, and sends structured delivery metadata to Dynatrace. An IAM-protected function can inspect individual build attempts. The shared owner file and personal portfolios cannot change the export scope. The dashboard continues to show public data only.

| Source | Responsibility |
| --- | --- |
| [config/owners.json](config/owners.json) | Shared GitHub users and organizations, applied after merge without a Firebase deployment |
| [site/](site/) | Themed workspace, interactive workload terrain, repository charts, contribution calendar, planning and release views |
| [scripts/build.mjs](scripts/build.mjs) | Build the pinned Astryx CSS, control markup, icon sprite and fonts for Hosting |
| [scripts/stage-hosting.mjs](scripts/stage-hosting.mjs) | Rebuild the public directory from the [reviewed inventory](scripts/site-files.mjs) with `npm run build:hosting` |
| [functions/](functions/) | Public GitHub collection, visibility checks, caching, restricted build inspection and scheduled delivery logs |
| [GitHub delivery logs](docs/observability.md) | Optional, separately deployed two-hour Dynatrace export, IAM access, secret setup, verification and recovery |
| [firebase.json](firebase.json) | Dedicated Hosting site, staged public files, function rewrite and cache headers |
| [docs/api.md](docs/api.md) | API contract, data scope, timestamps and failure behavior |
| [skills/](skills/README.md) | Contributor and service instructions, updated alongside every repository change |
| [docs/delivery.md](docs/delivery.md) | Pull request checks, release, Firebase deployment and rollback |

To report a mismatch, include the public board or milestone link, the active dashboard filter and the displayed check time. [Open an issue](https://github.com/theharithsa/project-atlas/issues/new/choose) · [Contributing](CONTRIBUTING.md) · [Security reporting](SECURITY.md) · [Release history](CHANGELOG.md)

## License

Project Atlas and the inherited App Launchpad foundation are MIT licensed. [Astryx](licenses/astryx.txt) and Phosphor Icons are MIT licensed. Space Grotesk and JetBrains Mono are distributed under the SIL Open Font License 1.1. [MIT license](LICENSE) · [Bundled notices](https://pipeline.theharithsanotes.com/generated/licenses.txt) · [Template provenance](docs/versioning.md)
