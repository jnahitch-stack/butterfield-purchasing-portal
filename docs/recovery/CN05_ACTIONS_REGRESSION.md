# CN-05 GitHub Actions connected regression

**Independent review only.** The workflow is testing-only. PR #24 remains a draft and hosted authenticated staging remains a separate release gate.

## Passing run

[GitHub Actions run 49393519092](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49393519092) passed on tested commit `a871199dbb06ba5a5a19aaaa2cd399d2dea1ce16`. The job used the standard Ubuntu runner with 91,749,292 KiB free on the Docker filesystem. It built the application, started an official Supabase stack, applied the repository application schema and migrations, created and signed in five ephemeral Auth users and exercised two independent Chromium sessions. [Sanitized test artifact](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49393519092/artifacts/16809609348)

| Real local services scenario | Result |
| --- | --- |
| Anonymous task read denial, authenticated canonical task capture, private attachment upload and authorized download, nonmember Storage denial | **PASS** |
| Second authenticated browser discovers the canonical task without a manual refresh | **PASS** in about 30 seconds |
| Administrator revokes task and workspace access, direct REST and Storage deny access, old preview and task disappear, then the composer is empty when access is restored | **PASS** |
| Inbox reads at least 105 notifications beyond the first REST page | **PASS** |

**Total — 4 passed, 0 failed.** The separate Next browser fixture suite passed 13 of 13. Reproduce the connected run on a Docker-capable host with the workflow's locked dependencies and Chromium, then run `npm --prefix centurian-next run build` followed by `bash tests/connected/run.sh`. Do not run it with an existing Supabase stack on the default local ports. The final report commit changes documentation only and does not trigger the testing workflow.

## Runner and controls

The repository is public. The workflow uses the standard `ubuntu-24.04` runner, which [GitHub lists as free for public repositories](https://docs.github.com/en/billing/concepts/product-billing/github-actions). The organization-level Actions configuration API returned 403 for the connector. Actual acceptance of the PR workflow and the runner's successful Docker preflight establish availability for this run. The runner checks the Docker filesystem for at least 8 GiB free before pulling services.

The workflow is scoped to relevant PR changes and manual testing. The connected job rejects fork PRs and limits PR execution to the same-repository recovery branch. It uses `contents: read`, disables persistent checkout credentials, and pins Actions and local runtime versions. It has a 25-minute bound, per-PR concurrency cancellation and seven-day retention for a sanitized test result. It has no production credentials, deployment steps, write permissions or hosted Supabase operations.

The fixture loads only the application portion of the repository baseline. Real Supabase Auth and Storage tables/functions remain in place. The harness verifies the disposable Docker database and loopback API before provisioning five fictional identities with local Auth Admin. It uses generated passwords and local Mailpit only. Raw CLI status files are private and discarded. Disposable services are stopped on exit. The fixture exercises real browser sessions without intercepting Auth, REST, or Storage.

## GitHub execution evidence

| Run | Application/workflow source | Observed result |
| --- | --- | --- |
| [49388521283](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49388521283) | `7d608f471eaf208a38a12d9e1b915bb2311c254a` | Ubuntu runner and disk preflight passed. The browser system-dependency step stalled and the replacement run cancelled it. |
| [49389387916](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49389387916) | `370668f669604e29923c77d6b937a52660f59f49` | Locked dependencies, pinned Chromium, application build and official local Supabase startup passed. The baseline transaction stopped before browser tests because the ordinary SQL role did not own `storage.objects`. [Sanitized result](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49389387916/artifacts/16809120261). |
| [49390024822](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49390024822) | `d702daa2b194d7d9a5a65e2c2e06f0b869a408be` | Docker preflight reported 91,749,292 KiB available. Startup passed, but the attempted database-owner Unix-socket path failed before the application fixture loaded. [Sanitized result](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49390024822/artifacts/16807228322). |
| [49390617375](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49390617375) | `bea67f872c791de9ac9aa99486f26002393ec2ea` | Loopback SQL bootstrap, repository migrations, five local Auth roles and two independent Chromium sessions passed. Two connected scenarios passed and two failed. [Sanitized result](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49390617375/artifacts/16807838681). |

In the first run to reach Chromium, the owner could capture a canonical task and upload a private attachment, another member could download it, and the nonmember was denied. The Inbox loaded at least 105 rows. The second browser session failed to discover the task within 36 seconds without a manual refresh. The revocation case stopped at an ambiguous test locator before revoking access. A follow-up added bounded register reconciliation and scoped the workspace selector to the Workspaces destination.

The application change reconciles the canonical register every 30 seconds while the connected tab is visible, separately from Workspace and Inbox polling. Older responses cannot replace a newer load. If entitlement or the register cannot be verified, the desk closes and asks the user to sign in again. Recovery of drafts across a transient connection failure is not covered by this run.

The existing local browser fixture suite at `c8f19880b9e928511a5bcee59c4edb15e371c605` passed 13 of 13 with `npm --prefix centurian-next test`. This is separate from real Supabase evidence.

## Register refresh rerun

[Run 49391385570](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49391385570) tested `c8f19880b9e928511a5bcee59c4edb15e371c605` with real Supabase and Chromium. Three scenarios passed. The second session discovered the new canonical task in about 30 seconds. Anonymous denial, the task and file write/read checks and Inbox pagination also passed. The fourth scenario clicked the chat attachment download control, then timed out waiting for an inline preview. This result did not reach access revocation. The test now selects the named workspace-files region and its preview control. [Sanitized result](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49391385570/artifacts/16809172166).

## Remaining independent review gates

The connected checks cover selected scenarios from R03, R06–R09 and R11. They do not certify the complete R01–R12 register. The remaining cases include complete gesture and accessibility parity, canonical reparent/detach, delegated-accountability lifecycles, formal programme and tracker, admin/private/archive, RFQ/RFP, notifications during concurrent inserts across page boundaries, file-upload cancellation and rollback rehearsal. Hosted staging role and data checks remain a separate release gate. No merge, deployment or hosted environment change was performed.

[Run 49392071016](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49392071016) tested `2dcee886a76af59af3349087f39847ea3ab0fc84`. Three checks passed again. The workspace attachment preview opened. The fixture's subsequent direct SQL command failed before revocation could be verified. Revocation and regrant now use the signed-in synthetic administrator's normal REST operations. [Sanitized result](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49392071016/artifacts/16808058515).

[Run 49392771237](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49392771237) tested `6035c7654098a549b96cae7510a1cc35e7a8f07b`. Through the authenticated administrator API it revoked assignment, department and workspace access. Direct REST no longer returned the task, Storage denied the download, the open preview disappeared and the task no longer appeared in the register. The final attempt to reopen the task after restoring only its owner timed out. The final harness restores workspace membership as well and confirms direct task readability before checking that the reopened composer is empty. [Sanitized result](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49392771237/artifacts/16809723377).
