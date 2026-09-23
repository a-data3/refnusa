# Build notes

## Method and agents

Since 2026-09-23 this project builds with the Superpowers method (https://github.com/obra/superpowers,
MIT), at the operator's request. The parts in use are copied into `.claude/superpowers/`; its
`README.md` maps them to the agents below. The loop: the planner writes a design delta and a plan,
then dispatches one implementer per task, a task review after each, a fix loop when the review finds
problems, and one final review of the whole branch.

| Agent | Model | Role |
|---|---|---|
| `planner` | Fable 5.1 | Writes the design delta and the plan, runs the loop as controller, rules on what the documents do not answer, reports the rulings. Never writes product code. |
| `implementer` | Sonnet (Opus for fix rounds 4 and 5) | One task, test first, commits, never pushes, never dispatches. |
| `task-reviewer` | Sonnet | Spec compliance and quality verdicts per task; scoped re-reviews of fixes. Read-only. |
| `final-reviewer` | Opus | Whole-branch review before the push. Read-only. |
| `scout` | Sonnet | Finds and transcribes source decrees and datasets, with the document saved to `_local_state`. |
| `reviewer` | Sonnet | Page, copy and design review with renders at 375 and 1440. |
| `fixer` | Sonnet | Maintenance and bug fixing after launch. |
| `scripter` | Sonnet | Spare; the implementer covers scripts inside the loop. |

Every dispatch names its model. Fable is used for the planner only. Agents run only when the
operator asks (portfolio rule since 2026-09-15).

## Mandatory tools

`ponytail` is installed at user scope, not in this repo. Run `/ponytail` before any non-trivial
build decision and `/ponytail-review` after, so the simplest solution that works wins.

`UI/UX Pro Max` lives in `.claude/skills/ui-ux-pro-max`, synced with upstream
(https://github.com/nextlevelbuilder/ui-ux-pro-max-skill, MIT) main on 2026-09-23, test fixtures
left out. Query it for anything visual, meaning the docs site, not the API itself:
`python .claude/skills/ui-ux-pro-max/scripts/search.py "<terms>" --domain <ux|style|typography|color|landing|icons|motion|chart|product>`,
or `--design-system --persist -p "Refnusa" --output-dir .` for the product-wide direction, which
lands in `design-system/refnusa/MASTER.md`.
