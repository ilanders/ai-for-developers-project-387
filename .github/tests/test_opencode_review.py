import json
import os
import pathlib
import subprocess
import tempfile
import textwrap
import unittest

WORKFLOW = pathlib.Path(__file__).resolve().parents[1] / "workflows/opencode-review.yml"


class ReviewPublicationTests(unittest.TestCase):
    def test_only_publish_for_current_non_draft_head(self):
        script = textwrap.dedent(WORKFLOW.read_text().rsplit("        run: |\n", 1)[1])
        with tempfile.TemporaryDirectory() as directory:
            gh = pathlib.Path(directory) / "gh"
            gh.write_text("""#!/bin/bash
case "$2" in
  view) jq -r "${!#}" <<< "$PR" ;;
  comment) cat ;;
  *) exit 1 ;;
esac
""")
            gh.chmod(0o755)
            body = 'Review "notes"\n$(echo data)'
            for current, draft, expected in [
                ("new", False, ""),
                ("abc", True, ""),
                ("abc", False, f"OpenCode review for abc\n\n{body}\n"),
            ]:
                with self.subTest(current=current, draft=draft):
                    pr = json.dumps({"headRefOid": current, "isDraft": draft})
                    env = dict(os.environ, PATH=f"{directory}:{os.environ['PATH']}",
                               HEAD="abc", PR=pr, NUMBER="12", SUMMARY=json.dumps(body))
                    result = subprocess.run(["bash", "-eo", "pipefail", "-c", script],
                                            env=env, capture_output=True, text=True, check=True)
                    self.assertEqual(result.stdout, expected)


if __name__ == "__main__":
    unittest.main()
