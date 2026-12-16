# Manual OpenCode requests

The `opencode.yml` workflow serializes runs for each issue or PR. For PRs,
the admission step counts successful admission steps in the Actions history
of that PR's workflow runs, including each run attempt. The step precedes
setup and the CLI, so an admitted request consumes a slot even if it is
cancelled or setup fails. A rerun passes through the same gate. Ordinary comments,
automatic review, other PRs and issue discussions do not spend this budget.
GitHub may replace a pending run in a concurrency group. A confirmed cancellation
before admission does not spend a slot. Missing or inconsistent history still
stops the gate.

The run title associates runs with a PR number. Runs from before the gate
was introduced have no admission record and do not count. The gate stops
when the API cannot supply complete history. The reporting job links to
the run logs and includes the current PR head SHA.

The guarantee depends on retained Actions history and the trusted default
branch workflow. An administrator can delete history, change retention or
configuration, or change the workflow, which can reset or change the
budget. Protect the default branch and use a fine-grained agent token with
only the repository permissions needed for publishing. It must have no
Actions write or Workflows write permission. The workflow's own token has
Actions read access. Repository administrators manage these protections
and token scopes outside this workflow.
