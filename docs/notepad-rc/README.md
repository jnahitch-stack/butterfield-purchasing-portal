# Notepad candidate for PM review

Based on 8685e49 and B01. Hold for explicit PM approval. Live preflight was read-only. No live changes, merge or deployment. Use the new archive only. The prior archive used a different body for the same unreleased migration and must not be applied first.

## What changed

Individual business pads are visible to the owner and the active reporting chain above them. Edges reference personnel UUIDs. Employment is explicit in the protected reporting_people table. Every node needs a reviewed, employed personnel record. An explicitly unlinked employee can carry the chain with a null login_id and cannot view anything through that record. Never clear a revoked login to represent an unlinked employee. Set employed=false on departure, which interrupts the chain. A missing or inconsistent pinned login, inactive membership, banned or deleted user, ambiguous email or revoked link also interrupts the path. Viewer access needs a unique active match to the pinned Auth ID and the current session. Changes take effect on the next authorized read. Administrative privileges and department access grant no reporting rights. Manager visibility alone cannot create or modify individual notebook tasks. Shared audience and project boundaries still apply. No legacy pad is automatically made a business pad.

Confidential pads require pad ownership. A task override requires its creator, and the entire ancestor chain must be visible. The migration stops before changing the schema if an existing private override has a different assignee. Resolve any such exceptions privately with the owner before proceeding. Never clear an allocation or reopen a grant to pass the check.

The agreed admin role applies to type conversion. The two-step request for a non-admin owner and its 24-hour validity were engineering choices in ef79a1d. The owner authorizes a target audience and an admin applies that exact request. Expiry leaves the pad and its audience unchanged. Resubmit through settings if still needed. An admin owner can convert directly with confirmation. No extra approval for ordinary capture, creation or same-type audience edits. PM should confirm the expiry as a product choice.

## Evidence and limits

The targeted log is reporting-release.txt. Both static clients are unchanged from 8685e49. The personnel-only path, invalid identities, revocation, cycle prevention and privacy checks were exercised on disposable data. The test used the shipped production-mode and recovery bundles in Chromium with intercepted HTTP, synthetic Auth and a REST adapter reading real PostgreSQL row policies via PGlite. It exercised the B01-compatible register, a refused upgrade, successful upgrade, filtered workload totals, an asset-only switch after writes and return to the full client. The test compares canonical data across these steps. It does not verify hosted Auth, live data, password delivery or a platform backup.

The other test logs and overview screenshot are inherited evidence from ef79a1d. The prior 14 connected and 17 desk checks were not rerun. No exact-commit Actions result is claimed.

## Private preparation

Keep all identities, the private cutover script, relationship inputs, individual results and fingerprints off GitHub and the static host. Use the private release operation prepared for this candidate. Discard prior email-based drafts. No credentials are included.

For future reviewed mapping batches, the offline compiler accepts a JSON object with people and edges arrays. Each people entry contains the personnel UUID and pinned Auth UUID or explicit null. Each edge contains the employee personnel UUID followed by the manager personnel UUID. Include only confirmed, currently employed people. Use an empty restricted directory outside the checkout.

    node docs/notepad-rc/prepare.mjs /private/destination < /private/approved.json

The preview is read-only. The generic apply script requires already valid endpoints and handles graph additions only. It rejects drift, conflicts and cycles transactionally. It cannot reactivate employees, reassign an existing relationship, change a login or repair a membership. Do not substitute the generic script for the private initial cutover. Never bridge an unidentified intermediary.

## Cutover and recovery on existing hosting

1. After explicit approval, in a restricted session repeat the private preview and run reconcile.sql before writes. Keep the baseline private. Verify the current inventory, private exceptions and endpoint eligibility, then compare the actual B01 schema and constraints with the migration assumptions. Hosted migration timestamps may differ. Do not bulk-sync migration history. Stop on unexplained drift or private exceptions.
2. After explicit release authorization, verify SHA256SUMS and unpack candidate.zip outside the hosted directory. Stage both static asset sets with the unchanged environment beta-config.json. Never serve the archive, SQL, mapping files or parent directory. Preserve B01 and cached asset versions. The existing worker serves centurian/release. Each asset switch means copying only the chosen index.html and assets into the existing static release, retaining older hashed assets and configuration. Publish through the existing approved asset process only.
3. Pause edits and close open sessions. Serve register-recovery first, reload and check sign-in, authorized workload and negative access on B01. This is a read-only task UI. It does not revoke sessions or freeze other API clients. Verify the pause and take fresh reconciliation measurements before SQL. If aborted now, restore B01 assets.
4. Apply only the enclosed pad access migration once on B01. It uses a transaction. On failure roll back the transaction, verify original inventory and schema and keep the recovery register until checked. After commit, leave the new schema and restrictions in place. Verify the same inventory, configuration and private denials. Run the separately approved private cutover.sql once. Check its postconditions and repeat the private preview. Reconcile the before and after inventories against the exact authorized delta in the private notes. If any check fails, keep the recovery client in place and stop. Do not rerun the migration or overwrite a conflict.
5. Serve calm-lake, reload, check authorized direct and indirect views, one count per task, owner privacy and negative access with existing users. Confirm the inventory still reconciles before resuming writes.
6. For a client failure at any time after commit, switch only the static assets back to register-recovery and require a reload of open clients. The fallback uses common B01 task columns, omits new notebook APIs, allows search and refresh and has no task editing or sharing controls. All writes already committed, configuration and privacy policies stay in place. Check post-write records and denials before reopening read-only access. To roll forward, publish the reviewed full client again without rerunning SQL.
7. Never restore the old sharing RPC or downgrade the schema. This route covers a frontend regression. If database authorization or integrity fails, stop access, keep writes paused and escalate for a separately reviewed forward repair. The register cannot correct an unsafe server policy. No destructive restore, paid backup or prior waiver is assumed.

## Focused reproduction

Use the locked dependencies in the repository and centurian-next, Node 24 and Chromium. From the repository root run the following in a clean build directory.

    cd centurian-next
    node_modules/.bin/tsc --noEmit
    node_modules/.bin/vite build --mode calm-lake --base=./ --outDir ../build/calm-lake
    node_modules/.bin/vite build --mode register-recovery --base=./ --outDir ../build/register-recovery
    cd ..
    node tests/reporting-release.mjs build
