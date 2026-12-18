# Working on Project Atlas

Read the [App Launchpad skill](.agents/skills/app-launchpad/SKILL.md), the [product overview](README.md) and the [service inventory](docs/services.md). Use the matching service skill and its continuation before changing the interface, feed or delivery tooling.

- Reuse an issue and work through a checked pull request to `main`. Keep technical decisions tied to actual code and verification. [Delivery](docs/delivery.md)
- Preserve the shared [owner settings](config/owners.json), automatic discovery of open public boards and credential-free browser and feed. Keep raw exports and provider credentials outside Git and Hosting.
- Exercise the relevant behaviors and the integrated check. Update the relevant `skills/<name>/SKILL.md` in every pull request, including dependency and documentation updates. Update each affected service skill and link the edits in the PR. [Skills index](skills/README.md) [Testing](docs/testing.md)
- Treat GitHub source publication, Firebase deployment and runtime verification as separate results. Use the configured Firebase site and function codebase for authorized releases.
