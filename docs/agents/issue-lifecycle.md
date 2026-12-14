# Issue lifecycle

Use these repository rules with the pinned `triage`, `to-spec`, `to-tickets`, and
`implement-spec` skills. The comment commands and approval checks apply to GitHub Actions.
Direct invocations follow the user's request and the skill's normal interaction flow.
Keep the issue links, dependency conventions, and publication labels in both environments.

## Intake

- The original user request is the **source issue** and the root of the work graph.
- Use `triage` to read the full issue and discussion, inspect the existing application, and recommend
  a category, state, rationale, and next step. Do not implement from the triage result.
- Automatic triage is preliminary and read-only. The repository owner decides whether to continue
  with `to-spec`.

## Publish a specification

- The repository owner comments `/oc to-spec` on the source issue at the root of the issue
  hierarchy. That command authorizes publication of its specification.
- Cover the primary, negative, and adjacent user scenarios and include the testing decisions.
  If a necessary behavior or testing decision is missing, ask in the discussion and wait for
  the owner to answer and repeat `/oc to-spec`.
- Create the specification as a child of the source issue with the configured `ready-for-agent`
  label in the create operation. Link back to the source issue in the spec body.
- If the specification is already linked, point the owner to it. Read the source and its
  discussion on each invocation so a repeated command can use the owner's answers.

## Publish the ticket plan

- The repository owner comments `/oc to-tickets` on the published specification, a direct child
  of the source issue in the same repository. Read the specification and its source issue.
  If there is a necessary unanswered decision, ask in the spec discussion and wait for the
  owner to answer and repeat `/oc to-tickets`.
- Create each ticket as a child of the spec, in dependency order, with `ready-for-agent` applied
  during creation. Link the source issue and spec in every ticket body. Record blocking
  relationships with GitHub's native issue dependencies.
- On a repeat invocation, inspect the existing children and reuse tickets that already cover
  the same work. Leave the parent issue open and preserve its content.

Use `/opencode` as an alias for `/oc`. Ordinary comments are discussion context. A new
owner command starts the workflow.

## Approve and start implementation

- The repository owner comments `/oc implement-spec #<spec>` on the source issue after reviewing
  the spec and its ticket plan. This comment approves that scope and starts implementation.
- Before OpenCode runs, the workflow checks the command author, the spec's native parent link,
  and the presence of linked tickets in the repository. It checks changes to issue titles, descriptions,
  related issue links, and dependencies against the time of the command.
- If the work needs a material scope change, update the spec or tickets and have the owner
  send a new `/oc implement-spec #<spec>` command on the source issue.
- OpenCode hands off the finished, checked commits on a local branch. If it needs a decision,
  it replies to the source issue with its question and leaves the work local.
- The workflow rechecks the approved scope before pushing and creates a draft PR with closing
  references for the source issue, spec, and agreed tickets, plus the owner command permalink.
