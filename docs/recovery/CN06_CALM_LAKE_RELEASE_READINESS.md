# Calm Lake release readiness for technical PM approval

**Current decision — NO-GO for live execution.** The existing Calm Lake Worker is the approved business-beta destination. The frozen candidate builds against the existing application configuration and the eight required migrations are identified. Live execution still requires explicit approval for this Worker and database, a verified backup and rollback version, and assigned operators. Isolated staging remains a rehearsal database. Separate hosted-beta work is closed.

## Verified baseline

| Item | Read-only evidence on 15 December 2026 |
| --- | --- |
| Worker and source | `calm-lake-a985.jnahitch.workers.dev` serves HTML, entry JS, CSS and the lazy connected application chunk that match the committed assets at `ae0177ed26ecac4805248e552338236fabcfeb81` byte for byte. GitHub reports this as the current `main` head and shows a successful Workers Builds check for this Worker. The build record does not expose the active Cloudflare Worker version or deployment ID. [Current Workers Build](https://dash.cloudflare.com/c0ef83f935a0de3356a294a3938e3c7c/workers/services/view/calm-lake-a985/production/builds/bbeec041-46a4-47a7-a221-dcd22538f8f4) |
| Backend and config | The existing public application config points to the established Calm Lake Supabase project `qojzhtkqigygwqzatkqc`. The frozen Calm Lake build retains the config asset byte for byte against current release source. The package must keep that binding and the existing publishable configuration. No credentials are reproduced in this report. |
| Existing records | 5 Supabase Auth accounts, 4 active task members, 1 administrator record, 96 tasks including 42 children and 22 archived records, 21 spaces, 8 messages, and 6 existing task-evidence objects. Project-file metadata, NB-01 notebooks and NB-01 references each have zero records. Auth, membership and administrator counts describe different tables and do not establish individual roles or whether any account is synthetic. |
| Security baseline | Both file buckets are private. RLS is enabled on tasks, workspaces, messages and NB-01 notebooks. The restrictive project-scope policy is present. Anonymous task-column SELECT is denied. Authenticated checks with current business users remain a cutover gate. |

## Exact change proposed

**Database.** The live ledger already includes Project Spaces, chat mentions, pre-construction beta, programme context, existing-task programme allocation, department functions, Quick Work and NB-01. The most recent two entries are hosted `20261214134612 quick_work` and `20261214155244 nb01_notebooks`. Their hosted timestamps differ from source filenames. Both Quick Work entry points and the programme-allocation RPC exist. All nine corrective tables are absent. Approve **only** these eight frozen migrations in this order, using their previously recorded checksums. The isolated-staging authorization does not transfer to Calm Lake. [Exact SHA-256 manifest](CN06_HOSTED_BETA_AUTHORIZATION.md#exact-staging-migration-set) · [Isolated rehearsal and receipts](CN06_HOSTED_BETA_EXECUTION.md)

1. `20261215101500_notebook_workflows.sql`
2. `20261215103000_discussion_delivery.sql`
3. `20261215104000_task_accountability.sql`
4. `20261215105000_task_discussion_attachments.sql`
5. `20261215110000_task_discussion_read_state.sql`
6. `20261215121000_inbox_snooze.sql`
7. `20261215122000_workspace_meetings.sql`
8. `20261215123000_discussion_follows.sql`

**Worker.** Build frozen source `175c687afedced4b6e7c2705c4aa6e5776e1a999` using locked dependencies and `npm --prefix centurian-next run build:calm-lake`. The dry build succeeded locally. It writes deployable assets to `centurian/release/`, which is the path watched by the existing Worker. Keep the tracked publishable config, Worker name, database target and build settings. After explicit approval, use a dedicated asset-only release change against current `main`, with the existing Workers Builds Git integration. Verify the dashboard branch, build root, watched paths, deploy command, permitted operator and previous Worker version before opening the release gate. No dashboard setting or deployment was changed during assessment. Do not merge the draft engineering PR as a deployment shortcut.

The dry candidate hashes, excluding the unchanged config asset, are:

| Asset | SHA-256 |
| --- | --- |
| `index.html` | `9cfecab74b36ef90a9e45828bc22b5983f0a1226633e760c14b18791bbb045bd` |
| `assets/Staging-BwFuX476.js` | `14c201af3fe01f4eee482d7c62c4087830c81c0bfad5af7579e8411d70ceedb9` |
| `assets/index-4PX5dhb1.css` | `3eec1d2c92542bc24c98a903dfe872ab28d6c70b6d63f8e035800b834291c9d7` |
| `assets/index-CWS0crsj.js` | `4970de9ff1944a80486e755ed5836a3342ed68bc2efb54afe7965fade6021a61` |

## Compatibility and rollback gates

- **Rehearsal.** The prior ten connected passes and the isolated hosted migration receipts establish engineering evidence, not a Calm Lake acceptance result. Rehearse the eight-file sequence with populated synthetic fixtures representing the live ledger and legacy attachment paths, including programme-linked, archived and child tasks. Verify existing sign-in and activation, allocation, access revocation, completion, programme-controlled deadlines, project discussions, attachment access and cross-client behavior. Use supported Auth administration for synthetic accounts only in isolated staging if needed. The business owner does not create accounts.
- **Shared database.** The changes add tables, RPCs and triggers without rewriting existing task or Auth rows. The live `request_guard()` matches the candidate body except for the parent-change check transferred to the new hierarchy guard. The reply migration replaces the old workspace-only constraint. The file migration updates task-evidence policies and introduces a publication-checked nested path. All six current objects use legacy slash-delimited paths without the new marker. The Classic direct-file upload path remains represented, but Classic and the current Next frontend list task-root files and do not expose all new nested attachments and meeting data. Approve that limitation for any frontend rollback, and verify real Classic and programme/admin compatibility before release. Cross-project meeting notes are browser-local. Full Classic/NB-01 parity and shared cross-project notes remain outstanding.
- **Before an approved cutover.** Record the actual active Worker version ID, prepare its redeploy route and pin the matched `ae0177e` assets. Verify a recoverable no-cost database backup or authorised portable dump, separately preserve Storage object bytes, and capture the affected function, constraints, grants, policies, ledger and aggregate baselines. Rehearse restore on disposable data. If existing backup coverage is insufficient within the no-spend constraint, hold the cutover. Keep uploads and other writes paused during the migration and initial acceptance window to avoid conflicting changes. Apply and verify SQL first, then release the assets. Use existing authorised business participants for limited post-cutover validation of login, visibility, tasks, messages and Storage. Keep live synthetic-account creation outside the plan.
- **Rollback.** If a release check fails, stop further writes and restore the recorded pre-cutover Worker deployment, or redeploy the byte-matched `ae0177e` assets through the same authorised pipeline. Prefer frontend rollback while retaining schema and new records. Document the temporary UI visibility limits for new files and meeting data. Database restoration is separate and requires approval and reconciliation of post-cutover writes. Restoring the old reply constraint can fail after new task replies exist. Do not reverse schema or overwrite the live project to roll back UI assets. Classic commit `3c676a1` is a recorded historical fallback and needs its own acceptance decision. [Historical Classic build](https://dash.cloudflare.com/c0ef83f935a0de3356a294a3938e3c7c/workers/services/view/calm-lake-a985/production/builds/d50bbd2b-9a0f-4a32-b909-3e5532ae1b0c)

## Single approval request

Approve the eight-file live migration and the dedicated asset-only release to the existing Calm Lake Worker **after** the gates above, and identify the existing Supabase migration/backup operator and Cloudflare deployment/rollback operator. The current session has read-only evidence of the live catalogue and the Workers Builds integration, but no verified Cloudflare version-history or deploy authority. Use existing operator roles and protected deployment configuration; no new token or secret is required if those roles are already in place. For any unused staging secret, verify its name, scope and consumers with the owning operator and seek authority for supported removal. No secret was inspected or revoked.

No application source, live data, live settings, deployments or branches used for deployment were changed in this assessment. Draft PR #24 remains open. No additional expenditure or owner account creation is requested.
