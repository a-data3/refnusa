# Build notes

Two tools are mandatory in every build session, no exceptions.

`ponytail` is installed at user scope, not in this repo. Run `/ponytail` before any non-trivial build decision and `/ponytail-review` after, so the simplest solution that works wins over anything more elaborate.

`UI/UX Pro Max` lives in `.claude/skills/ui-ux-pro-max` in this repo. Query it for anything visual, meaning the `nusadata.dev` docs site, not the API itself: `python .claude/skills/ui-ux-pro-max/scripts/search.py "<terms>" --domain <ux|style|typography|color|landing|icons|motion|chart|product>` before styling any page.

General agents (`scout`, `fixer`, `scripter`, `reviewer`) live in `.claude/agents/` in this repo, copied from the portfolio root. Project-specific agents, if any get added, live only here.
