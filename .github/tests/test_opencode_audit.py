import json
import os
import pathlib
import subprocess
import tempfile
import textwrap
import unittest

WORKFLOW = pathlib.Path(__file__).resolve().parents[1] / "workflows/opencode-audit.yml"


class AuditCollectionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = pathlib.Path(self.temp.name)
        self.workspace = self.directory / "workspace"
        self.workspace.mkdir()
        self.output = self.directory / "output"
        npm = self.directory / "npm"
        npm.write_text("""#!/usr/bin/env python3
import os, sys
assert sys.argv[1:] == ["audit", "--omit=dev", "--json", "--workspaces", "--include-workspace-root"]
print(os.environ["AUDIT_RESPONSE"])
sys.exit(int(os.environ["AUDIT_EXIT"]))
""")
        npm.chmod(0o755)

    def collect(self, report, exit_code, training=False):
        workflow = WORKFLOW.read_text()
        block = workflow.split("      - name: Collect audit report\n", 1)[1]
        script = textwrap.dedent(block.split("        run: |\n", 1)[1].split("\n      - name:", 1)[0])
        env = dict(os.environ, PATH=f"{self.directory}:{os.environ['PATH']}",
                   GITHUB_WORKSPACE=str(self.workspace), GITHUB_OUTPUT=str(self.output),
                   AUDIT_RESPONSE=json.dumps(report), AUDIT_EXIT=str(exit_code),
                   TRAINING=str(training).lower())
        return subprocess.run(["bash", "-e", "-o", "pipefail", "-c", script], env=env,
                              cwd=self.workspace, capture_output=True, text=True)

    def test_empty_audit_produces_a_report(self):
        report = {"auditReportVersion": 2, "vulnerabilities": {},
                  "metadata": {"vulnerabilities": {"total": 0}}}
        result = self.collect(report, 0)
        self.assertEqual(result.returncode, 0, result.stderr)
        path = self.output.read_text().strip().split("=", 1)[1]
        self.assertEqual(json.loads((self.workspace / path).read_text()), report)


    def test_findings_exit_code_is_accepted(self):
        report = {"auditReportVersion": 2, "vulnerabilities": {
            "example": {"name": "example", "via": [{"source": 123}]}},
            "metadata": {"vulnerabilities": {"total": 1}}}
        result = self.collect(report, 1)
        self.assertEqual(result.returncode, 0, result.stderr)
        path = self.output.read_text().strip().split("=", 1)[1]
        self.assertEqual(json.loads((self.workspace / path).read_text()), report)

    def test_report_text_is_never_executed(self):
        marker = self.workspace / "injected"
        report = {"auditReportVersion": 2, "vulnerabilities": {
            "example": {"title": f"$(touch {marker})"}},
            "metadata": {"vulnerabilities": {"total": 1}}}
        result = self.collect(report, 1)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse(marker.exists())
        path = self.output.read_text().strip().split("=", 1)[1]
        self.assertEqual(json.loads((self.workspace / path).read_text()), report)

    def test_collection_errors_do_not_publish_a_report(self):
        for report, status in (
            ({"error": {"code": "ENOTFOUND"}}, 1),
            ({"auditReportVersion": 2, "vulnerabilities": {},
              "metadata": {"vulnerabilities": {"total": 0}}}, 1),
            ({"auditReportVersion": 2, "vulnerabilities": {},
              "metadata": {"vulnerabilities": {"total": 0}}}, 2),
            ({"auditReportVersion": 2, "vulnerabilities": {},
              "metadata": {"vulnerabilities": {"total": 1}}}, 0),
        ):
            with self.subTest(report=report, status=status):
                result = self.collect(report, status)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse(self.output.exists())

    def test_training_uses_a_synthetic_report_without_npm(self):
        result = self.collect({"error": "npm must not run"}, 2, training=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        path = self.output.read_text().strip().split("=", 1)[1]
        report = json.loads((self.workspace / path).read_text())
        advisory = report["vulnerabilities"]["@example/audit-training"]["via"][0]
        self.assertEqual(advisory["url"], "https://example.invalid/advisories/training-001")


class AuditPublicationVerificationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = pathlib.Path(self.temp.name)
        gh = self.directory / "gh"
        gh.write_text("""#!/usr/bin/env python3
import os, sys
assert sys.argv[1:] == ["api", "--paginate", "repos/owner/repo/issues?state=all&per_page=100"]
print(os.environ["ISSUE_PAGES"])
""")
        gh.chmod(0o755)

    def verify(self, pages, training=False):
        workflow = WORKFLOW.read_text()
        block = workflow.split("      - name: Verify published audit log\n", 1)[1]
        script = textwrap.dedent(block.split("        run: |\n", 1)[1])
        env = dict(os.environ, PATH=f"{self.directory}:{os.environ['PATH']}",
                   GITHUB_REPOSITORY="owner/repo", RUN_URL="https://example.test/run/2",
                   ARTIFACT_URL="https://example.test/artifact/2", TRAINING=str(training).lower(),
                   ISSUE_PAGES="\n".join(json.dumps(page) for page in pages))
        return subprocess.run(["bash", "-e", "-o", "pipefail", "-c", script], env=env,
                              capture_output=True, text=True)

    def test_repeated_finding_checks_existing_log_without_writing(self):
        pages = [[{"title": "example package advisory", "body": "Existing finding"}],
                 [{"title": "ai-calendar dependency audit log",
                   "body": "https://example.test/run/1 https://example.test/artifact/1 "
                           "https://example.test/run/2 https://example.test/artifact/2"}]]
        self.assertEqual(self.verify(pages).returncode, 0)
        self.assertEqual(self.verify(pages).returncode, 0)

    def test_missing_or_stale_log_fails(self):
        self.assertNotEqual(self.verify([[]]).returncode, 0)
        self.assertNotEqual(self.verify([[{"title": "ai-calendar dependency audit log",
                                           "body": "https://example.test/run/1"}]]).returncode, 0)

    def test_training_requires_its_own_log(self):
        body = "https://example.test/run/2 https://example.test/artifact/2"
        self.assertNotEqual(self.verify([[{"title": "ai-calendar dependency audit log",
                                           "body": body}]], training=True).returncode, 0)
        self.assertEqual(self.verify([[{"title": "ai-calendar dependency audit log [training]",
                                        "body": body}]], training=True).returncode, 0)


if __name__ == "__main__":
    unittest.main()
