# Notepad candidate for PM review

Based on ef79a1d and B01. Hold for explicit approval. No live SQL, merge, mapping insert, publication or deployment has taken place. Use the new archive only. The prior archive used a different body for the same unreleased migration and must not be applied first.

## What changed

Individual business pads are visible to the owner and the active reporting chain above them. Each hop needs a stored relationship and active membership. An inactive intermediary breaks the path. Administrative privileges and department access grant no reporting rights. Manager visibility alone cannot create or modify individual notebook tasks. Shared audience and project boundaries still apply. No legacy pad is automatically made a business pad.

Confidential pads require pad ownership. A task override requires its creator, and the entire ancestor chain must be visible. The migration stops before changing the schema if an existing private override has a different assignee. Resolve any such exceptions privately with the owner before proceeding. Never clear an allocation or reopen a grant to pass the check.

The agreed admin role applies to type conversion. The two-step request for a non-admin owner and its 24-hour validity were engineering choices in ef79a1d. The owner authorizes a target audience and an admin applies that exact request. Expiry leaves the pad and its audience unchanged. Resubmit through settings if still needed. An admin owner can convert directly with confirmation. No extra approval for ordinary capture, creation or same-type audience edits. PM should confirm the expiry as a product choice.

## Evidence and limits

The targeted log is reporting-release.txt. The test used the shipped production-mode and recovery bundles in Chromium with intercepted HTTP, synthetic Auth and a REST adapter reading real PostgreSQL row policies via PGlite. It exercised the B01-compatible register, a refused upgrade, successful upgrade, filtered workload totals, an asset-only switch after writes and return to the full client. The test compares canonical data across these steps. It does not verify hosted Auth, live data, password delivery or a platform backup.

The other test logs and overview screenshot are inherited evidence from ef79a1d. The prior 14 connected and 17 desk checks were not rerun. No exact-commit Actions result is claimed.

## Private preparation

Use only the private owner-approved input. Keep the JSON, generated statements, individual outcomes and fingerprints off GitHub. The offline compiler accepts a JSON array of two-string arrays in employee then manager order. Pass an existing restricted directory outside the checkout. Use a fresh directory and a private terminal.

    node docs/notepad-rc/prepare.mjs /private/destination < /private/approved.json

The resulting SQL contains reversible private input. Preview runs read-only on B01. Apply is a separate transaction after upgrade. It locks the graph, resolves names by exact case-insensitive trimmed match, requires unique personnel and email matches, an active member key and a unique non-deleted, non-banned Auth ID. It skips missing, ambiguous, duplicate, self or conflicting entries. It creates no accounts, never overwrites existing links and rejects cycles atomically. No bypass for admin-only accounts. Do not bridge a missing intermediary. Compare indexed outcomes privately against the confirmed input and hold any unresolved business coverage for PM review.

## Cutover and recovery on existing hosting

1. Obtain separate authorization for read-only verification. In a restricted session run reconcile.sql and the private preview. Verify the current inventory, private exceptions and endpoint eligibility, then compare the actual B01 schema and constraints with the migration assumptions. Hosted migration timestamps may differ. Do not bulk-sync migration history. Stop on unexplained drift or private exceptions.
2. After explicit release authorization, verify SHA256SUMS and unpack candidate.zip outside the hosted directory. Stage both static asset sets with the unchanged environment beta-config.json. Never serve the archive, SQL, mapping files or parent directory. Preserve B01 and cached asset versions. The existing worker serves centurian/release. Each asset switch means copying only the chosen index.html and assets into the existing static release, retaining older hashed assets and configuration. Publish through the existing approved asset process only.
3. Pause edits and close open sessions. Serve register-recovery first, reload and check sign-in, authorized workload and negative access on B01. This is a read-only task UI. It does not revoke sessions or freeze other API clients. Verify the pause and take fresh reconciliation measurements before SQL. If aborted now, restore B01 assets.
4. Apply only the enclosed pad access migration once on B01. It uses a transaction. On failure roll back the transaction, verify original inventory and schema and keep the recovery register until checked. After commit, leave the new schema and restrictions in place. Verify the same inventory, configuration and private denials. Apply only the privately verified mapping transaction under its own authorization. Review its indexed results before enabling the full UI.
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
