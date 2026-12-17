# Restricted hosted beta execution · 15 December 2026

**Eight hosted staging migrations applied and verified. Beta activation remains blocked.** The owner authorized the checksummed staging-only sequence and synthetic Auth provisioning. The corrective source remains frozen at `175c687afedced4b6e7c2705c4aa6e5776e1a999`. [Authorization and checksums](CN06_HOSTED_BETA_AUTHORIZATION.md)

## Database execution

- Target was the existing isolated Centurian Pre-construction Beta project `neuocawfsaeplnlhhuyf`. Before SQL, the hosted ledger still ended at `20261214181049 quick_work`. Auth users, application members, administrators, tasks, spaces, messages and both buckets’ object counts were zero.
- The scoped portable rollback export captured the hosted pre-change task request guard with ACL and owner, message constraints, Storage policies, affected ACLs and RLS settings, six ledger entries, bucket visibility and zero-count inventory. Restore reference is `staging-before.json` in the restricted executor directory `/tmp/centurian-hosted-preimage.BBLGWH`, SHA-256 `1a035eef48ae3015fb34269789af7f16dbf8a72609b295c1002c22be78435ccd`. The earlier disposable restore rehearsal remains the recovery evidence. This was an export of the affected hosted catalogue, not a platform snapshot or hosted rollback rehearsal.
- All files matched the owner-approved manifest and the frozen source byte for byte. The Supabase migration API reported success for all eight. The ledger independently confirms each result below. Hosted versions are the actual timestamps assigned by the service.

| Approved repository migration | Hosted version | Hosted ledger name |
| --- | --- | --- |
| `20261215101500_notebook_workflows.sql` | `20261215111231` | `notebook_workflows` |
| `20261215103000_discussion_delivery.sql` | `20261215111235` | `discussion_delivery` |
| `20261215104000_task_accountability.sql` | `20261215111239` | `task_accountability` |
| `20261215105000_task_discussion_attachments.sql` | `20261215111244` | `task_discussion_attachments` |
| `20261215110000_task_discussion_read_state.sql` | `20261215111247` | `task_discussion_read_state` |
| `20261215121000_inbox_snooze.sql` | `20261215111252` | `inbox_snooze` |
| `20261215122000_workspace_meetings.sql` | `20261215111436` | `workspace_meetings` |
| `20261215123000_discussion_follows.sql` | `20261215111440` | `discussion_follows` |

- Post-change catalogue verified RLS enabled on all **nine** added tables, no anonymous table or column data grants on those tables, and all **nine** intended public RPCs callable by authenticated users and denied to anonymous users. Recipient/accountability, meeting membership, personal follow/read/snooze and task-file policies are present. Both expected buckets remain private. This is catalogue verification; hosted two-session behavior awaits test accounts.

## Remaining operator actions

- **Supabase Auth operator.** Provision five synthetic accounts on this project through Supabase Dashboard **Authentication → Users** or its server-side Auth Admin API. Assign two active workspace members, one active nonmember, one inactive application member, and one staging administrator. The current session exposes database migration and SQL operations but no supported Auth Admin operation or staging-only Auth admin credential. The only configured repository workflow is disposable regression; GitHub denied access to repository secret metadata. No accounts or application roles were created. Postflight counts remain zero. The technical PM should assign a non-owner operator who already has staging Auth access, or arrange a scoped credential through the approved secret mechanism. Do not route credentials through chat or the PR. [Supported Auth Admin method](https://supabase.com/docs/reference/javascript/auth-admin-createuser)
- **Cloudflare operator.** Identify the existing non-production route and an operator authorized to verify its Access policy, alternate URL denial, asset version and rollback point. Deployment authority remains outstanding; the previously probed candidate returned HTTP 404. Once the synthetic roles and route are in place, run the authorized hosted two-session, file-access and revocation checks before a PM go decision.

Cross-project meeting notes remain browser-local and Classic/NB-01 parity remains outstanding. No hosted deployment, production access, merge, new resource, or additional expenditure occurred.
