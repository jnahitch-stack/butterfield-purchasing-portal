# Centurian Rev 3.9.13 review

My Work is the default landing page. Enter one task or paste a list of tasks, then press Enter. Expand a task for subtasks, assignment, dates and workspace association. Team provides delegation, unallocated work and outgoing requests, with the calendar and grouped table as alternate views. Use Workspaces for project tasks, Chat, Files, Programme and Details. Inbox brings existing allocations and chat alerts together with requests.

## Review locally

Run `npm ci` and `npm test`. The database suite applies the full migration chain to an in-memory PostgreSQL fixture. The Chromium suite uses synthetic data and a mocked Supabase client. To regenerate screenshots, run `CENTURIAN_SCREENSHOTS=docs/issue-7 npm run test:browser`. The screenshots show [My Work](my-work.png), [mobile capture](mobile.png) and [workspace tasks](workspace.png).

For a signed-in preview, use an isolated Supabase project with the app's existing Auth, Realtime and private Storage configuration. Load the schema and synthetic accounts for the roles below, apply the pending migration, and serve the branch's `centurian/` directory with a preview-only `beta-config.json`. Keep any project-specific configuration outside Git. Use a staging copy of the existing Worker configuration if hosting that preview. Its checked-in Worker name points at Calm Lake.

| Check on staging | What to verify |
| --- | --- |
| Personal capture | An ordinary employee can enter an undated task, paste multiple lines, recover a failed line, add a subtask, complete and reopen, and set or clear a standalone date. Reload and verify the saved tasks. |
| Delegation | The authorised sender can choose a colleague and see the task under outgoing requests when permitted. The recipient sees the same ID in My Work. Compare the task ID in Team, the workspace and the calendar. |
| Workspace permissions | Create a name-only workspace. Add a participant through Members as an administrator. Check that a participant, a nonparticipant and a deactivated user get the expected access through both the UI and API. Optional job details update the existing workspace identity. |
| Existing data and collaboration | Check a formal project, RFQ/RFP, review, archive, private task, message conversion, file upload, download and attachment retry. Use two sessions to test Realtime and unsaved drafts. |
| Programme | Link a task to a dated activity and reschedule the activity. Confirm that all views show the resulting deadline. Check the existing authorised deadline-mode workflow. |
| Timing and accessibility | Measure the issue's capture, delegation, subtask and workspace search targets with employees. Check keyboard and screen-reader navigation, mobile sizing and touch targets. |

Draft task text lives in memory for the current page session, including through Realtime and workspace creation. Workspace favourites are saved per account in the current browser. Participant administration and visibility of outgoing requests follow the existing permissions.

## Migration and recovery

The pending migration is `20261214150000_quick_work.sql`. It adds three narrowly scoped RPCs and keeps ordinary work in `tasks`. It makes client and site optional on lightweight workspaces while retaining formal-project validation. It uses the existing project ID, task association and membership policies. The migration does not seed, copy, rename or delete business records.

After release approval, verify database and object-storage recovery and record the current Worker deployment and migration history. Rehearse the migration and acceptance checks in staging. Apply the migration before publishing the reviewed assets to the existing Worker. To recover from a frontend regression, restore the previous Worker deployment and retain the database migration and records. A database rollback requires a reviewed forward migration that accounts for any new name-only workspaces and task associations.
