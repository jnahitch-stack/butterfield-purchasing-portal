# 15 December second-walkthrough corrective review

**Hosted connected beta — NO-GO.** Independent technical PM review is due against the corrective revision and its evidence. Tested application source `175c687afedced4b6e7c2705c4aa6e5776e1a999`. The disposable connected suite and the packaged Chromium walkthrough are engineering environments. Hosted Auth and release verification are separate acceptance gates.

## Hosted preflight

A read-only catalogue check against the existing isolated Supabase project **Centurian Pre-construction Beta** (`neuocawfsaeplnlhhuyf`, `ACTIVE_HEALTHY`, London `eu-west-2`) returned zero Auth accounts. Both expected file buckets were present and private. The notebook workspace RPC and the new meeting-save RPC were absent. No production project, account or dataset was accessed.

The current connector has catalogue and migration access but does not expose the supported Auth administration operation. There is no verified release authority for an existing restricted beta route in this session. Do not use Classic production credentials, directly insert hosted Auth rows, or apply a migration bundle based only on repository filenames. No hosted changes were made.

## Minimum decision to resume hosted validation

An authorised staging/Cloudflare administrator needs to provide a supported way to provision the agreed synthetic participants in this same beta project, and identify the existing access-controlled route and its deployment owner. Use the established secure channel for access. The application session must only use the beta publishable configuration. The deployment owner should verify isolation and anonymous route denial before providing links.

Once those conditions are met, compare the exact ordered staging ledger and schema with the additive corrective migrations, test them with synthetic fixtures, and keep the current beta frontend assets and configuration as the rollback point. Rehearse switching the restricted route back to the known-good frontend in isolation. The default rollback is an asset rollback with the new additive tables retained for data preservation. If a backwards schema restoration is needed, back up the affected staging tables and function definitions, validate dependencies and restore against a disposable database first. Run the two-user browser checks, private Storage and access revocation before asking the PM for a beta go decision. The earlier authorised staging migration and its provenance are recorded separately. [Earlier staging evidence](https://github.com/jnahitch-stack/butterfield-purchasing-portal/blob/d7d4f7a2e0bbf573bb48c97924b0260d65915870/docs/recovery/CN05_AUTHORISED_STAGING_RESULTS.md)

The repository migration range after Quick Work includes the notebook, discussion delivery, accountability, task attachment and read-state migrations, followed by the corrective Inbox snooze, workspace meeting and thread-following migrations. On the hosted database verify existing public grants, matching foreign keys and indexes, and the private bucket policies before rehearsing that range. Use separate browser sessions for two active members, a nonmember and an inactive account. The existing administrator fixture is also needed to exercise revocation.

## Traceability

| Criteria | Owner observation or agreed refinement | Corrective evidence |
| --- | --- | --- |
| A01, A03, A09 | Preserve notebook inheritance, completion history, search and undo | Existing Next browser and connected scenarios remain part of the regression. |
| A02, A05 | Child editor location and failure to move a master by drag | Child capture now appears beneath its parent on the desk and register. The desktop browser exercises master reparenting, promotion and subtree retention. Connected scenarios exercise canonical hierarchy and audited version checking. |
| A04 | Place meetings outside My Work with meaningful notes and carry-forward | Dedicated Meetings route, person-led and project filters, editable agenda/discussion/AOB, creation through shared task controls, dated history and canonical task links. Project notes are shared through workspace authorization. Cross-project notes are personal to the signed-in browser and do not publish private pads. |
| A05, A10 | Project list beside useful collaboration, rather than sparse page changes | Task register stays visible alongside chat and files, with adjustable width, collapse and task-specific context. The synthetic walkthrough uses 72 actions and the screenshot evidence covers desktop and phone. |
| A06, A07 | Chronological conversation, readable task threads, observed file-drop issue | Connected feed includes authorized canonical task messages, saved reply context, follows and thread links. The standalone walkthrough exercises pending selection, remove, cancel, upload simulation and download. Connected tests exercise real private upload, retry and authorized retrieval. |
| A08, A10 | Compact Inbox and actionable review | Reading pane, related events, native reply, attachments, read/unread, snooze and review context in connected mode. The dense synthetic screenshots are visual evidence only. |
| A11, A12 | Independent proof and immutable candidate | Exact source, linked pipeline evidence, package checksums and before/after screenshot index accompany this report. Hosted acceptance remains blocked by the preflight findings above. |

## Recorded result at the corrective source

- **PASS** — 10 Chromium connected cases against disposable Supabase Auth, PostgREST and Storage. [Exact-source workflow](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49522590646)
- **PASS** — 17 local Next Chromium cases and the Classic browser and SQL suites.
- **PASS** — Standalone Chromium walkthrough and 12 after screenshots. The 72-action review and dense Inbox used synthetic data. Desktop and mobile file actions stayed in the browser; the only HTTP request was for the local HTML, including the optional walkthrough reload.
- **BLOCKED** — hosted authenticated acceptance and rollback rehearsal, for the reasons in the preflight. Hosted beta is not live.

[Standalone walkthrough and screenshot index](REVIEW.md) · [Connected results](CONNECTED-RESULTS.txt) · [HTML and visual checksums](SHA256SUMS)
