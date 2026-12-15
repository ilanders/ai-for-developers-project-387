---
name: implement-spec
description: Implement an approved GitHub specification and its tickets, then publish the checked changes.
---

# Implement Spec

Read the source issue, specification, all linked tickets and their full
discussions with `gh`. Inspect the current application and follow
`docs/agents/issue-lifecycle.md`.

## Verify approval

For an Actions run, find the owner's explicit approval of both the
specification and the ticket list in the source issue. Read the actual
comment and its author and link, even when a session summary says approval was
given. Natural-language approval is sufficient. Verify the specification's
parent, ticket links and dependencies in GitHub. Check whether the scope,
titles, descriptions or dependencies materially changed after approval. If
approval is missing, ambiguous or stale, ask the owner in the source issue
to approve the current scope and wait for a new request.

For a direct invocation, follow the user's instructions and normal skill
approval flow. Do not infer approval of a different scope.

## Implement and review

1. Work through tickets in dependency order on one branch. Use `tdd` where
   practical at agreed test seams. Run focused tests and type checking during
   implementation, and the full repository checks at the end.
2. Keep commits small and use Conventional Commits ending with the ticket
   number. Run `code-review` on the changes and fix relevant findings.
3. If a necessary decision is missing, ask in the source issue and stop.
   Keep the work on the branch until the owner responds.

## Publish from Actions

Recheck the approval and scope before publishing. Push the branch and open
one draft PR with the results, checks, links to the source issue, specification
and tickets, and the permalink to the owner's approval. Use closing
references for the agreed issues. Address PR feedback on the same branch.
