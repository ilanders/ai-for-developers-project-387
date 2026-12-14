# Issue lifecycle

This repository keeps the upstream `triage`, `to-spec`, `to-tickets`, and `implement-spec`
skills pinned. Follow those skills together with these repo-specific rules; when generic skill
instructions differ, this repository policy takes precedence. The issue-comment approval gates in
this document apply only when a skill is run by GitHub Actions, including automatic issue-event runs
and explicit commands or replies handled by Actions. Direct skill invocations outside GitHub Actions
follow the user's request and the skill's normal interaction flow; this document does not require
approval comments on issues for those invocations. Other issue-graph and publication conventions
below still apply as relevant.

## Intake

- The original user request is the **source issue** and the root of the work graph.
- Use `triage` to read the full issue and discussion, inspect the existing application, and recommend
  a category, state, rationale, and next step. Do not implement from the triage result.
- Automatic triage is preliminary and read-only. The repository owner decides whether to continue
  with `to-spec`.

## Specification and approval

- `to-spec` must produce a spec that covers the primary, negative, and adjacent user scenarios.
- In GitHub Actions, present the complete spec for repository-owner review and wait for an
  unambiguous approval before publishing it as a child issue of the source issue.
- In GitHub Actions, record that approval as the repository owner's comment on the source issue. Use
  the comment permalink and source issue link in the spec body.
- Create the spec with the configured `ready-for-agent` label in the create operation so the
  `issues.opened` event sees the skip label immediately.

## Ticket plan, approval, and links

- `to-tickets` takes the relevant spec issue as its source. In GitHub Actions, present the proposed
  ticket list and blocking edges, then wait for a separate repository-owner approval before creating
  any ticket issues.
- In GitHub Actions, record the ticket-plan approval as the repository owner's comment on the spec
  issue.
- Create each ticket as a child issue of the spec, in dependency order, with `ready-for-agent`
  applied during creation. Add native GitHub blocking relationships for the proposed edges.
- Every ticket body must link to the source issue and spec issue. In GitHub Actions, also link to the
  spec-approval and ticket-plan approval comments. Keep the parent-child hierarchy as source issue →
  spec → tickets.
- Do not close or modify a parent issue while publishing its children.

## Recognizing approval

- In GitHub Actions, only a comment from the repository owner can approve a spec or ticket plan.
- In GitHub Actions, approval is contextual, not a fixed command. Clear affirmative replies such as
  “ок”, “не возражаю”, or “вперёд” approve the specific artifact in the latest explicit approval
  request.
- In GitHub Actions, a conditional, ambiguous, or non-affirmative reply is not approval; ask a
  follow-up and stop.
- In GitHub Actions, an approval request is marked with a hidden workflow marker so a plain
  repository-owner reply can continue the pending publish step.
- In GitHub Actions, approval comments are evidence for the implementation gate. Preserve their
  permalinks in the issue graph.

## Implementation gate

- The repository owner starts implementation explicitly by commenting `/oc implement-spec #<spec>` on the source issue. This command records the owner's agreement with the linked spec and ticket plan and routes the run to implementation; it does not depend on the publication approval marker.
- In GitHub Actions, before changing code, `implement-spec` must verify that the command comment is
  from the repository owner, that the referenced issue is the linked spec, and that the spec has a
  ticket-plan approval comment from the repository owner.
- If the command, spec link, or ticket-plan approval is missing or unclear, do not implement. Ask
  the repository owner for the missing information or approval.
- The implementation draft PR must link the source issue, spec, agreed tickets, the command comment,
  and the ticket-plan approval comment.
