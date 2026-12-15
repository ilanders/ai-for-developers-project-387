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
if "/attempts/" in endpoint and "/jobs" not in endpoint:
    key = endpoint.split("/runs/")[1].split("/attempts/")[0] + ":" + endpoint.split("/attempts/")[1]
    print(json.dumps(fixture.get("attempts", {}).get(key, {})))
elif "/attempts/" in endpoint:
    key = endpoint.split("/runs/")[1].split("/attempts/")[0] + ":" + endpoint.split("/attempts/")[1].split("/")[0]
    jobs = fixture.get("jobs", {}).get(key, [])
    print(json.dumps([{"total_count": len(jobs), "jobs": jobs}]))
else:
    runs = fixture.get("runs", [])
    print(json.dumps([{"total_count": len(runs), "workflow_runs": runs}]))
""")
        gh.chmod(0o755)
        self.output = self.directory / "output"
        self.event = self.directory / "event.json"
        self.event.write_text(json.dumps({"issue": {"number": 12, "pull_request": {}}}))
        self.env = dict(os.environ, PATH=f"{self.directory}:{os.environ['PATH']}",
                        GITHUB_REPOSITORY="owner/repo", GITHUB_RUN_ID="99",
                        GITHUB_RUN_ATTEMPT="1", GITHUB_EVENT_PATH=str(self.event),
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
            "jobs": {f"{n + 1}:1": [{"name": "opencode", "steps": [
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
        fixture = self.fixture(2)
        fixture["runs"][-1]["run_attempt"] = 2
        fixture["jobs"]["99:1"] = fixture["jobs"]["1:1"]
        self.assertEqual(self.run_gate(fixture).returncode, 0)
        self.assertNotEqual(self.run_gate(fixture, GITHUB_RUN_ATTEMPT="2").returncode, 0)

    def test_unavailable_history_fails_closed(self):
        self.assertNotEqual(self.run_gate({"unavailable": True}).returncode, 0)
        self.assertIn("infra", self.output.read_text())

    def test_serialized_simultaneous_requests_only_start_one_cli(self):
        # Model the workflow concurrency group around the gate and CLI.
        lock = threading.Lock()
        ready = threading.Barrier(2)
        fixture = self.fixture(2)
        calls = self.directory / "cli-calls"

        def request(number):
            ready.wait()
            with lock:
                result = self.run_gate(fixture)
                if result.returncode == 0:
                    subprocess.run(
                        ["python3", "-c", "import pathlib,sys; p=pathlib.Path(sys.argv[1]); "
                         "p.open('a').write(sys.argv[2] + chr(10))", str(calls), str(number)],
                        check=True,
                    )
                    fixture["runs"].append(
                        {"id": 3, "run_attempt": 1, "display_title": "OpenCode #12"}
                    )
                    fixture["jobs"]["3:1"] = fixture["jobs"]["1:1"]
                return result.returncode

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(request, [1, 2]))
        self.assertEqual(sorted(results), [0, 1])
        self.assertEqual(len(calls.read_text().splitlines()), 1)
        self.assertIn("cancel-in-progress: false", WORKFLOW.read_text())
        self.assertIn("group: opencode-${{ github.event.issue.number || github.event.pull_request.number }}", WORKFLOW.read_text())

    def test_both_comment_events_use_the_same_pr_budget(self):
        for event in (
            {"issue": {"number": 12, "pull_request": {"url": "https://example.test"}},
             "comment": {"body": "/oc help"}},
            {"pull_request": {"number": 12}, "comment": {"body": "/opencode help"}},
        ):
            with self.subTest(event=event):
                self.event.write_text(json.dumps(event))
                self.assertEqual(self.run_gate(self.fixture(2)).returncode, 0)
                self.assertNotEqual(self.run_gate(self.fixture(3)).returncode, 0)

    def test_missing_admission_metadata_fails_closed(self):
        fixture = self.fixture(1)
        fixture["jobs"]["1:1"][0]["steps"] = []
        self.assertNotEqual(self.run_gate(fixture).returncode, 0)
        self.assertIn("infra", self.output.read_text())

    def test_cancelled_before_admission_does_not_spend_or_block_budget(self):
        fixture = self.fixture(1)
        fixture["jobs"]["1:1"] = []
        fixture["attempts"] = {"1:1": {"id": 1, "run_attempt": 1,
                                       "status": "completed", "conclusion": "cancelled"}}
        self.assertEqual(self.run_gate(fixture).returncode, 0)
        fixture["jobs"]["1:1"] = [{"name": "opencode", "conclusion": "cancelled",
                                   "steps": [{"name": "Set up job", "conclusion": "success"}]}]
        self.assertEqual(self.run_gate(fixture).returncode, 0)

    def test_missing_jobs_without_confirmed_cancellation_fails_closed(self):
        fixture = self.fixture(1)
        fixture["jobs"]["1:1"] = []
        self.assertNotEqual(self.run_gate(fixture).returncode, 0)
        self.assertIn("infra", self.output.read_text())

    def test_cancelled_job_with_later_steps_but_no_admission_fails_closed(self):
        fixture = self.fixture(1)
        fixture["jobs"]["1:1"] = [{"name": "opencode", "conclusion": "cancelled",
                                   "steps": [{"name": "Run OpenCode", "conclusion": "cancelled"}]}]
        self.assertNotEqual(self.run_gate(fixture).returncode, 0)
        self.assertIn("infra", self.output.read_text())

    def test_result_classification(self):
        workflow = WORKFLOW.read_text()
        block = workflow.split("      - name: Classify result", 1)[1]
        script = textwrap.dedent(block.split("        run: |\n", 1)[1]
                                 .split("\n  report:", 1)[0])
        for env, expected in (
            ({"TIMED_OUT": "true", "EXIT_CODE": "137", "RUN_OUTCOME": "failure"}, "timeout"),
            ({"EXIT_CODE": "1", "RUN_OUTCOME": "failure"}, "agent_failed"),
            ({"RUN_OUTCOME": "skipped"}, "infra"),
            ({"ADMISSION_REASON": "limit_exhausted"}, "limit_exhausted"),
        ):
            with self.subTest(env=env):
                self.output.unlink(missing_ok=True)
                subprocess.run(["bash", "-e", "-c", script], check=True,
                               env=dict(self.env, ADMISSION_REASON="", EXIT_CODE="",
                                        TIMED_OUT="", RUN_OUTCOME="") | env)
                self.assertIn(f"reason={expected}", self.output.read_text())

    def test_issue_commands_do_not_require_pr_budget(self):
        self.event.write_text(json.dumps({"issue": {"number": 12}}))
        self.assertEqual(self.run_gate({"unavailable": True}).returncode, 0)

    def test_missing_current_run_fails_closed(self):
        fixture = self.fixture(1)
        fixture["runs"].pop()
        self.assertNotEqual(self.run_gate(fixture).returncode, 0)
        self.assertIn("infra", self.output.read_text())


if __name__ == "__main__":
    unittest.main()
