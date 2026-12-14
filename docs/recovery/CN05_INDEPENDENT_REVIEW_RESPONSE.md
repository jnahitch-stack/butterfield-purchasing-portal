# PR #24 independent review response

**Release held.** This response supersedes the tested-source and implementation status in the original [checkpoint report](CN05_REVIEW.md). The original baseline record is retained. No production data, credentials, deployment assets or Worker configuration changed.

## Review findings and disposition

| Review item | Changes in this revision | Remaining |
| --- | --- | --- |
| 1. Isolated backend | Repeated a bounded read-only SQL probe and checked the staging REST front door independently. | Hosted authenticated regression and preview remain blocked. See diagnostics below. |
| 2. Classic and approved Next parity | Added personnel-only assignment through the existing version-checked task write, notebook-reference undo that applies only to the current layout, and authorized task-history reads. | Canonical reparenting, formal project detach, task-wide undo, table/calendar, programme graph and edits, tracker, RFQ/RFP and admin/private/archive parity are open. The existing database guards are retained. |
| 3. Workspaces | Workspace action drafts are per workspace and discussions keep drafts while switching authorized tasks. Non-formal spaces use the established atomic create/link RPC. Workspace chat can pass the source message to that same RPC. Linked rows refresh after capture, when the task ID set changes, and on a bounded timer/focus refresh. The refreshed workspace list drops revoked workspaces. | General task references in chat, live membership revocation and persisted draft/cancel behaviour for all file failure states still require verification or implementation. |
| 4. Inbox | Recipient feeds load in stable pages, refresh every 30 seconds while visible and on window focus, and keep allocations whose task is unavailable as generic entries with safe links. Mark-read still uses the existing recipient-scoped contracts. | True realtime, follow-up/escalation/review, completion/deadline events and the delegated-request lifecycle are incomplete. Isolated two-user verification and concurrent pagination changes remain untested. External deliveries remain future scope. |
| 5. Shell | URL is authoritative for task and workspace selection. Empty routes, history and inaccessible IDs no longer depend on mirrored selection. Previously opened task discussions stay mounted only while their task is in the authorized register. | Connected visual and accessibility sign-off against live isolated roles is pending. |
| 6. Regression evidence | Added connected HTTP-fixture cases for Back/Forward, task/workspace drafts, existing atomic workspace linking, and withdrawn task access. | Required hosted R01–R12 remain **BLOCKED**. No authenticated role, Storage or rollback rehearsal is claimed. |
| 7. Release and recovery | Rechecked public assets and Classic rollback provenance. PR stays in draft. | Verify the Cloudflare deployment-version ID under existing account access before an approved rehearsal. No restore was attempted. |

## Isolated staging diagnostics

The existing **Centurian Pre-construction Beta** Supabase project reports `ACTIVE_HEALTHY` in the management plane in London (`eu-west-2`). The REST front door returned HTTP 401 on an unauthenticated probe with successful TLS verification. The project SQL connector returned `Connection terminated due to connection timeout` for a read-only query of the database name and the tasks table. This establishes a management SQL connection failure and confirms HTTP/TLS reachability of the gateway. With the existing enabled staging publishable credential, the Auth health endpoint and a zero-row REST tasks request returned HTTP 526 even though the client validated the edge TLS certificate. Storage status returned HTTP 200. The Auth and REST error responses had Cloudflare ray IDs `a69f17a44f6a0ef9-ORD` and `a69f17a75cea10f9-ORD`. This narrows the failure to the upstream Auth/REST path and database connectivity. The provider-side cause still needs confirmation. No production substitution, project creation or live change was made.

Minimum external dependency is an authorized staging administrator checking database and gateway health on the existing project, then providing access to synthetic owner, administrator, member, nonmember and inactive test accounts through the approved credential channel. No production grants are needed.

## Outstanding contracts

- **Canonical reparent and detach.** Propose an additive, versioned operation which validates both visible and editable endpoints, workspace and private scope, and the existing programme authority. It must serialize conflicting hierarchy edits, reject cycles, leave audit triggers active and roll back link and task updates together. Rehearse permission denials, races, rollback and compatibility on isolated data before proposing a migration. Direct client writes to constrained parent/project columns are deliberately avoided.
- **Formal and administrative parity.** Classic remains the comparison artifact for formal programme dependencies, tracker, RFQ/RFP, approval, administration, archive and private work. The connected build does not yet replace those flows. The product owner must decide separately whether to authorize any labelled Classic fallback or temporary restoration.
- **Accountability.** Use real recipient-scoped persisted events and define authorized producers before surfacing follow-up, escalation, review, completion and deadline events. The existing Inbox still consumes allocation and mention feeds only.

## Rollback provenance

Current live public HTML SHA-256 `6947248ead7b03d32de4ace5857372f7db7000517439f9179ec8d25214b70752` and entry JS SHA-256 `e79d075cea368e0a0dd0b6b785e4bb24d2c8ca7665bccec7ea2e65064be3fad2` match the recorded release at `ae0177ed26ecac4805248e552338236fabcfeb81`. The Classic rollback candidate is commit `3c676a1` and its [successful Workers Build](https://dash.cloudflare.com/c0ef83f935a0de3356a294a3938e3c7c/workers/services/view/calm-lake-a985/production/builds/d50bbd2b-9a0f-4a32-b909-3e5532ae1b0c). Classic source SHA-256 `a34a720844190e985c8298b27572325e29bdd1c2e8e7882ac4ab64f471fc06d1`. The Workers Build ID is not a deployment-version ID. Confirm that version in Worker history and rehearse against isolated data before restoration is considered. An approved rollback must preserve the existing database and Storage, verify sign-in, task counts and attachment permissions, and retain both Worker versions for recovery.

## Verified evidence

Tested source `6ad349193508a15c2e0183aae9888eff379b32f8`. The evidence-only follow-up commit does not change application code.

- Next browser suite, Chromium 156 on Linux, `CN01_SCREENSHOTS=/workspace/work/cn05-rereview-screens npm --prefix centurian-next test` — **PASS**, 13 of 13. [Log](next-regression.txt)
- Classic Chromium browser and SQL fixture suites, `npm test` — **PASS**. [Log](classic-regression.txt)
- R01, R07, R08 and R09 have additional **PASS** observations in the connected HTTP fixture, as described above. For hosted isolated testing, all R01–R12 are **BLOCKED**. Rollback rehearsal is **NOT RUN**.
- [Six desktop and mobile screenshots](screenshots) use the connected HTTP fixture. [Preview package](centurian-cn05-preview.zip) runs locally with synthetic data by default and has no live connection configuration. Extract it, run `python -m http.server 4176` in the extracted directory and open `http://127.0.0.1:4176/`.
