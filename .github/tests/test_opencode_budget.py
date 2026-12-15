import json
import os
import pathlib
import subprocess
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
import textwrap
import unittest

WORKFLOW = pathlib.Path(__file__).resolve().parents[1] / "workflows/opencode.yml"


class BudgetTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = pathlib.Path(self.temp.name)
        workflow = WORKFLOW.read_text()
        script = workflow.split("python3 - <<'PY'\n", 1)[1].split("\n          PY", 1)[0]
        self.gate = self.directory / "gate.py"
        self.gate.write_text(textwrap.dedent(script))
        gh = self.directory / "gh"
        gh.write_text("""#!/usr/bin/env python3
import json, os, sys
fixture = json.loads(os.environ["FIXTURE"])
endpoint = sys.argv[-1]
if fixture.get("unavailable"):
    sys.exit(1)
if "/attempts/" in endpoint:
    key = endpoint.split("/runs/")[1].split("/attempts/")[0] + ":" + endpoint.split("/attempts/")[1].split("/")[0]
    jobs = fixture.get("jobs", {}).get(key, [])
    print(json.dumps([{"total_count": len(jobs), "jobs": jobs}]))
else:
    runs = fixture.get("runs", [])
    print(json.dumps([{"total_count": len(runs), "workflow_runs": runs}]))
""")
        gh.chmod(0o755)
        self.output = self.directory / "output"
        self.env = dict(os.environ, PATH=f"{self.directory}:{os.environ['PATH']}",
                        GITHUB_REPOSITORY="owner/repo", GITHUB_RUN_ID="99",
                        GITHUB_RUN_ATTEMPT="1", PR_NUMBER="12",
                        GITHUB_OUTPUT=str(self.output))

    def run_gate(self, fixture, **env):
        self.output.unlink(missing_ok=True)
        return subprocess.run(["python3", str(self.gate)],
                              env=dict(self.env, FIXTURE=json.dumps(fixture), **env),
                              capture_output=True, text=True)

    @staticmethod
    def fixture(count):
        return {
            "runs": [{"id": n + 1, "run_attempt": 1, "display_title": "OpenCode #12"}
                     for n in range(count)] +
                    [{"id": 99, "run_attempt": 1, "display_title": "OpenCode #12"}],
            "jobs": {f"{n + 1}:1": [{"steps": [
                {"name": "Admit request", "conclusion": "success"},
                {"name": "Run OpenCode", "conclusion": "cancelled" if n == 0 else "failure"}
            ]}] for n in range(count)}
        }

    def test_limit_counts_cancelled_and_failed_requests(self):
        self.assertEqual(self.run_gate(self.fixture(2)).returncode, 0)
        self.assertNotEqual(self.run_gate(self.fixture(3)).returncode, 0)
        self.assertIn("limit_exhausted", self.output.read_text())

    def test_other_pr_and_unadmitted_requests_do_not_count(self):
        fixture = self.fixture(3)
        fixture["runs"][0]["display_title"] = "OpenCode #120"
        fixture["jobs"]["2:1"][0]["steps"][0]["conclusion"] = "failure"
        self.assertEqual(self.run_gate(fixture).returncode, 0)

    def test_rerun_counts_each_attempt(self):
        fixture = self.fixture(1)
        fixture["runs"][0]["run_attempt"] = 3
        fixture["jobs"]["1:2"] = fixture["jobs"]["1:1"]
        fixture["jobs"]["1:3"] = fixture["jobs"]["1:1"]
        self.assertNotEqual(self.run_gate(fixture).returncode, 0)
        fixture["runs"][-1]["run_attempt"] = 2
        fixture["jobs"]["99:1"] = fixture["jobs"]["1:1"]
        self.assertNotEqual(self.run_gate(fixture, GITHUB_RUN_ATTEMPT="2").returncode, 0)

    def test_unavailable_history_fails_closed(self):
        self.assertNotEqual(self.run_gate({"unavailable": True}).returncode, 0)
        self.assertIn("infra", self.output.read_text())

    def test_serialized_simultaneous_requests_only_start_one_cli(self):
        # Model the workflow concurrency group around the gate and CLI.
        lock = threading.Lock()
        ready = threading.Barrier(2)
        fixture = self.fixture(2)
        calls = []

        def request(number):
            ready.wait()
            with lock:
                result = self.run_gate(fixture)
                if result.returncode == 0:
                    calls.append(number)
                    fixture["runs"].append(
                        {"id": 3, "run_attempt": 1, "display_title": "OpenCode #12"}
                    )
                    fixture["jobs"]["3:1"] = fixture["jobs"]["1:1"]
                return result.returncode

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(request, [1, 2]))
        self.assertEqual(sorted(results), [0, 1])
        self.assertEqual(len(calls), 1)
        self.assertIn("cancel-in-progress: false", WORKFLOW.read_text())
        self.assertIn("group: opencode-${{ github.event.issue.number || github.event.pull_request.number }}", WORKFLOW.read_text())

    def test_issue_commands_do_not_require_pr_budget(self):
        self.assertEqual(self.run_gate({"unavailable": True}, PR_NUMBER="").returncode, 0)


if __name__ == "__main__":
    unittest.main()
