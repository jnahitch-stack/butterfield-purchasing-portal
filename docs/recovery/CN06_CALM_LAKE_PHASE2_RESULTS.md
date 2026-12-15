# Calm Lake Phase 2 execution

**Deployed for authorised smoke testing. Keep the operational write pause pending existing-user smoke and PM acceptance.** [Calm Lake](https://calm-lake-a985.jnahitch.workers.dev/)

The owner confirmed the write pause and availability as existing-user tester. The recovery export and Git bundle passed checksum verification. The live ledger, task and message references, Storage metadata and baseline grants matched the captured preimage before migration. All eight approved SQL files matched the manifest and frozen source `175c687`. [Phase 1 recovery and rollback](CN06_CALM_LAKE_PHASE1.md)

| Hosted version | Migration |
| --- | --- |
| `20261215120244` | `notebook_workflows` |
| `20261215120249` | `discussion_delivery` |
| `20261215120253` | `task_accountability` |
| `20261215120259` | `task_discussion_attachments` |
| `20261215120304` | `task_discussion_read_state` |
| `20261215120308` | `inbox_snooze` |
| `20261215120319` | `workspace_meetings` |
| `20261215120322` | `discussion_follows` |

- All eight migrations succeeded on Calm Lake Supabase project `qojzhtkqigygwqzatkqc`. The live ledger verified each receipt. The checks immediately after migrations and again after deployment matched the preimage for the tracked task and message records, all six existing file metadata records and the aggregate totals of **5 Auth accounts, 4 members, 96 tasks, 21 workspaces and 8 messages**. Both file buckets remain private. File bytes were left in place under the approved limited recovery scope.
- RLS remains enabled on the checked existing tables. All nine new tables have RLS and no anonymous data grants. The nine intended RPCs allow authenticated execution and deny anonymous execution. A live REST request using only the existing publishable configuration received HTTP 401 for task access.
- Main fast-forwarded to asset-only release `e5412716ef121ce6cda6c7d7af04f3d3c9523af5`. Workers Builds succeeded, and the live HTML, three generated assets and runtime config matched the release bytes. The existing backend binding was verified and its Auth health endpoint returned HTTP 200. [Workers Build record](https://dash.cloudflare.com/c0ef83f935a0de3356a294a3938e3c7c/workers/services/view/calm-lake-a985/production/builds/0b76047a-655e-4b5e-9882-df62e51a6ddd)
- Chromium rendered the sign-in screen from the served assets and loaded the runtime configuration. Direct Chromium navigation encountered the runner's certificate-trust error; the render check used the system TLS-verifying HTTP client for asset requests. Existing-user sign-in, expected workspace/task visibility, and opening a private attachment were requested from the owner and are pending confirmation. The build record is used as deployment evidence alongside the live hashes and source commit; it is not labelled a Worker version ID.

Draft PR #24 stays open. No accounts were created, no credentials were reset, no Storage objects were removed, and no additional expenditure occurred. Prepared frontend rollback `5651433900f5c960e1a9d0ae534aedc3b5805de6` remains unused and is applicable if main remains at the release commit. There is no destructive schema rollback authorization.
