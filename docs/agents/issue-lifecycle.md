# Issue lifecycle

This repository keeps the upstream `triage`, `to-spec`, `to-tickets`, and `implement-spec`
skills pinned. Follow those skills together with these repo-specific rules; when generic skill
instructions differ, this repository policy takes precedence.

## Intake

- The original user request is the **source issue** and the root of the work graph.
- Use `triage` to read the full issue and discussion, inspect the existing application, and recommend
  a category, state, rationale, and next step. Do not implement from the triage result.
- Automatic triage is preliminary and read-only. The owner decides whether to continue with
  `to-spec`.

## Specification and approval

- `to-spec` must produce a spec that covers the primary, negative, and adjacent user scenarios.
- Present the complete spec for owner review and wait for an unambiguous approval before publishing
  it as a child issue of the source issue.
- Record the approval as the owner's comment on the source issue. Use the comment permalink and
  source issue link in the spec body.
- Create the spec with the configured `ready-for-agent` label in the create operation so the
  `issues.opened` event sees the skip label immediately.

## Ticket plan, approval, and links

- `to-tickets` takes the approved spec issue as its source. Present the proposed ticket list and
  blocking edges, then wait for a separate owner approval before creating any ticket issues.
- Record the ticket-plan approval as the owner's comment on the spec issue.
- After approval, create each ticket as a child issue of the spec, in dependency order, with
  `ready-for-agent` applied during creation. Add native GitHub blocking relationships for the
  proposed edges.
- Every ticket body must link to the source issue, spec issue, spec-approval comment, and
  ticket-plan approval comment. Keep the parent-child hierarchy as source issue → spec → tickets.
- Do not close or modify a parent issue while publishing its children.

## Recognizing approval

- Only a comment from the repository owner can approve a spec or ticket plan.
- Approval is contextual, not a fixed command. Clear affirmative replies such as “ок”,
  “не возражаю”, or “вперёд” approve the specific artifact in the latest explicit approval request.
- A conditional, ambiguous, or non-affirmative reply is not approval; ask a follow-up and stop.
- In GitHub Actions, an approval request is marked with a hidden workflow marker so a plain owner
  reply can continue the pending publish step.
- Approval comments are evidence for the implementation gate. Preserve their permalinks in the
  issue graph.

## Implementation gate

- Before changing code, `implement-spec` must locate both the spec-approval comment and
  ticket-plan approval comment in the linked issues.
- If either approval is missing, unclear, or not from the repository owner, do not implement.
  Ask the owner for the missing approval.
