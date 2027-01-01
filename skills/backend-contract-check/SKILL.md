---
name: backend-contract-check
description: Before implementing a front-end ticket, read the ticket, all its comments, the parent epic and every sibling or sub-ticket, then trace each requirement (endpoints, fields, permission keys, table columns, notifications, manual steps) to backend evidence. The evidence is merged PRs, database migrations, deploy runs to the test environment and the API schema. Ends with a blockers list. Use when the user gives a ticket to implement, says "check BE", "is the backend ready", or runs /backend-contract-check. Run it before planning front-end work unless the user says the check is not needed.
---

# Backend contract check: is the backend really ready for this front-end ticket?

Goal: before any front-end planning, know exactly what the ticket asks for and whether each piece exists on the backend, is merged, and is deployed to the test environment. Say so when a piece exists only as a promise ("applied by hand", "kept outside the repository", "will be added later").

Why this exists: a ticket can say "backend done" while a piece of it exists only as a promise. The typical case is a permission key that the API code checks but no migration creates: the endpoint answers 403 on every environment, and the front end gets built and tested against that 403 before anyone notices. A check that asks for evidence per requirement catches this before planning.

## Project settings (fill these in once per project)

| Setting | Example |
| --- | --- |
| Ticket tracker and how to read it | Jira or YouTrack through an MCP server |
| Source host and organisation | `gh` CLI, `<ORG>` |
| Front-end → backend repository map | a table in the project's `CLAUDE.md`: which backend repos serve which front-end app |
| Branch model | feature PRs target `dev`; `dev → main` PRs are releases |
| Test environment API schema | `https://<test-api-host>/openapi.json` |
| Deploy workflows per repo | `deploy-test.yml`, `deploy-prod.yml` in GitHub Actions |

Keep the repository map in one place and read it from there. Do not copy it into this skill.

## 1. Read the ticket family completely

Read everything; do not skim descriptions only.

- The ticket: description, status, assignee, attachments, links, and **all** comments (page through them if the tracker truncates).
- The parent or epic, with all comments. Comments often carry design decisions and are where the backend posts contract notes.
- Siblings and sub-tickets: query the tracker for every issue under the same epic, plus the ticket's own subtasks and links. Read every backend ticket in full, including comments.
- Attachments: note them (prototypes, design exports). Downloading one needs the user's OK.

Then write out the **requirements list**, one line each, with the source (ticket, comment id or backend ticket):

- endpoints (method + path) and the response fields the front end will read
- permission keys, with their type and level (view or edit, entity or field)
- server-driven grid definitions or columns
- notifications and real-time channels: event type, payload fields
- enums and lookup values
- **manual steps**: anything described as done "by hand", "manually", "outside the repo", "later", or "ask the backend"

## 2. Find the backend PRs

```bash
for k in <TICKET> <EPIC> <BACKEND-SIBLINGS...>; do
  gh search prs --owner <ORG> "$k" --json repository,number,title,state,url \
    --jq ".[]|\"\(.repository.name) #\(.number) \(.state) \(.title)\""
done
# per PR: base branch, merge commit, body (contract, manual steps), touched files
gh pr view <N> -R <ORG>/<repo> --json baseRefName,mergedAt,mergeCommit,body,files \
  --jq '.baseRefName, .mergedAt, .mergeCommit.oid, .body, (.files[].path)'
```

- Stacked backend PRs are often closed into one; follow the "absorbed" or "now one PR" notes to the PR that actually merged.
- If the PR body lists response records but the API schema has no response types, read the DTO files from the merge commit: `gh api -H "Accept: application/vnd.github.raw" "repos/<ORG>/<repo>/contents/<path>?ref=<mergeSha>"`. Also check how enums are serialised (strings or numbers).

## 3. Trace every requirement to evidence

| Requirement | Must exist in | How to check |
| --- | --- | --- |
| Endpoint | backend controller + the test environment's API schema | controller in the PR files; fetch the schema and look for the path |
| **Permission key** | **a database migration that inserts the key**, plus a grant to the roles | list the migration PR's files; search the migrations folder for the key. A key that appears only in an authorisation attribute in the API code **does not exist in the database** |
| **Meaning of a field** | the backend code that fills it | read the handler, or change the state on the test environment and compare. Do not guess from the name |
| Server-defined table column | the backend's column definition, and its seed data if columns are seeded | the PR diff; if definitions are versioned, check that the version was raised |
| Database column or table | a migration | the PR files |
| Notification payload | the producer service | the PR diff: event type, entity id, fields |
| **Environment variable or feature flag** | the deployment config of **each** environment, under the exact name the service reads | find where the code binds it and compare with the name in the manifest. A misnamed variable is ignored without an error and the default applies. The test environment being right says nothing about production |
| Manual step | **no repository evidence is possible** | blocked until the owner confirms it was done, or the live probe (step 5) proves it |

## 4. Deploy status

```bash
gh run list -R <ORG>/<repo> -w <deploy-test.yml> -L 6 \
  --json headBranch,headSha,conclusion,createdAt \
  --jq '.[]|"\(.createdAt) \(.headBranch) \(.headSha[0:8]) \(.conclusion)"'
# does the latest successful run contain the merge commit?
gh api repos/<ORG>/<repo>/compare/<mergeSha>...<deployedSha> \
  --jq '"status=\(.status) ahead=\(.ahead_by) behind=\(.behind_by)"'
```

- `identical`, or `ahead` with `behind=0`, means the change is on the test environment. `behind>0` or `diverged` means it is **not**.
- The test environment is shared. If the latest run is a **feature branch** that came after the `dev` deploy, compare that branch too; it may have removed the change. Say who deployed it, so the user can ask them.
- A change merged to `dev` is not deployed until a run after the merge succeeded.
- Deploy order matters: database migrations before the API that needs them.

## 5. Live probe (optional, needs the user's logged-in tab)

Only with the user's OK and an existing session. Never type credentials. From a tab of the running app, read-only GET requests only:

- Read the current user's permissions with the app's own token. **Return only the keys in question**, never the token or the full list.
- For each new GET endpoint: `403` means deployed and gated; `404` means not deployed; `401` means no or expired token; `200` means usable; `500` means broken. Include one made-up path as a `404` control.
- Check that the environment has **data** for the feature, not only endpoints.

Your own permissions only show your role. A key missing there plus a missing migration means the key does not exist, not "ask for access".

## 6. Report before planning

1. **Ticket summary**: what the front end must do, one short paragraph, including what the comments changed.
2. **Requirements vs evidence** table: requirement · source · backend evidence (repo#PR, file) · merged · deployed · status (ok / warning / blocked).
3. **Blockers**: every blocked row. For each, a ready-to-send message to the backend owner, e.g. "The keys `<key-1>` and `<key-2>` have no migration; can you add one like `<existing migration>` and grant them to the roles?"
4. **Contract notes** the front end needs: shapes, enum format, 204 and 403 behaviour, time zones, units.

Then ask whether to proceed with front-end work despite blockers. The front end can often be built against the contract while backend fixes land; say so explicitly, and put the blockers into the PR description.

Do not post tracker comments, chat messages or deploys yourself. Draft them and let the user send them.
