# NB-01 · Notebook discovery and prototype

G0 and G1 only. Open [the prototype](index.html) in a browser. No backend, credentials, live records or notification provider are used. The scenario opens in Team scope to make the shared task easy to compare. The production default remains a decision for the pilot. Changes are saved in this browser's local storage.

## Try it

1. Filter by **Alex Morgan**. Find **Check supplier prices** under **Issue tender** in the Leeds notebook. The master stays visible as context.
2. Clear filters, complete that action in the client notebook and check **Quotes** and **Workspaces**. All three show the same task.
3. Capture an action in **My scratchpad**, add a standalone child and assign it to Sam. Try **My requests** and open **Inbox** for the simulated allocation.
4. Open a task discussion. Write a draft, close the drawer and reopen it. The draft is retained during the page session.
5. Add a manual notebook, add or move an existing reference, then remove the notebook. The underlying action remains available in other views when it matches.

[Desktop screenshot](desktop.png) · [Mobile screenshot](mobile.png)

## Baseline and findings

GitHub main at `55c97ba` matched the served Calm Lake HTML byte for byte. The visible revision was 3.9.13. The live migration registry included `department_functions` and `quick_work` (live version `20261214134612`). No authenticated live workflow or full live policy audit was performed. Repository README, issue 7 release notes, and the six Project Bridge documents on `docs/project-bridge-documentation` were reviewed. The baseline main tree has no AGENTS.md. The Project Bridge documents define the responsibilities and safeguards retained by NB-01.

| Area | Observed route and dependency | Implication |
| --- | --- | --- |
| Work capture | My Work and Team List use quick capture over the Supabase `tasks` table and `capture_task` RPC. The full task form, workspace message conversion and programme actions are separate entry points. | Keep task identity and request-specific validations. Inventory both quick and full legacy create paths before moving defaults. |
| Hierarchy and roll-up | Team List applies filters before deciding which rows are roots. My Work builds roots from visible personal work. Parent status is derived from eligible visible children. Some full-form subtask paths require a linked project while quick capture can create standalone children. | Keep authorised ancestors and preserve roll-up semantics. Reconcile legacy create paths and test completed parents, cancelled children and review records. |
| Workspace | Existing space, beta-project and membership relations join canonical tasks to collaboration. Workspaces expose chat, task discussion, files, programme and members. | Keep IDs and authorisation intact. Reuse the existing linking transaction, check assignee access and reject incompatible child associations. |
| Programme and formal work | Programme tasks use activity links and deadline controls. Table, calendar, project tracker, RFQ/RFP, reviews, private register, archive and admin remain separate legacy surfaces. | Keep legacy navigation during pilot and retain controlled date and formal approval paths. |
| Requests and inbox | Existing creator, owner, personnel IDs, task history, allocations, workspace unread and chat mentions are separate signals. Realtime can rerender views. | Verify authorisation and requester semantics across several reassignments. Keep delivery, read and task status separate. Preserve active drafts and scroll position. |

### Decisions for prototype review

- Scope filters apply to the same notebook renderer. A visible master can provide context for a matching child without contributing another operational action. The prototype displays all synthetic data. Production roll-up must use permitted data and avoid exposing restricted children through counts or status.
- Existing ordinary actions can grow children with the same ID. The demo allows reopening and growing a completed group through a new child. Choose and test the final workflow for completed parents and cancelled children before G2.
- Manual membership points to task IDs and opening a master reference includes its tree. Moving a reference changes its notebook only. The prototype can simulate reassignment, but its local requester rule is insufficient evidence for legacy reassignment or personnel without accounts.
- NB-01 supersedes conflicting issue #7 presentation choices, including replacing separate primary My Work and Team presentations with scopes. Existing production routes stay available until reviewed. The Project Bridge programme and formal workflow requirements still apply.
- Browser-local persistence and seeded Team scope are demo choices. Synchronised preferences, role isolation, system activity and delivery are later work.

## Gate plan and proposed data changes

| Gate | Deliverable and dependency |
| --- | --- |
| G0 | Baseline, route inventory, conflicts and proposed mapping in this document. Full authenticated policy and data inspection remains a G2 prerequisite. |
| G1 | Standalone synthetic canvas and a browser regression. Validate it with staff before changing the production landing page. |
| G2 | Pilot flag and additive owner-scoped notebook definitions, ordered task references, and personal layout settings. Keep existing task/project IDs. Use authorised task reads for all reference hydration, membership search and aggregates. The proposed RLS uses both read and write ownership checks on notebook and layout rows. Reference mutations verify notebook ownership and existing task readability. A reference confers zero task rights. No SQL or grants are included here. |
| G3 | Integrate the discussion drawer and existing chat/files, formal request workflows and in-app inbox. Verify deep links and access after reassignment or membership removal. |
| G4 | Approve provider, cost, sender, devices, timing and escalation directory. Then test transactional outbox dedupe, preferences, retries, reauthorisation and delivery in isolation. |
| G5 | Rehearse restore, compare IDs and relationships before/after, collect pilot timings and approval, roll out through the existing Worker. Disable the flag or restore prior assets for UI rollback, retaining additive data. |

For G2, take a verified database and object-storage backup, record the current Worker commit and migration registry, and compare task identities, hierarchy, ownership, permissions, workspace links, evidence and messages before/after a staging migration. Exercise inactive user, nonparticipant, assignee, requester and admin direct API/Storage access. Require explicit migration and deployment approval. This prototype itself can be rolled back by stopping the isolated preview.

## Acceptance status

Prototype check: `NB01_SCREENSHOTS=docs/nb01 node docs/nb01/check.mjs`. The baseline database and Chromium suites also passed against synthetic fixtures. These results do not satisfy live release checks.

| ID | Status and evidence |
| --- | --- |
| A01 | Prototype pass for text capture; live persistence and usability timing not run. |
| A02 | Prototype pass for standalone child and hierarchy; server cycle checks and timing not run. |
| A03 | Prototype pass for one checkbox edit across two notebooks and workspace. |
| A04 | Partial. Adding a reference and deleting its notebook without losing the task were checked; moving and independent order await walkthrough. |
| A05 | Partial. Rename and same-browser reload checked; cross-device and owner isolation not run. |
| A06 | Partial. Person filter retained master context; legacy alternate views not integrated. |
| A07 | Partial. Demo assignment and Inbox checked; authorised workflow, audit and timings not run. |
| A08 | Partial. Shared completion checked; live date protection and conflict handling not run. |
| A09 | Not run. Demo workspace selection only. |
| A10 | Partial. Contextual discussion and demo reply checked; live chat conversion and backlink not run. |
| A11–A14 | Not run for notebook feature. Follow-up and formal review, storage, permission boundary and concurrent writers require integration. |
| A15 | Partial. Invalid line remains after partial capture. Realtime, attachments and ambiguous network retries not run. |
| A16 | Baseline regression pass on local fixtures; authenticated live legacy UAT not run. |
| A17–A18 | Not run. No durable or external delivery in this prototype. |
| A19 | Partial. Keyboard capture, desktop/mobile widths and no horizontal overflow at 390 px checked. Screen-reader and full keyboard walkthrough not run. |
| A20–A21 | Not run. No migration, rollback rehearsal or employee performance measurements. |

No production release or version bump. No database schema, permissions, messages or records changed.
