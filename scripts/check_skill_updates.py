"""Require checked-in skill instructions for the work in a Project Atlas change."""
import argparse
import json
import os
from pathlib import Path, PurePosixPath
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def git(root, *args):
    return subprocess.check_output(["git", *args], cwd=root, input=b"")


def resolve_commit(root, ref):
    return git(root, "rev-parse", "--verify", "--end-of-options", ref + "^{commit}").decode().strip()


def comparison_base(root, base, head):
    if base == "0" * 40:  # First push of a branch has an empty previous tree.
        return git(root, "mktree").decode().strip()
    return git(root, "merge-base", resolve_commit(root, base), head).decode().strip()


def check_updates(root, base, head):
    head = resolve_commit(root, head)
    base = comparison_base(root, base, head)
    diff = ("diff", "--no-ext-diff", "-z")
    names = git(root, *diff, "--no-renames", "--name-only", base, head, "--")
    changed_paths = set()
    for name in names.decode("utf-8", "surrogateescape").split("\0"):
        if name:
            path = PurePosixPath(name)
            changed_paths.add(path)
            changed_paths.update(path.parents)
    if not changed_paths:
        return []

    catalog = json.loads(git(root, "show", head + ":skills/catalog.json"))
    skills = {item["id"]: PurePosixPath(item["path"]).as_posix() for item in catalog["skills"]}
    local_skills = {path for path in skills.values() if path.startswith("skills/") and path.endswith("/SKILL.md")}
    # Count text edits, including removal of obsolete guidance. Deletions of whole
    # files, mode-only changes and updates made solely to the index do not qualify.
    stats = git(root, *diff, "--numstat", "--find-renames=100%", "--diff-filter=AM", "-w",
                "--ignore-blank-lines", base, head, "--", "skills")
    edited = set()
    for line in stats.decode("utf-8", "surrogateescape").split("\0"):
        if line:
            added, removed, name = line.split("\t", 2)
            if name in local_skills and added.isdecimal() and removed.isdecimal() and (int(added) or int(removed)):
                edited.add(name)
    required = set()
    for service in catalog["services"]:
        paths = [*service["sourcePaths"], *service["entrypoints"], service["continuation"]]
        if any(PurePosixPath(path) in changed_paths for path in paths):
            required.add(skills[service["skillId"]])
    missing = required - edited
    if missing:
        return [f"Update {path} for the changed service." for path in sorted(missing)]
    if not edited:
        return ["Update the relevant registered skills/<name>/SKILL.md in this change. See skills/README.md."]
    return []


def event_refs(name, event):
    if name == "pull_request":
        pr = event["pull_request"]
        return pr["base"]["sha"], pr["head"]["sha"]
    if name == "push" and event["ref"] == "refs/heads/main":
        return event["before"], event["after"]
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", help="compare committed changes since the common ancestor with this revision")
    parser.add_argument("--head", help="candidate revision for a local comparison (default HEAD)")
    args = parser.parse_args()
    if args.head and not args.base:
        parser.error("--head requires --base")
    if args.base:
        refs = args.base, args.head or "HEAD"
    elif os.environ.get("GITHUB_EVENT_NAME") in {"pull_request", "push"}:
        event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
        refs = event_refs(os.environ["GITHUB_EVENT_NAME"], event)
    else:
        refs = None
    if not refs:
        print("PR skill coverage runs in CI. To check a local branch, pass --base origin/main.")
        return
    errors = check_updates(ROOT, *refs)
    if errors:
        raise SystemExit("\n".join(errors))
    print("Repository skill updates cover the changed paths.")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError:
        raise SystemExit("Git could not compare the revisions. Check that both references and their history are available locally.") from None
