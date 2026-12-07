# Release history

Git history establishes repository revisions. A commit title or branch name records the change as described in Git. Deployment evidence is recorded separately.

## Unreleased — Documentation baseline

Introduce the six permanent development documents and the release maintenance workflow. Documentation-only. No migration required.

## Centurian revisions

Commit records below are dated 7 December 2026. The public Cloudflare root served Rev 3.9.10 on that date and its HTML matched `centurian/index.html` at the reviewed commit byte for byte. This check confirms the served frontend asset. Authenticated workflows and the Edge Function deployment were outside this check. The brief reports a JavaScript syntax check for 3.9.10.

| Revision | Commit | Change recorded in Git |
| --- | --- | --- |
| 3.9.10 | `eb87c69` | Project file drop, chat attachments and private previews. |
| 3.9.9 | `3620d87` | Persistent project chat and live task discussions. |
| 3.9.8 | `dd58b0e` | Demonstration revision without a database migration. |
| 3.9.5 | `c109090` | Rolling calendar workspace and attention dashboard. |
| 3.9.4 | `4b24505` | Task attachment previews, Realtime sync and stale-edit protection. |
| 3.9.3 | `31dabaa`, `71ad5b3` | Employee activation and private links, backed by the tracked invitation function. |
| 3.9.2 | `4a57134` | Inline completion, My Requests scope and legacy-action exclusion. |
| 3.9.1 | `96de043` | Personnel selectors, task history and simplified action types. |
| 3.9 | `1c6176f` | Task register, notifications, sorting and scope changes. |
| 3.8.1 | `8845bc3` | Derived master status and workload counter changes. |
| 3.8 | `34bd073` | Calendar-first layout, department colours and request filters. |
| 3.7 | `9fb5062` | Formal owner names and distinction between historical assignments and logins. |
| 3.6 | `e7118df` | Inline actions, catalogues and red branding. |
| 3.5 | `0fe5efb` | Unified work views and scheduling. |
| 3.4 | `346e79b` | Archive, workspace cleanup and employee permissions. |
| 3.3 | `1e32aab` | Consolidated work management, editable fields, subtasks and allocation notifications. |
| 3.2 | `78c8d58` | Centurian commercial workspace. |

The original purchasing prototype is present in April 2026 Git history, including `server.js` and `package.json` at `76f3beb`. The reviewed repository had no Git tags or GitHub Releases. No entries for 3.9.6 or 3.9.7 were found in the reviewed `main` history.

## Future entries

Record revision and date, PR or commit, user-visible changes, migrations and rollout order, validation and limitations, deployment status and rollback or recovery. Update the entry when post-deployment checks are complete.
