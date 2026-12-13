# Centurian architecture

Baseline reviewed 7 December 2026 at `eb87c6952e23beafa1d7d1662bc99d1b28b81eed` on `main`.

## Application and deployment

- [centurian/index.html](../centurian/index.html) contains the UI, CSS, DOM rendering and a browser ES module. It imports Supabase JS v2 from jsDelivr. It includes Work Management, task calendar and registers, review and archive flows, personnel and permissions, and Project Spaces.
- [wrangler.jsonc](../wrangler.jsonc) configures Cloudflare Workers static assets from `./centurian` and enables the workers.dev route. The [public application](https://calm-lake-a985.jnahitch.workers.dev/) served the exact reviewed HTML at its root. The brief describes GitHub deployment from `main`. Cloudflare account settings and deployment triggers were outside the repository review.
- The earlier purchasing prototype lives in Git history. `origin/centurian-rev3` contains a preview HTML asset. `origin/dev/rev-3.9.8` contains a pending spaces SQL script. Treat that script as historical proposal evidence. Its application status and correspondence to the current schema are unverified.

## Supabase integration

| Concern | Tracked implementation |
| --- | --- |
| Identity and provisioning | The browser uses Supabase Auth and a publishable key. `task_members` stores member access data. `task_personnel` represents assignable personnel separately. [centurian-invite](../supabase/functions/centurian-invite/index.ts) validates the bearer token, checks `task_admin` and active employee membership, and uses the Edge Function service role to generate an invitation. Function settings and live routing require separate verification. |
| Work Management | `tasks` stores actions including parent links. Related reads include `task_history`, `task_notifications`, `task_departments`, `task_types` and `task_routing`. UI derives master task status from eligible visible children. |
| Project Spaces | `centurian_spaces`, `centurian_space_members` and `centurian_space_tasks` represent spaces, memberships and links to existing tasks. The client filters linked tasks using the visible task set and excludes private and archived items. |
| Messages | `centurian_messages` serves both space chat and task discussion via context-specific filters. The browser subscribes to message inserts and reloads the conversation. |
| Files | Task evidence uses `task-evidence`. Project uploads use `centurian-project-files`, keyed by space and user, followed by the `centurian_publish_files` RPC. The client reads `centurian_project_files` for file metadata and attempts object cleanup on failure. The brief identifies both buckets as private. Verify the deployed policies before relying on access boundaries. |
| Realtime and concurrency | The browser subscribes to task and workspace table changes, defers refresh while editing and falls back to refresh during visible reconnecting sessions. Some task updates filter on `updated_at`. See [known issues](KNOWN_ISSUES.md) for an exception. |

Browser UI checks supplement database controls. Live schema, function definitions, grants, RLS, Storage policies and Realtime publications were outside this documentation review. `main` contains the invitation function source and has no versioned schema migration directory. Before implementation, verify those backend contracts in an authorised environment and record versioned changes and rollout order.

The Programme tab currently shows a placeholder. No programme prototype was identified in the tracked application trees reviewed. The brief describes an existing prototype with its location and database still to be established. Finance and other future integrations are requirements in the [master brief](PROJECT_BRIDGE_MASTER_BRIEF.md).
