# Centurian Next · Calm Lake rollout

The production build is generated with `npm --prefix centurian-next run build:calm-lake`. It packages the authenticated Next desk and existing public Supabase connection configuration into `centurian/release/`, the asset directory for the existing Calm Lake Worker. Its root always opens the connected desk, including when a preview query parameter is supplied. The build reuses the existing database and does not apply migrations. Use the previous Cloudflare deployment to roll back the application. Programme management, formal approval screens and access to archived tasks remain outside this release.

## Historical staging checkpoint

The original staging adapter added an authenticated, **read-only staging** adapter to the CN-02 app. It does not replace Classic or change the build currently connected to Calm Lake. The worker config still publishes the Classic `centurian/` asset directory. This section records the behaviour of the original staging build.

## What the staging adapter reads

- The existing password sign-in, user verification and `company_user` entitlement check are used with an isolated Supabase project. Sessions remain in memory. No service-role key, credentials or synthetic tasks are stored by the staging view.
- PostgREST reads existing rows from `tasks`, `beta_projects` and `task_personnel` using the authenticated account and existing RLS. Task IDs and permitted parent links are displayed directly. Private and archived tasks remain in the classic workflows. A child can display without its parent if the current account cannot read the parent. Workspace names and references are hydrated only through the rows the account can read.
- The staging view keeps raw task status, owner/personnel distinctions, due dates and programme linkage. All pages are loaded by stable ID, and a failed page fails the load. It offers personal and team scopes, search, and person/project/status filters. The authenticated view does not invoke the synthetic task store or its local writes.

## Run against isolated staging

Use an isolated Supabase project with the existing application schema, task policies, personnel, spaces and programme fixtures. Create synthetic member accounts covering owner, department editor, administrator, nonparticipant and inactive access.

Provide a **staging-only** `staging-config.json` alongside the built HTML, then open `/?mode=staging` (including the deployed base path if applicable). The file contains only the isolated project's origin and publishable key:

```json
{
  "url": "https://abcdefghijklmnopqrst.supabase.co",
  "publishableKey": "sb_publishable_REPLACE_WITH_STAGING_KEY"
}
```

Local Supabase is also accepted with a publishable key. The current Calm Lake Supabase origin is explicitly refused. Arbitrary hosted domains, credentials embedded in URLs, secret keys and HTTP redirects are rejected. Leave the configuration out of Git. Keep the synthetic preview in its normal mode without this flag.

`npm test` checks the frontend in Chromium with a mocked staging HTTP service, including authenticated pagination, hierarchy, an inactive-user rejection, no database writes and a blocked production URL. These checks do not certify a hosted project's permissions or sign-in configuration. The existing database regression suite from the Classic checkout covers its SQL policies with local fixtures.

## Remaining release checkpoints

1. Rehearse hosted sign-in and role-based reads against an isolated app instance. Compare task, parent, workspace, owner, status and programme IDs against Classic using the same test accounts. Check that network errors never present a partial register as complete.
2. Connect writes using existing permission-checked operations: capture through `capture_task` with the client submission UUID, version-checked task updates, atomic workspace association, and the existing programme deadline authority. Build authenticated, owner-scoped notepad persistence around approved data contracts. A desk position or reference must never duplicate task data or expand access.
3. Restore and test the existing chat, files, notifications, formal requests and approval paths. Include direct API checks, retries, signed-in mobile and concurrent edits. Never send actual notifications from a synthetic test.
4. Publish the verified build at a separate path on the existing Worker with Classic still available, and enable a named pilot. Before switching the default, agree recovery and rollback, verify database and Storage restore coverage, and reconcile task IDs, parent links, ownership, statuses, programme links and workspace permissions. Rollback of the app route or pilot flag retains task data. No record import, database replacement or production change is needed for this read-only adapter.

## Root cutover decision and connected desk checkpoint

The intended end state is Centurian Next at the Calm Lake root, with no Classic view in the released UI. Keep the previous Worker deployment as recovery history. The /next/ synthetic route is a previously published preview and does not satisfy that cutover.

Use `/?mode=desk-staging` with the same isolated config to exercise the Next desk against the canonical staging register. A task keeps its database ID and may appear in several local notepads. The desk can capture standalone actions and subtasks using the existing idempotent RPC, and amend description, allocation, priority, completion and independent deadline through the existing versioned task row. Linking an unassociated parent or standalone task uses the existing atomic linking RPC. Notebook layout is stored separately by staging origin and account. Task data is loaded from the authenticated service rather than persisted in the browser. Application-level writes in this mode remain limited to an isolated project.

The current database rejects changing the parent of an existing task. This mode reports that restriction instead of presenting a local-only hierarchy edit as saved. Authenticated discussion, workspace chat, history, files, Inbox, and formal follow-up and approval are not wired into the Next desk yet. Account permissions and concurrency must be verified with a real signed-in staging project. The hosted staging database connection has timed out. Replacing the root with the current bundle would expose sample data or remove access to daily workflows, so no root release is in this checkpoint.
