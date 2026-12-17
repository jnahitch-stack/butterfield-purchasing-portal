# CN-05 recovery review

For the current build and review findings, see the [independent review response](CN05_INDEPENDENT_REVIEW_RESPONSE.md). The sections below record the first checkpoint.

**Release verdict — held for independent review.** This PR recovers the shared shell and several connected workflows. It does not certify feature parity or approve rollout.

## Verified baseline and impact

- Git baseline `ae0177ed26ecac4805248e552338236fabcfeb81` on `main`. The audited release was followed by a packaging change that points Wrangler at `centurian/release`. The live HTML and JavaScript matched that directory. Live HTML SHA-256 `6947248ead7b03d32de4ace5857372f7db7000517439f9179ec8d25214b70752`. Live entry JavaScript SHA-256 `e79d075cea368e0a0dd0b6b785e4bb24d2c8ca7665bccec7ea2e65064be3fad2`. These checks fetched public assets only.
- [Classic source](../../centurian/index.html) contains the existing workspace, archive, programme/tracker and formal flows. Contracts were inspected in the checked-in [migrations](../../supabase/migrations) and [database fixture](../../tests/fixtures/rev-3.9.10.sql). The review checked the open predecessor PRs #1, #11, #17, #18 and #20, along with the merged releases #21 and #22. No release assets, Worker settings, credentials or live schema were changed.
- Tested application source `14a85a5c954be4652b34c35dcedf1d0486a121a8`. Subsequent commit carries evidence and review documentation. This is the recovery build source, not the live Worker commit.

## Release notes for review

- My Work, Workspaces and Inbox are separate primary destinations in the same shell. Connected navigation retains the mounted notebook and discussion composer. Search opens My Work. Task/workspace/message links carry only IDs and resolve through the current permissions.
- Connected Workspaces has search, name-only creation gated by the existing setting and RPC, linked work, inline capture for formal projects, Chat, Files, a read-only Programme list and Details with administrator membership controls.
- Connected Inbox lists allocations and mentions, shows unread counts, and opens tasks and chat messages. Mark-read uses each existing recipient-scoped table. Workspace attachments reuse the existing private bucket and publish RPC, with allowlisted preview and explicit download.
- The previous read-only register remains available via the explicit `?mode=register-audit` diagnostic. The standard `?mode=staging` now opens the connected application shell.

## Test execution and matrix

Commands from repository root

- `npm test` — **PASS**, Classic Chromium and isolated SQL fixtures for storage RLS, reject/retry, unread cursors, permissions, master/subtasks and existing programme data. [Log](classic-regression.txt)
- `CN01_SCREENSHOTS=/tmp/cn05-screenshots npm --prefix centurian-next test` — Chromium 156.0.8078.79 on Linux. Next browser suite uses synthetic mode and an intercepted Supabase HTTP fixture for connected coverage. [Log](next-regression.txt)
- Isolated hosted Supabase readiness — **BLOCKED**. A read-only schema probe on the existing isolated project timed out connecting to its database. No production endpoint was substituted, and no live credentials were used.
- Production-like connected role rehearsal — **NOT RUN**. No isolated hosted connected session or staff test credentials were available. The ordinary build and reference asset hash verification are separate from that rehearsal.

| ID | Local evidence | Hosted isolated status and gap |
| --- | --- | --- |
| R01 | **PASS** for mounted shared-shell navigation, URL state, screens at desktop/mobile widths and browser-fixture deep link. | **BLOCKED**, real role-scoped links and screenshots pending. |
| R02 | **PASS** for synthetic drag, resize, rename, colour, reload and keyboard/touch tests. | **BLOCKED**, full connected notebook gesture replay and visual sign-off pending. |
| R03 | **PASS** for connected fixture task capture/retry and canonical completion. | **BLOCKED**, verify authenticated writes, audit and all inline fields. |
| R04 | **PASS** for synthetic nesting, moves, links and undo. Connected canonical reparent is pending. | **BLOCKED**, existing hierarchy write guard and design for additive RPC. |
| R05 | **PASS** for synthetic filters and readable parent context, and the read-only connected register fixture. | **BLOCKED**, table/calendar and delegated visibility parity incomplete. |
| R06 | **NOT RUN** for two-user realtime; write guard and optimistic version contract are present. | **BLOCKED**, two authorized sessions, concurrent writes and automatic event updates needed. |
| R07 | **PASS** for connected fixture navigation and opening a chat message. Existing SQL fixture checks membership and links. | **BLOCKED**, create/conversion/references, live chat, membership verification and deny cases still needed. |
| R08 | **PASS** for fixture workspace/chat and task uploads, retry identity and composer draft retained across navigation. Classic SQL fixture checks object policies. | **BLOCKED**, real preview/download/retry/cancel, task draft across switching tasks, orphan cleanup and membership removal. |
| R09 | **PASS** for fixture read update, mention deep link, unread filtering and badge count. | **BLOCKED**, full accountability lifecycle, role verification and realtime. |
| R10 | **PASS** for Classic SQL baseline. **NOT RUN** for connected programme mutations and RFQ/RFP/admin/archive parity. | **BLOCKED**, full functional integration or explicit approved fallback needed. |
| R11 | **PASS** for fixture sign-in, inactive account rejection and production-project guard. | **BLOCKED**, real invitation, expiry, role and direct API verification, full connected accessibility. |
| R12 | **PASS** for read-only live asset/baseline comparison. | **BLOCKED**, production-like isolation and rollback rehearsal required. |

## Preview and screenshots

Build the preview from the tested source with `npm --prefix centurian-next run build`. From that checkout run `python -m http.server 4176 --bind 127.0.0.1 --directory centurian-next/dist` and open `http://127.0.0.1:4176/`. The default is the synthetic demo. For the connected view, install an authorized isolated staging configuration following the [adapter instructions](../../centurian-next/docs/CALM-LAKE-ROLLOUT.md), then open `/?mode=staging`. The test command reproduces the connected HTTP fixture evidence without credentials. The preview package beside this report is safe to run locally and contains no production configuration.

| Connected Chromium screens with HTTP fixture data | Desktop | Mobile |
| --- | --- | --- |
| My Work | [Desktop](screenshots/connected-my-work-desktop.png) | [Mobile](screenshots/connected-my-work-mobile.png) |
| Workspaces | [Desktop](screenshots/connected-workspaces-desktop.png) | [Mobile](screenshots/connected-workspaces-mobile.png) |
| Inbox | [Desktop](screenshots/connected-inbox-desktop.png) | [Mobile](screenshots/connected-inbox-mobile.png) |

## Proposed continuation and recovery

1. Restore access to an isolated backend using approved synthetic role accounts. Verify owner, admin, member, nonmember and disabled accounts with direct API denial evidence. Exercise actual database and Storage services. Resolve the gaps in the permanent functional specification, and record each result in the regression register.
2. For reparenting, design an additive, permission-checked SQL RPC around the existing parent guard. Recheck task and parent permissions, compatible project/private scope, row versions, cycle prevention, programme constraints, and audit. Serialize concurrent hierarchy changes and rehearse rollback against fixtures and isolated staging before proposing a live migration. Leave current write guards in place until then.
3. Complete connected governance and business workflow parity, or present a clearly labelled, authorized Classic fallback for independent review. Before rollout reconcile IDs, ownership and deadlines and demonstrate rollback. A product decision is needed on whether to restore Classic temporarily while the recovery continues. The reference is the last verified Classic build from `3c676a1`; verify the exact deployment version in Cloudflare history and rehearse restoration before activating it. The restore is an application rollback using the same Supabase data and Storage, with no database migration or copy. Capture the outgoing version and verify normal permissions and uploads after an approved restore.
4. Submit one review through the principal Project Bridge conversation. Keep rollout held until the owner explicitly approves the named build and independent reviewers have signed off the connected matrix. No automatic workflow or routine repeat approval request is needed.

The only external dependency identified in this review is authorized access to a healthy isolated backend and synthetic test accounts. That platform authorization remains independent of product approval. Any temporary Classic restoration is a product decision for the principal review conversation.
