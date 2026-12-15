# Calm Lake Phase 1 · conditional readiness

**Preparation complete. Phase 2 remains held for the next explicit instruction, an actual operational write pause and an authorised existing-user smoke tester.** Target is Calm Lake Worker `calm-lake-a985` and database `qojzhtkqigygwqzatkqc`. Application source remains frozen at `175c687afedced4b6e7c2705c4aa6e5776e1a999`.

## Recovery and release evidence

- **Recovery export.** A single repeatable-read, read-only transaction on 15 December 2026 captured the ledger, affected function definitions and grants, triggers, constraints, policies, table and column ACLs and RLS flags. It captured task hierarchy/programme/version references, message links, bucket settings and the six legacy file metadata records. The baseline remains 96 tasks, 21 spaces, 8 messages, 4 members and 5 Auth users. No account credentials, message bodies, document bytes or task descriptions were exported. The approved recovery scope is selective, and the six private objects remain in place.
- **Verification and custody.** A disposable catalogue replay successfully restored the captured request guard, prior reply constraint and two task-evidence policies after applying their replacements. Export structure and all six private file metadata records were checked. The targeted export and reusable Git bundle are retained outside the public repo on the same persistent execution workspace in `/workspace/.calm-recovery` (directory 0700, files 0600). Before cutover, confirm next-turn execution in this workspace can still read both files and verify `SHA256SUMS`. The export hash is `e020a0c7a539da13c73c3f1633bea1feeaf8995e3112dd8b3f0363cbdf4b95b5`; the Git bundle hash is `89eaee300f3ec36700ecd495f8817acbccf4e46932bf1386f19c9c655d32bad0`. Keep the recovery files out of GitHub, workflow artifacts and logs.
- **Release commit.** `e5412716ef121ce6cda6c7d7af04f3d3c9523af5` is a direct child of current `main`, `ae0177ed26ecac4805248e552338236fabcfeb81`. It changes only the built assets under `centurian/release/` and retains the current publishable configuration and Wrangler target byte for byte. A dry-run push to main succeeded. Both commits are pinned as local refs and archived in the verified bundle.
- **Rollback commit.** `5651433900f5c960e1a9d0ae534aedc3b5805de6` is a direct child of the release and has the exact same tree as pre-cutover main. The currently served HTML and all three assets matched that pre-cutover tree byte for byte. The existing successful Workers Builds check on that exact main commit and the available GitHub push access substantiate a Git-based rollback. The dashboard deployment-version ID was unavailable and is unnecessary for this specifically approved Git-based procedure. [Existing Workers Build](https://dash.cloudflare.com/c0ef83f935a0de3356a294a3938e3c7c/workers/services/view/calm-lake-a985/production/builds/bbeec041-46a4-47a7-a221-dcd22538f8f4)

## Executable Phase 2 instruction

After explicit Phase 2 authorization, confirm the write pause is active and an existing authorised user is available for smoke testing. Recheck the exact live target, main SHA, hosted ledger, baseline and recovery checksums. If any baseline changes, stop and reconcile the delta before writing. Apply only the eight checksummed migrations, in order, using the existing authorised SQL integration. Verify ledger receipts, RLS, grants, preserved counts and all six legacy file metadata records. Then fast-forward main with the dedicated release commit through the existing Workers Builds integration. Do not merge draft PR #24. Verify the Workers Build result, served hashes, unchanged backend and existing-user sign-in, role visibility, task and attachment access. Release the write pause only in accordance with the PM's cutover instruction.

```bash
# Phase 2 only, after database and operational gates above.
git push origin e5412716ef121ce6cda6c7d7af04f3d3c9523af5:refs/heads/main

# If the release fails validation and main still points at the release commit.
git push origin 5651433900f5c960e1a9d0ae534aedc3b5805de6:refs/heads/main
```

If rollback is necessary, maintain the write pause and verify the prior assets are served again. Retain the database changes and file records. The prior frontend may temporarily omit new-format attachments. No destructive schema rollback is authorised. [Eight-file manifest](CN06_HOSTED_BETA_AUTHORIZATION.md#exact-staging-migration-set) · [Populated rehearsal](CN06_CALM_LAKE_CUTOVER_GATE_RESULTS.md)

No live SQL, deployment, credential changes or additional spend occurred. Cross-project notes remain browser-local.
