# Project Atlas skills

Every Project Atlas pull request updates the relevant `SKILL.md` in this directory. Record the instruction a future maintainer will need, such as how to use a changed contract, check a new behavior or verify a dependency upgrade. Link the edited skill in the PR so the change is easy to review.

| When the update affects | Skill to open |
| --- | --- |
| The dashboard, workload terrain, navigation, metrics or static assets | [Dashboard web](service-dashboard-web/SKILL.md) |
| GitHub discovery, owner settings, caching or the public API | [Portfolio feed](service-portfolio-feed/SKILL.md) |
| Build tools, preview routes, CI or repository automation | [Repository tooling](service-foundation-tooling/SKILL.md) |
| A contributor workflow, guide or test procedure | [Implementation](project-implementation/SKILL.md), [documentation](project-documentation/SKILL.md) or [testing](project-testing/SKILL.md) |

Use the catalog to find other workflows and each service’s owned paths and continuation file. Update each affected service skill in the same PR. Put verification and handoff evidence in its continuation, and update ownership or entrypoints in the catalog when they change. [Service catalog](catalog.json) · [Service inventory](../docs/services.md)

The foundation check compares the actual skill-file edits with the changes proposed by the PR, including dependency updates. For a local check of committed work, run `python3 scripts/check_skill_updates.py --base origin/main` from the repository root. Review the new instructions alongside the implementation. [Testing](../docs/testing.md) · [App Launchpad workflow](../.agents/skills/app-launchpad/SKILL.md)
