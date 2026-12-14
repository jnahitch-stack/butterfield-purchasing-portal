# CN-05 local authenticated regression attempt

**Result — BLOCKED before database initialization.** Return this report for independent review. PR #24 remains a draft and release approval is unchanged.

## Verified execution

- Source under review was `bd40d1935f3dfec59cdb41575a4b6487d21c39c4`. No application, schema, production files or deployed assets changed.
- The runner had Docker Engine 29.9.2, the `vfs` storage driver and approximately 3.5 GiB free on its 7.9 GiB writable filesystem before setup. Docker initially reported zero images, containers and volumes.
- The current [Supabase local-development documentation](https://supabase.com/docs/guides/local-development/cli/getting-started) specifies CLI and Docker startup. The current CLI package, 3.6.0, failed to initialize because it attempted to create `/home/agent/.supabase` on a read-only filesystem. I used the official Linux AMD64 release of [Supabase CLI 2.90.0](https://github.com/supabase/cli/releases/tag/v2.90.0) as the pinned fallback. Its archive SHA-256 was `34e264108d0502f922f2a11c4481d512335e8a6b621c8d8c25524eb9f25e9576`. `supabase init` then passed in a disposable workspace.
- The reduced startup retained Postgres, Auth, PostgREST, Storage, Kong and Mailpit. It pulled Auth `v2.188.1`, PostgREST `v14.8`, Mailpit `v1.22.3` and Kong `2.8.1`. The required Postgres image `public.ecr.aws/supabase/postgres:17.6.1.106` failed during Docker layer registration with `no space left on device` under `nix/store`. It never produced a database container. I stopped the automatic retry and removed only the successful image pulls from this attempt. Docker returned to zero images, containers and volumes.
- No hosted project was linked or contacted. No privileged local endpoint was reached, migration applied, account created or email sent. I did not rerun mocked fixture tests as a substitute for authenticated evidence.

## Reproduce the startup and teardown

Use the pinned CLI on an existing Docker-capable development host or runner whose **Docker data directory** has room to unpack the layered Postgres image and create container and database data. The exact minimum was not measured. This runner's approximately 3.5 GiB of initial headroom was insufficient. An existing machine with adequate Docker storage is the minimum alternative. No new hosted infrastructure is needed.

1. Create a disposable directory outside the repository. Place the pinned binary outside that directory, then run `supabase init` from inside it. Do not link any hosted project. Use an unused local API port such as 56321, DB port 56322, shadow port 56320 and Mailpit port 56324 in the generated config. Keep access to the stack local.
2. Run the same bounded startup command from the disposable directory. Capture output privately because a successful start can print local keys. Never commit that output.

   ```sh
   SUPABASE_TELEMETRY_DISABLED=1 timeout 240 supabase start \
     -x realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
   ```

3. Once healthy, verify the local Docker project and loopback API and Postgres endpoints before any privileged operation. Load the repository's application schema and migrations while retaining the real stack's Auth and Storage schemas. The PGlite fixture's substitute Auth functions and Storage table must not replace the real services. Before seeding data, verify the grants and RLS used by the application against the local catalogue.
4. Provision the five synthetic roles through the local Auth Admin API with generated ephemeral credentials and Mailpit isolated from external recipients. Use fictitious addresses that satisfy the application domain check, or isolate a test-only configurable domain. Then run the real two-context browser checks. Do not mock the backend requests. The prior [staging plan](CN05_SECOND_REVIEW_STAGING.md#first-connected-tests-after-readiness) sets the review order.
5. Stop the disposable project's services with `supabase stop --no-backup` from that same directory and remove its test-only configuration and credentials. Do not stop or prune unrelated projects.

## Test disposition

| Check | Result |
| --- | --- |
| Docker availability and pinned CLI initialization | **PASS** |
| Required Supabase Postgres container and real local application backend | **BLOCKED** by Docker layer storage exhaustion |
| Repository migrations, local synthetic accounts and Auth sign-in | **NOT RUN** |
| Two-session canonical register refresh, access revocation, draft and preview cleanup, direct REST/Storage denial and notification pagination | **NOT RUN** |
| R01–R12 on real local services | **NOT RUN** |
| Hosted staging release verification | **Separate gate**, unchanged |

No production or staging mutation, deployment, merge, rollback or infrastructure purchase was made.
