# Centurian regression register

Every release records the tested commit, environment and roles, browser, commands, observed outcome and evidence for each applicable case. Use **PASS**, **FAIL**, **BLOCKED** or **NOT RUN**. Record fixture and synthetic results separately from authenticated isolated results. Any open mandatory case blocks a readiness recommendation.

| ID | Mandatory connected evidence |
| --- | --- |
| R01 | Click My Work, Workspaces and Inbox at desktop and mobile widths. Compare the same shell and design in synthetic, connected staging and production-like builds. Check deep links, status and denied targets. |
| R02 | Create and rename a notepad, recolour, drag, resize, minimise, focus and reload. Verify compact rows, semantic colours and keyboard/touch alternatives. |
| R03 | Enter and multiline capture, standalone task, inline edits, allocation, date, priority, project linking, complete and reopen. Reconcile canonical ID and audit trail. |
| R04 | Add child, indent/outdent/reparent, reject cycles, derive progress, reorder/move/link, prevent duplicate references and test safe undo. |
| R05 | All filters and scopes, delegated requests after reassignment, authorized master context, table/calendar and programme link visibility. |
| R06 | Two authorized users delegate, receive notification, complete and see the request change. Check realtime and optimistic concurrency. |
| R07 | Create/search/select workspace, membership add/remove, linked work, task/subtask creation, workspace chat and private task discussion, mentions/replies, conversion and deep links. Test nonmember direct API denial. |
| R08 | Task and workspace attach, download and preview. Simulate lost acceptance, duplicate retry and cancel. Check no leaked objects or orphan metadata and preserve drafts across updates. |
| R09 | Actual allocations/mentions and badges, links and read persistence. Exercise follow-up, escalation and review. Keep external delivery claims separate. |
| R10 | Programme dates and dependencies, follow/detach, RFQ/RFP, tracker, admin, permissions, private and archive. Compare fields, IDs and behavior with Classic. |
| R11 | Invite, session expiry and logout, inactive account, owner/admin/member/nonmember permissions, API and Storage denial, responsive input, accessibility and contrast. |
| R12 | Production-like isolated build, exact asset hashes, preview commit, cache check and rollback rehearsal. Verify no production changes. |

## Commands and acceptance

Run `npm test` from the repository root for the SQL fixture and Classic browser suites. Run `npm --prefix centurian-next test` for the Next browser suite. Set `CN01_SCREENSHOTS` to a writable directory to collect visual evidence. Review screenshots against the source commit. Run an isolated production-mode equivalent with staging credentials and real roles before release. Never use production credentials or task records in a regression test. See the [recovery evidence](recovery/CN05_REVIEW.md) for this release.
