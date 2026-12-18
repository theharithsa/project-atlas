import json
import subprocess

from repo_fixture import ROOT, RepositoryTests
from check_skill_updates import check_updates, event_refs


class SkillUpdateTests(RepositoryTests):
    web = "skills/service-dashboard-web/SKILL.md"
    feed = "skills/service-portfolio-feed/SKILL.md"
    tooling = "skills/service-foundation-tooling/SKILL.md"
    docs = "skills/project-documentation/SKILL.md"

    def setUp(self):
        super().setUp()
        self.root = self.base / "atlas"
        self.root.mkdir()
        self.git("init", "-q")
        self.git("config", "user.email", "test@example.invalid")
        self.git("config", "user.name", "Atlas Tests")
        self.git("config", "commit.gpgSign", "false")
        catalog = (ROOT / "skills/catalog.json").read_text(encoding="utf-8")
        self.write("skills/catalog.json", catalog)
        for item in json.loads(catalog)["skills"]:
            self.write(item["path"], "Existing guidance.\n")
        for name in ["README.md", "site/work.js", "functions/feed.js"]:
            self.write(name, "Existing content.\n")
        self.start = self.snapshot()

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root, text=True, encoding="utf-8").strip()

    def write(self, name, content):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")

    def snapshot(self):
        self.git("add", "-A")
        self.git("commit", "-qm", "Fixture update")
        return self.git("rev-parse", "HEAD")

    def errors(self, base=None):
        return check_updates(self.root, base or self.start, "HEAD")

    def test_each_changed_service_requires_its_own_edited_skill(self):
        self.write("site/work.js", "New workspace.\n")
        self.write("functions/feed.js", "New feed.\n")
        self.write(self.web, "Verify the updated workspace.\n")
        self.write("skills/service-portfolio-feed/continuation.md", "Checked the feed.\n")
        self.write(self.docs, "Read the new guide.\n")
        self.snapshot()
        self.assertEqual(len(self.errors()), 1)
        self.assertIn(self.feed, self.errors()[0])
        self.write(self.feed, "Verify the new feed response.\n")
        self.snapshot()
        self.assertEqual(self.errors(), [])

    def test_docs_change_needs_registered_local_instructions_with_a_text_edit(self):
        self.write("README.md", "New documentation.\n")
        self.write("skills/README.md", "New index.\n")
        self.write("skills/unregistered/SKILL.md", "Unregistered instructions.\n")
        self.write(".agents/skills/app-launchpad/SKILL.md", "Bundled workflow change.\n")
        self.write(self.docs, "Existing    guidance.\n\n")
        (self.root / self.feed).unlink()
        self.snapshot()
        self.assertTrue(self.errors())
        self.write(self.docs, "Follow the updated documentation path.\n")
        self.snapshot()
        self.assertEqual(self.errors(), [])

    def test_a_continuation_change_needs_the_corresponding_skill(self):
        self.write("skills/service-dashboard-web/continuation.md", "New smoke check.\n")
        self.write(self.docs, "Related guide.\n")
        self.snapshot()
        self.assertIn(self.web, self.errors()[0])
        self.write(self.web, "Run the new smoke check.\n")
        self.snapshot()
        self.assertEqual(self.errors(), [])

    def test_renaming_source_tracks_both_services_and_checks_directory_boundaries(self):
        (self.root / "scripts").mkdir()
        (self.root / "site/work.js").rename(self.root / "scripts/work.js")
        self.write(self.tooling, "Check the new build step.\n")
        self.snapshot()
        self.assertIn(self.web, self.errors()[0])
        self.write(self.web, "The workspace imports the generated file.\n")
        self.snapshot()
        previous = self.git("rev-parse", "HEAD")
        self.write("site-notes/readme.md", "Developer notes.\n")
        self.write(self.docs, "Read the new developer notes.\n")
        self.snapshot()
        self.assertEqual(self.errors(previous), [])

    def test_only_the_candidate_side_of_a_diverged_branch_counts(self):
        self.git("checkout", "-qb", "upstream")
        self.write(self.web, "Independent upstream guidance.\n")
        upstream = self.snapshot()
        self.git("checkout", "-qb", "candidate", self.start)
        self.write("site/work.js", "Candidate change.\n")
        self.snapshot()
        self.assertIn(self.web, self.errors(upstream)[0])

    def test_pull_request_main_push_initial_push_and_empty_change(self):
        pr = {"pull_request": {"base": {"sha": self.start}, "head": {"sha": "candidate"}}}
        self.assertEqual(event_refs("pull_request", pr), (self.start, "candidate"))
        push = {"ref": "refs/heads/main", "before": "0" * 40, "after": self.start}
        self.assertEqual(check_updates(self.root, *event_refs("push", push)), [])
        self.assertIsNone(event_refs("push", {**push, "ref": "refs/heads/topic"}))
        self.assertEqual(self.errors(), [])
