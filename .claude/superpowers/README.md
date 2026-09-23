# Superpowers, vendored for Refnusa

Source: https://github.com/obra/superpowers (MIT, see `LICENSE`), commit
`5bf4e78011075bcfc0dc295f0724994cd123ee71`, read on 2026-09-23. The operator asked for the agents of
this project to follow that repository's method. The plugin itself is not installed: installing it
would change every session on this machine. Only the parts this project uses are copied here.

## What is copied

| File | Upstream path | Used by |
|---|---|---|
| `writing-plans.md` | `skills/writing-plans/SKILL.md` | planner |
| `subagent-driven-development.md` | `skills/subagent-driven-development/SKILL.md` | planner |
| `test-driven-development.md`, `writing-good-tests.md` | `skills/test-driven-development/` | implementer |
| `systematic-debugging.md` | `skills/systematic-debugging/SKILL.md` | implementer, fixer |
| `verification-before-completion.md` | `skills/verification-before-completion/SKILL.md` | every agent |
| `scripts/sdd-workspace`, `scripts/task-brief`, `scripts/review-package` | `skills/subagent-driven-development/scripts/` | planner |

The upstream prompt templates became agent definitions in `.claude/agents/`:

| Upstream template | Agent here | Model |
|---|---|---|
| (controller role in `subagent-driven-development`) plus `writing-plans` | `planner` | Fable 5.1 |
| `implementer-prompt.md` | `implementer` | Sonnet, Opus for fix rounds 4 and 5 |
| `task-reviewer-prompt.md` and `re-review-prompt.md` | `task-reviewer` | Sonnet |
| `requesting-code-review/code-reviewer.md` | `final-reviewer` | Opus |

Where the upstream skills say `./implementer-prompt.md`, `./task-reviewer-prompt.md`,
`./re-review-prompt.md` or `../requesting-code-review/code-reviewer.md`, read the agent file in the
table instead. Where they say `bash scripts/...`, run `bash .claude/superpowers/scripts/...` from the
repo root. The scripts keep their scratch files in `.superpowers/sdd/` at the repo root, which
ignores itself in git.

## Local differences from upstream

- No brainstorming dialogue and no git worktrees (portfolio `WORKING-RULES.md`). The CEO memo and
  `PRODUCT-SPEC.md` are the approved spec; the operator's instructions in chat override them, and
  the planner records every other decision as a ruling instead of stopping to ask.
- Work happens on `master`, one implementer at a time, as in every repo of this portfolio.
- Models follow the portfolio rule: Sonnet by default, Opus for the final review and for fix-loop
  escalation, Fable 5.1 only for the planner. Every dispatch names its model.
- Stop conditions add the portfolio's own: accounts, money, publishing, and anything that belongs
  to another project (TiadaKesan on the shared server, KettleHour anywhere).
