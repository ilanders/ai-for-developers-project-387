---
name: to-tickets
description: Publish a dependency-ordered ticket plan from an approved GitHub specification.
---

# To Tickets

Read the specification, source issue and their full discussions with `gh`.
Inspect the current application and follow `docs/agents/issue-lifecycle.md`.
Confirm the owner requested a breakdown of the agreed specification.

1. Draft small, independently verifiable slices of behavior. Give each a
   clear outcome and acceptance criteria, including relevant negative cases.
   Identify only the dependencies that actually block the slice.
2. Ask the owner in the discussion about any missing decision. Wait for an
   answer and a renewed request before publishing if the plan depends on it.
3. Inspect existing child tickets and reuse those that cover the work.
   Publish missing tickets in dependency order as children of the
   specification, with `ready-for-agent` at creation. Link each ticket to the
   specification and source issue, and record blockers as native GitHub
   dependencies. Use the commands in `docs/agents/issue-tracker.md`.
4. Link the resulting ticket list in the discussion for the owner's review.
   Leave the source issue and specification open.
