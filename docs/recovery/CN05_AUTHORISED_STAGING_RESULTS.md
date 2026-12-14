# PR #24 authorized staging results

**Keep the draft open and rollout held.** The existing isolated Supabase project now has the Quick Work schema required by PR #24. Authenticated testing remains blocked by the absence of synthetic Auth accounts and a supported Auth-admin action in the current connection. This report is the handoff for independent review in the principal Project Bridge conversation.

## Scope and preflight

- The authorization on PR #24 permits necessary staging migrations and synthetic test accounts on the existing project. It does not permit production changes or deployment. The verified target was **Centurian Pre-construction Beta**, project `neuocawfsaeplnlhhuyf`, status `ACTIVE_HEALTHY`.
- Tested application source `6ad349193508a15c2e0183aae9888eff379b32f8`. The draft before this report was `bf255fd9545370f732ca24f958e1beda66c7c3fc`. No application source or packaged deployment assets changed.
- The staging ledger ended with `beta_programme_context`. The catalogue already contained all six task columns needed for the tested paths, the deadline anchor and permission functions, both original named project constraints and one settings row. There were zero Auth users, tasks, project rows or project constraint violations. The two Quick Work RPCs were absent.
- The smallest sequence for the requested entry points was the existing baseline through Programme Context, followed by [Quick Work](../../supabase/migrations/20261214150000_quick_work.sql). No extra prerequisite migration was needed for these RPCs. The separate programme allocation, department-function and notebook migrations were outside this staging change. This finding covers the required staging entry points and makes no programme or admin parity claim.
- The reviewed migration ran in one transaction. Before applying it I captured the definitions and ACLs of the four replaced functions and both original constraints into local restricted rollback evidence. SHA-256 `ae3930f831cb85e7591b7acd70854f830f93eb6f99192f411dd521555f4e94b9`. The rollback plan restores the previous definitions and constraints and removes the three added RPCs, with no cascade. Recheck dependencies and the original constraint conditions before any reversal, especially if name-only workspaces have since been created. Rollback was not executed or rehearsed.

## Verified results

| Check | Result |
| --- | --- |
| Apply Quick Work to verified isolated staging | **PASS**. Migration connector reported success and the ledger recorded `20261214181049 quick_work`. |
| Exact `capture_task(uuid,text,text,uuid,uuid,text,date)` and `create_workspace(uuid,text)` signatures | **PASS**. Both exist, with EXECUTE granted to the authenticated role and denied to the anonymous role. This is a catalogue check. |
| Direct anonymous RPC attempts | **PASS**. PostgREST returned HTTP 401 and SQLSTATE `42501` for each RPC. |
| Auth, REST and Storage availability | **PASS** for health only. Auth and Storage returned HTTP 200. Anonymous REST task read returned HTTP 401, and catalogue privileges confirm no anonymous task SELECT. |
| Private Storage baseline | **PASS** for configuration only. Both staging buckets are private. Cross-role download, preview and access revocation were not tested. |
| Preservation | **PASS**. Auth user, task and project counts remained zero. No application records were written. |
| Five synthetic role accounts and real sign-in | **BLOCKED**. The project has zero Auth accounts. The available Supabase connection exposes migrations and SQL, and publishable keys for normal sign-in. It does not expose supported Auth administration. No authorized staging Auth-admin credential is configured in the execution environment. Direct changes to `auth.users` were not used. |
| Two-user register refresh, permissions revocation, draft/preview cleanup and notification concurrency | **BLOCKED** on synthetic-account provisioning. |
| Authenticated R01–R12 and rollback rehearsal | **BLOCKED** for authenticated cases. Rollback rehearsal **NOT RUN**. Historical fixtures were not rerun and do not count as connected evidence. |

## Single remaining authorization dependency

Provision the five synthetic accounts through the existing staging project's **Authentication → Users** dashboard or its supported Auth Admin API. The roles are two active workspace participants, an application administrator, an active workspace nonmember and an inactive member. Apply corresponding staging membership and permission fixtures through authorized application administration. Use synthetic addresses that match the staging application's domain rules, without using staff identities or sending real employee mail. The administrator can either provision the accounts and supply authorized test sign-in access through the approved secure channel, or bind a staging-only Auth-admin credential through the approved secret mechanism so provisioning can proceed. No key, password or token belongs in GitHub or chat.

Once access is present, first test both authenticated RPC operations and the two-session task register, then revoke access while a draft and private preview are open. Verify stale data is cleared, current authorized drafts survive and direct REST/Storage access is denied. Follow with notification pagination under concurrent writes and R01–R12. The current automatic Workspace and Inbox refresh is still separate from canonical task-register refresh. Any correction should be scoped to connected testing. Canonical reparent/detach, accountability, programme/admin, table/calendar and full parity remain open.

No new resource was provisioned and no production system was accessed or changed. No merge or deployment was made.
