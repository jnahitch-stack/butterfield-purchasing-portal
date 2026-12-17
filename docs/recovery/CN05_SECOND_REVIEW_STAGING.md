# CN-05 second independent review

**Decision for Project Bridge review — keep PR #24 in draft and keep rollout held.** The existing isolated staging infrastructure is reachable again. The application environment still cannot support authenticated regression because it has zero Auth accounts and lacks two required task entry points. Broader feature work remains paused.

## Staging status on 14 December 2026

These were bounded, read-only checks on the existing **Centurian Pre-construction Beta** project, `neuocawfsaeplnlhhuyf` in London (`eu-west-2`). No records, settings or credentials were changed.

| Check | Observed result |
| --- | --- |
| Supabase management status and SQL | `ACTIVE_HEALTHY`. `select 1 as staging_connection_ready` returned 1. The migration ledger and catalogue also responded. |
| Auth health | HTTP 200 from GoTrue, with successful TLS verification. Cloudflare ray `a69f20165a2f1923-ORD`. |
| PostgREST zero-row task request | REST reached Postgres and returned HTTP 401 with SQLSTATE `42501` for the anonymous role. This is expected access denial. No grants were changed. Cloudflare ray `a69f201b7eee0ef9-ORD`. |
| Storage health | HTTP 200, ray `a69f201daab20ef9-ORD`. This checks availability only. Authenticated file access remains unverified. |
| Earlier Auth and REST 526 and SQL timeout | Not reproduced. The provider-side cause remains unknown. No restart or recovery operation was applied. Keep the prior ray IDs in the [first response](CN05_INDEPENDENT_REVIEW_RESPONSE.md) for support if the failure returns. |
| Browser smoke | The unmodified CN-05 preview package, application source `6ad349193508a15c2e0183aae9888eff379b32f8`, opened its sign-in screen with the existing staging URL and publishable configuration in Chromium. No sign-in was attempted. Direct Node HTTPS from the runner returned connection refused, while the environment's curl path succeeded. This is a runner-path observation and does not establish authenticated connectivity from Chromium. |
| Auth account readiness | `auth.users` contains **0** accounts. There is no existing synthetic account to sign in with. |
| Schema readiness | Task, workspace, message, file, mention, project and notification tables are present. The legacy task link, space task creation, message send and read-cursor functions are present. `public.capture_task(uuid,text,text,uuid,uuid,text,date)` and `public.create_workspace(uuid,text)` are both absent. The staging migration ledger stops at `beta_programme_context` and does not include Quick Work. |

## Minimum administrator action

The present blocker is test configuration, so no restart, paid resource, production substitution, elevated public grants or secret sharing is needed.

1. On the existing isolated project only, a staging administrator should compare its migration ledger with the repository and prepare a staging-only approval for the missing ordered prerequisites and Quick Work migration. The checked-in `20261214150000_quick_work.sql` defines both missing RPCs. Confirm the actual prerequisite chain against the catalogue because the earlier isolated migration timestamps differ from the repository filenames. Keep any wider parity migration outside this authorization. The second review authorized no migrations, so none were applied.
2. Using the existing staging authentication and role administration, authorize synthetic role fixtures for two active workspace members, an administrator, a nonmember and an inactive account. The two members should be able to exercise ownership transfer and notifications under the existing rules. Provide authorized test sign-in access via the approved secure channel. Do not reuse staff credentials or copy production data.
3. After those two prerequisites, run one readiness pass against the same staging project. Verify Auth, both RPC signatures, test-role sign-in, task register reads, anonymous denial and private Storage isolation. If 526 or the SQL timeout returns, capture fresh ray IDs and UTC timestamps, then have the staging administrator raise an existing-project support case instead of looping on health probes or changing credentials.

## Baseline and mergeability

GitHub CLI and the REST PR endpoint both returned mergeable, clean for PR #24 at reviewed head `a1db22ae4843d31a0f0f087835fbc966423d8bb2`. Its base and local three-way merge base are `ae0177ed26ecac4805248e552338236fabcfeb81`. Before this report, the recovery branch was four commits ahead and zero behind. Git's read-only merge-tree check reported no content conflicts. The earlier `mergeable=false` observation was not reproduced. No rebase, merge or baseline change was needed. A clean merge check is not release approval.

## First connected tests after readiness

1. Sign in with two isolated member accounts in separate browser sessions. Create a task and an attachment in one session. Verify the second session sees the canonical task after the agreed refresh interval and can open only authorized content. Revoke task and workspace access while the second session has a drawer open, an unsent draft and an attachment preview. Confirm that revoked rows disappear on authorization refresh, stale drafts and cached previews are discarded, and direct storage download is denied. Verify that drafts for still-authorized items survive the refresh.
2. Check register refresh as its own test. The current source rereads the register at sign-in, on manual refresh and after successful local writes. The timed refresh in ConnectedCollaboration covers workspace lists/links and Inbox. Another user's task creation or task permission change can therefore leave the current canonical register stale. Check this before crediting linked-list or Inbox refresh.
3. Insert notifications from the other session while reading multiple pages. Verify no duplicates or omissions, stable cursor and badge behaviour, recipient-only read updates, authorized links and denied routes. Test upload cancellation and retry, unsent draft handling and history visibility with all synthetic roles.
4. Record real staging evidence for R01–R12 and rehearse rollback in isolation. All authenticated cases remain **BLOCKED** for now and rollback is **NOT RUN**. Existing fixture results are historical and were not rerun for this review. Canonical reparent/detach, accountability, programme/admin parity and table/calendar remain on the recovery list. Keep these changes paused until real connected testing is available.

No additional infrastructure cost was incurred. No production deployment, mutation, rollback, migration, account change or merge was performed. This report is the single handoff for the principal Project Bridge conversation.
