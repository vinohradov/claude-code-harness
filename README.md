# claude-code-harness

Two Claude Code skills and one git hook that I use around a coding agent on production front-end work. They exist because an agent's summary ("done, tests pass") is not evidence: each piece here replaces trust with a check that can fail.

Everything is generalised from my daily workflow on production front-end projects. It contains no company names, repositories, URLs or ticket numbers, and the examples are made up to show the pattern.

## What is inside

| Path | What it does | When it runs |
| --- | --- | --- |
| [`skills/backend-contract-check`](skills/backend-contract-check/SKILL.md) | Traces every requirement of a front-end ticket (endpoints, fields, permission keys, table columns, flags) to backend evidence: merged PRs, database migrations, deploy runs, the API schema. Ends with a blockers list. | Before planning |
| [`skills/multi-agent-browser-qa`](skills/multi-agent-browser-qa/SKILL.md) | One subagent writes a browser test plan from the diff, a second one runs it in Chrome and reports pass/fail with screenshots, console errors and failed requests. | After implementing |
| [`hooks/locale-parity-check`](hooks/locale-parity-check) | A dependency-free Node script and a `pre-push` hook: the push is refused when a locale file lacks a key of the base locale. | Before every push |

## The flow

```mermaid
flowchart TD
    T[Ticket] --> C[backend-contract-check]
    C -->|every requirement has evidence| I[Implement with the agent]
    C -->|blocker: no migration, not deployed, manual step| B[Draft a message to the backend owner]
    B --> I
    I --> G[Deterministic gates: types, tests, locale-parity pre-push hook]
    G -->|fail| I
    G -->|pass| R[Read the diff myself]
    R --> Q[multi-agent-browser-qa]
    Q -->|FAIL or BLOCKED| I
    Q -->|all P1 cases pass| P[Open the PR]
```

The order matters. The contract check runs first because it is the cheapest place to find out that the work cannot be finished yet. The browser run is last because it is the slowest check and only makes sense on code that already passed the fast ones.

## Why each piece exists

**Backend contract check.** A ticket can say "backend done" while a piece of it exists only as a promise. The typical case: the API code checks a permission key, but no migration creates it, so the endpoint answers 403 on every environment and the front end gets built and tested against that 403. The skill asks one question per requirement: *where is the evidence?* A permission key without a migration, an endpoint that is merged but not deployed, and anything described as "done by hand" all end up in the blockers list before a line of front-end code is written.

Measured result: checking whether the backend is ready for a ticket took me **about half a day** of reading tickets, PRs and deploy logs by hand; with the skill it takes **about 10 minutes**, and the output is a table I can paste into the PR.

**Locale parity hook.** Give an agent a ticket that says "a translation is missing in one language" and it adds exactly that key to exactly that file. It does what the ticket says and does not check whether the same key is missing in the other locales. A rule in a prompt does not fix that reliably, so the rule became code: a script compares the keys of every locale file with the base locale and the `pre-push` hook refuses the push when they differ.

**Two-agent browser QA.** The session that wrote the code believes the code works. A planner that sees only the diff and the acceptance criteria writes cases the author would not think of; an executor that sees only the plan reports what the page actually did. Neither of them may edit code, and destructive steps are marked manual-only.

## Try the hook

Node 20 or newer, no dependencies.

```bash
cd hooks/locale-parity-check
node --test                                          # 4 tests
node check-locale-parity.mjs example/locales-ok      # exit 0
node check-locale-parity.mjs example/locales-broken  # exit 1: es: missing "profile.saveError"
```

To use it in a project, copy the folder, set `LOCALES_DIR` and install `pre-push` as described at the top of that file. The script expects one JSON file per locale (`en.json`, `de.json`, …) with nested keys.

## Use the skills

Copy a skill folder into `~/.claude/skills/` (or `.claude/skills/` in a repository) and fill in the "Project settings" table of `backend-contract-check` for your tracker, organisation and deploy workflows. Both skills are plain Markdown instructions: read them before you run them, they are short.

## Limits

- The skills are instructions for an agent, not programs. They make the check repeatable; they do not make it impossible to skip. Only the hook is a hard gate.
- `backend-contract-check` assumes GitHub, the `gh` CLI and a tracker the agent can read. Other hosts need the commands replaced.
- The locale script compares keys only. It does not notice an untranslated value or a broken placeholder.
- The half-day → 10-minute figure is my own estimate on my own tickets, not a benchmark.

## Explain-back

Questions I expect in an interview about this repository, with my answers.

**1. Why is the contract check a skill and the locale check a hook?**
A hook is deterministic: it runs every time and blocks the push, so it fits a rule that can be written as code, like "all locales have the same keys". The contract check needs reading and judgment across tickets, PRs and deploy logs, so it is a skill: instructions the agent follows, with a report that I review. My rule is: if a check can be code, make it code; use the model only where code cannot decide.

**2. What does "evidence" mean in the contract check?**
Something I can open and read: a merged PR, a migration file, a successful deploy run that contains the merge commit, a path in the API schema. A sentence in a ticket is not evidence. The typical trap is a permission key that the API code checks but no migration creates; the code looks finished and the feature is unreachable.

**3. Why two agents for browser QA and not one?**
Separate contexts. The agent that wrote the code repeats its own assumptions when it tests. The planner gets only the diff and the acceptance criteria, and the executor gets only the plan, so a wrong assumption has two chances to be caught. It also keeps long browser output out of the main session's context.

**4. What happens when the backend is not ready?**
The skill does not stop the work. It lists the blockers and drafts a message to the backend owner for each one, and I decide whether to build against the contract in the meantime. The blockers go into the PR description, so the reviewer and QA know what cannot be tested yet.

**5. Where does this setup still fail?**
The agent can skip a skill step and still write a confident report, so I read the evidence table, not the summary. The locale hook does not check the quality of a translation. And the browser run depends on test data in the shared environment: when the data is missing, the case is marked blocked, which is honest but not a pass.

## License

MIT
