import json
import os
import pathlib
import subprocess
import tempfile
import textwrap
import unittest

WORKFLOW = pathlib.Path(__file__).resolve().parents[1] / "workflows/opencode-review.yml"


class ReviewEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = pathlib.Path(self.temp.name)
        gh = self.directory / "gh"
        gh.write_text("""#!/usr/bin/env python3
import os, sys
if sys.argv[1:3] == ["pr", "view"]:
    print(os.environ["CURRENT_HEAD"])
elif sys.argv[1:3] == ["pr", "checks"]:
    if os.environ.get("CHECKS_EMPTY"):
        sys.exit(1)
    print(os.environ["CHECKS"])
    sys.exit(8)
else:
    sys.exit(1)
""")
        gh.chmod(0o755)
        self.env = dict(os.environ, PATH=f"{self.directory}:{os.environ['PATH']}",
                        NUMBER="38", HEAD="abc123", CURRENT_HEAD="abc123",
                        RUNNER_TEMP=str(self.directory))

    def snapshot(self, checks, **env):
        workflow = WORKFLOW.read_text()
        block = workflow.split("      - name: Snapshot CI evidence\n", 1)[1]
        script = textwrap.dedent(block.split("        run: |\n", 1)[1]
                                 .split("\n      - name:", 1)[0])
        return subprocess.run(["bash", "-e", "-o", "pipefail", "-c", script],
                              env=dict(self.env, CHECKS=json.dumps(checks), **env),
                              capture_output=True, text=True)

    def test_snapshot_excludes_its_own_review_and_keeps_pending_ci(self):
        result = self.snapshot([
            {"workflow": "OpenCode review", "name": "review", "state": "IN_PROGRESS"},
            {"workflow": "CI", "name": "browser-evidence", "state": "PENDING"},
            {"workflow": "CI", "name": "checks", "state": "SUCCESS"},
            {"workflow": "hexlet-check", "name": "build", "state": "SUCCESS"},
        ])
        self.assertEqual(result.returncode, 0, result.stderr)
        evidence = json.loads((self.directory / "ci-evidence.json").read_text())
        self.assertEqual([check["name"] for check in evidence["checks"]],
                         ["browser-evidence", "checks", "build"])
        self.assertEqual(evidence["checks"][0]["state"], "PENDING")
        self.assertEqual(evidence["head"], "abc123")

    def test_snapshot_rejects_a_changed_head(self):
        result = self.snapshot([], CURRENT_HEAD="def456")
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse((self.directory / "ci-evidence.json").exists())

    def test_snapshot_preserves_failure_and_rejects_invalid_data(self):
        result = self.snapshot([{"workflow": "CI", "name": "checks", "state": "FAILURE"}])
        self.assertEqual(result.returncode, 0, result.stderr)
        evidence = json.loads((self.directory / "ci-evidence.json").read_text())
        self.assertEqual(evidence["checks"][0]["state"], "FAILURE")
        self.assertNotEqual(self.snapshot({"message": "API error"}).returncode, 0)

    def test_unavailable_checks_are_reported_as_unverified(self):
        result = self.snapshot([], CHECKS_EMPTY="1")
        self.assertEqual(result.returncode, 0, result.stderr)
        evidence = json.loads((self.directory / "ci-evidence.json").read_text())
        self.assertEqual(evidence["error"], "CI evidence unavailable")
        self.assertEqual(evidence["checks"], [])


if __name__ == "__main__":
    unittest.main()
