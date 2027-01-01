---
name: multi-agent-browser-qa
description: After implementing a feature or fix with user-visible web UI changes, write a browser test plan with one subagent, then run it in Chrome with a second subagent and report pass/fail. Use when the user says "test it in the browser", "browser test", "QA this", or runs /multi-agent-browser-qa. Also suggest it after finishing UI work.
---

# Browser QA: one agent plans, another executes

Two subagents with separate contexts: the **planner** reads the diff and writes the test plan, the **executor** runs it in Chrome. Your own session (the orchestrator) collects the context, checks the plan and reports the results.

Why two agents: the session that wrote the code believes the code works. A planner that sees only the diff and the acceptance criteria writes checks the author would not think of, and an executor that sees only the plan reports what the page actually did.

## 0. Gather context (orchestrator)

1. Find what changed: `git status`, `git diff <base>...HEAD` plus uncommitted changes.
2. Find how the app runs and its URL: the repo's `CLAUDE.md`, `package.json` scripts, `.env*`.
3. Make sure the app is reachable: probe the URL (`curl -sI`). If it is down, start the dev server in the background and wait until it responds. If you cannot tell how to start it, ask the user.
4. Collect login details and test data from the project's local, untracked credentials note (test accounts only). If it is missing, ask the user. **Never target production.** Only use localhost, dev or test URLs. If the only option is production, stop and ask.
5. If there is a ticket, note its key and acceptance criteria.
6. Pick a run folder: `<scratchpad>/browser-qa-<timestamp>/`.

## 1. Test plan: planner subagent

Start a subagent. The prompt must include the diff summary and changed file list, the app URL, how to log in, and the acceptance criteria. Ask it to:

- Read the changed code and anything that depends on it. **It must not edit any code.**
- Write `<run folder>/test-plan.md` with:
  - **Scope**: what changed and what could regress.
  - **Preconditions**: URL, user or role, data setup, viewport sizes.
  - **Test cases**, each with an ID (TC-01…), a priority (P1 = core happy path and acceptance criteria, P2 = edge cases and validation, P3 = regression and cosmetic), numbered steps using visible labels (not CSS selectors), and a concrete expected result for each check.
  - Cover the happy path, validation and error states, empty and loading states, permissions or roles if they are affected, i18n if strings changed, responsive layout if the layout changed, and nearby features that could regress.
  - Only cases that need a live browser. Skip what unit tests already cover.
  - About 5–15 cases. Mark any destructive step (delete, send, pay, external email) as **MANUAL-ONLY**.
- Return the file path and a one-line summary for each case.

Then the orchestrator reads the plan and checks it against the diff: add missing cases, drop irrelevant ones, fix wrong URLs. Show the user a short table of the cases, then continue. Wait for the user only if they asked to review the plan first.

## 2. Execution: executor subagent

Start a second subagent. The prompt must include the full plan path, the app URL, login details and these rules:

- Load the browser tools once, call the tab-context tool first, then work in a **new tab**. Never reuse the user's tabs. Close the tab when done.
- Run the cases in priority order. For each case, record **PASS / FAIL / BLOCKED / SKIPPED (MANUAL-ONLY)** with:
  - the actual result compared with the expected result,
  - console errors and failed network requests (4xx, 5xx) seen during the case,
  - a screenshot for every FAIL.
- Do not click anything that opens a native `alert` or `confirm` dialog, and skip MANUAL-ONLY steps. If a case needs one, mark it BLOCKED and say why.
- **Do not edit code** and do not "fix" data to make a case pass. Report what happened.
- If the browser stops responding or the same action fails three times, stop. Report what was run and what is left.
- Record a GIF only for FAIL reproductions or when the user asked for one.
- Write `<run folder>/results.md` (a results table plus details for each FAIL) and return a short summary.

## 3. Report (orchestrator)

- Show the user the results table: `ID | Case | Result | Note`, and link `results.md`.
- For each FAIL, give a one-line likely cause from the diff (`file:line`). Offer to fix, but do not fix without being asked.
- After fixes, re-run only the FAIL and BLOCKED cases, then run a quick P1 smoke pass.
- The P1 and P2 cases can be reused as testing notes for the human QA hand-over.

## Fallbacks

- If the executor reports that it has no browser tools, the orchestrator runs step 2 itself and tells the user which model ran it.
- If the browser extension is not connected, ask the user to open Chrome with the extension. Do not retry in a loop.
