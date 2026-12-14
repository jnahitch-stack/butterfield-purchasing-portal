# NB-01 G2 pilot review

This branch integrates the notebook canvas into My Work for an explicitly enabled pilot user. It reuses the task register, capture RPC, task editor, workspace navigation and programme controls. The legacy My Work view remains available from the canvas. Team, table, calendar, workspaces, programme, formal requests, permissions and archive retain their existing routes.

## What is saved

- Manual notebooks store ordered references to readable tasks. Adding or moving a reference does not change the task. Removing a notebook cascades to its references only.
- Automatic notebooks store filters over authorised tasks. Global scope and filters intersect with each notebook. A matching subtask retains readable ancestors as context. Potentially restricted siblings are excluded from the input set.
- Notebook ordering, width, collapse, focused notebook and scope are saved in the database. Task and discussion data stay in the existing records. Global filters and tree expansion are page-session state.
- Capture inherits a permitted workspace and department where unambiguous. Assignee filters do not change the default owner. Outside-scope saves display a confirmation. If a task saves but its notebook reference fails, the remaining draft retries the reference with the same task identifier.
- Completion, assignment and deadline editing reuse the existing permissions. Programme-controlled dates link to the programme. Existing reopen rules and derived parent statuses are retained. The legacy full form retains its current constraints, while the notebook quick-capture route supports children on standalone tasks.

## Schema and access

`20261214160000_nb01_notebooks.sql` adds three tables, validation triggers and two security-invoker RPCs. It contains no task backfill, no changes to legacy task columns, grants or policies, and no pilot enrolment.

| Object | Scope |
| --- | --- |
| `nb01_pilot` | Operator-managed enablement keyed by Auth user ID. Active employees can read their own flag and update only their own scope and focus. |
| `nb01_notebooks` | Only the enabled owner can read or mutate a notebook. A new project filter must reference a readable project. |
| `nb01_references` | A reference requires notebook ownership and a readable, non-private, unarchived task. Task access is checked on each reference query, including after a membership change. |
| `nb01_add_reference`, `nb01_swap_order` | Atomic moves and reordering under the caller's existing row policies. |

## Verification

- Run `npm test`. The database fixture applies the migration and compares complete task records before and after, including after disabling a pilot. It covers owner isolation, an inactive account, an unapproved user, attempts to modify enablement, reference moves and revoked workspace membership. This is a migration dry run on synthetic data, not a production replay.
- To regenerate the screenshots, run `NB01_G2_SCREENSHOTS=docs/nb01-g2 npm run test:browser`. The Chromium suite checks the classic path for users outside the pilot, notebook creation, standalone capture and child linking, a simulated reference failure and idempotent retry, existing-task references, person filtering with ancestor context, mobile width, and the flag fallback. The browser test uses a synthetic Supabase client. The database tests exercise actual PostgreSQL policies.
- [Desktop](desktop.png) · [Mobile](mobile.png)

### NB-01 acceptance status for this gate

| IDs | Status |
| --- | --- |
| A01–A03 | Local capture, standalone hierarchy, and shared identity tested. Employee timings and deployed integration await pilot. |
| A04–A06 | Local notebook references, owner-scoped settings and parent context tested. Manual layouts share no task permissions. Hosted cross-device preferences and filter continuity between alternate legacy views still need UAT. |
| A07–A09 | Existing assignment, due-date, project linkage and workspace paths are reused. Additional real-person delegation and timer checks await pilot. |
| A10–A12 | Existing chat, files and formal workflows are covered by the baseline regression. New contextual discussion and follow-up remain G3. |
| A13–A16 | Local RLS and regression passed. Hosted direct API and role checks, concurrent operator sessions and real-world network recovery await staging. |
| A17–A18 | Existing inbox remains. New notification integration and external delivery belong to later gates. |
| A19 | Chromium checks keyboard capture and 390 px overflow. Full accessibility and employee device review remain. |
| A20 | Local data reconciliation and flag fallback checked. Staging backup and restore still need rehearsal. |
| A21 | No timing targets are claimed. Stage representative workloads and measure capture speed, filter latency and request volume. |

## Staging and rollback

Before any production change, capture the deployed commit and migration history, rehearse database and object-storage recovery, and run the migration against an isolated Supabase copy with synthetic roles. Compare task IDs, parent IDs, owners, statuses, project and activity IDs, chat, evidence and permissions both before and after. Publish the branch to an isolated preview using that staging project. Use an authenticated nonpilot control account and an enabled pilot account.

After separate production approval, apply the additive migration first, then deploy the reviewed frontend to the existing Worker. Confirm a normal account sees the legacy My Work, then enable only approved Auth user IDs through the administrative database path. Record the pre/post reconciliation and signed-in outcomes. To roll back, disable the affected pilot rows and reload. If necessary, restore the prior frontend deployment. Retain the notebook tables and existing task data.

No production deployment, schema change or pilot enrolment is part of this PR.
