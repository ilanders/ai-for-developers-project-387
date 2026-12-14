---
name: Copilot smoke test
on:
  push:
    branches:
      - codex/copilot-smoke
    paths:
      - .github/workflows/copilot-smoke.md
      - .github/workflows/copilot-smoke.lock.yml
if: github.repository == 'ilanders/ai-for-developers-project-387'
permissions:
  contents: read
  copilot-requests: none
engine:
  id: copilot
  model: deepseek-v4.1-flash
  model-catalog: false
  env:
    COPILOT_PROVIDER_BASE_URL: https://opencode.ai/inference/openai/v1
    COPILOT_PROVIDER_API_KEY: ${{ secrets.OPENCODE_API_KEY }}
    COPILOT_PROVIDER_WIRE_API: completions
model-routing: false
timeout-minutes: 3
checkout: false
tools:
  github: false
safe-outputs:
  create-issue: false
  report-issues: false
  staged: true
  threat-detection:
    model: deepseek-v4.1-flash
---

This is a provider connectivity check. Calculate 17 + 25 and record the result as
`BYOK_SMOKE_OK 42` using the `noop` safe output. Use only this prompt as input.
