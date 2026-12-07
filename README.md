# Centurian commercial workspace

Centurian is an internal workspace for Butterfield Signs. Cloudflare serves the assets in `centurian/` and Supabase provides authentication, task and messaging data, file storage and realtime updates. The original purchasing prototype remains in Git history.

## Local regression checks

From a development checkout, run `npm ci` and `npm test`. The browser suite uses Chromium at `/usr/bin/chromium` by default. Set `CHROMIUM_PATH` if the executable is elsewhere.

- `npm run test:database` applies the Rev 3.9.11 migration to an in-memory PostgreSQL instance with the Rev 3.9.10 application schema and synthetic accounts. Its test doubles for Supabase Auth and Storage exercise RLS and database behavior without reaching a hosted service.
- `npm run test:browser` serves the real HTML locally and substitutes a Supabase client that never calls a hosted project. It exercises draft survival, attachment retry, replies, project tasks and their visibility in Work Management and the calendar.

`tests/fixtures/rev-3.9.10.sql` is a schema-only regression fixture for those tests. It includes the application's tables, constraints, policies and triggers from the reviewed baseline. Its simplified Auth and Storage definitions are for local regression tests.

## Staging and release

1. Use an isolated Supabase project and Cloudflare preview. Start with the Rev 3.9.10 schema, Auth configuration, Edge Function, private buckets and realtime publication. Seed synthetic tasks, project spaces and user roles. Point the preview copy of the HTML at the staging project URL and publishable key, and the preview invitation function at the preview origin. Verify both targets before signing in or applying the migration.
2. Apply the migration in `supabase/migrations/` to staging first, then publish the preview assets and invitation function. The migration preserves the original upload RPC for Rev 3.9.10 clients. Keep staging credentials and preview-specific configuration outside commits.
3. Run the automated checks and the staging acceptance checks below. Record the frontend commit, migration version, test accounts by role and observed behavior.
4. After production approval, verify database and Storage recovery coverage and capture the deployed frontend revision. Apply the reviewed migration before publishing Rev 3.9.11 assets. If a frontend rollback is needed, restore the previous assets. Keep the additive schema and new records during that rollback. Investigate policy or data changes separately before using database recovery.

### Staging acceptance checks

| Workflow | Verify |
| --- | --- |
| Membership and task permissions | Exercise administrator, member, non-member, suspended user, task owner and department editor. Confirm membership removal revokes chat and file access and existing task visibility rules still apply. Test private, archived and legacy records. |
| Files and chat | Use the picker and drag and drop for direct uploads and chat. Send text-only, file-only and mixed messages, including replies. Check multiple files, the 20 MB boundary, preview, download, history and cleanup after an interrupted upload. Confirm retries publish only once. |
| Tasks and deadlines | Create a project task, a linked subtask and a task from a chat message. Follow its source link. Allocate, complete and change the deadline in the space. Verify the same task ID and values in Work Management and its calendar. |
| Realtime and unread | Use two sessions and two users. Exercise connection loss and reconnect, reading older messages, unread indicators, selected files and unsent text during refresh, and concurrent task edits. |
| Existing operations | Verify invitation activation from the preview root, department routing, RFQ/RFP, review and escalation, archive and restore, and task evidence. |
