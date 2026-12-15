# 15 December walkthrough follow-up

This checkpoint retains the [reviewed 15 December package](../Centurian-15-December-Review.zip) byte-for-byte. The updated package uses the same shared shell and synthetic task model. The walkthrough establishes business acceptance evidence in that simulated environment. Connected observations below come from separate tests.

## Open the updated package

Download **Centurian-15-December-Follow-Up.zip** from this folder, extract it and open **Centurian Business Review.html** in Chrome or Edge. If local file navigation is blocked, run `python -m http.server 4187 --bind 127.0.0.1` in the extracted folder, then open `http://127.0.0.1:4187/`. The ZIP contains START-HERE.txt. The header should identify this as a synthetic business review. Use dummy data. The build makes no database connection.

## Requirements and evidence

| Review priority | Implementation and evidence in this checkpoint | Outstanding |
| --- | --- | --- |
| P1 task menu | The shared row menu closes after an action, outside pointer interaction or Escape. Escape restores focus to the menu trigger. Add child keeps the active child-entry field. Chromium checks the behavior on an open task and Escape on a completed task. | Keyboard and touch coverage beyond the tested paths is still open. |
| P1 hierarchy and shared work | Existing drag reorder, link, canonical reference and synthetic cycle/reparent tests remain in the suite. Reference move and link semantics remain in the same model. | New connected canonical reparent/detach, inherited-child transfer and cross-user hierarchy acceptance remain open. No change to database guards. |
| P1 files, mentions and discussion | Connected workspace and task discussion accept file drops across their panel while retaining the picker and existing upload service. Review Files accepts local drop or picker with dummy data. CSS keeps chat messages hidden on the Files tab. | Authorized mention autocomplete, canonical task threads discoverable in workspace chat, per-user unread and direct recipient delivery are open. The real upload/access tests do not certify every drop, cancellation or recipient path. |
| P1 search and undo | Typing global search leaves the current destination in place. Outside My Work it lists up to eight matches from the application's current task register, and opening a result preserves the workspace or Inbox context. The fixture verifies this from Workspaces. | Cross-area search of chat/files and connected multi-step undo remain open. The current register's permissions continue to apply. |
| P2 notebook and filters | New notepads may be created without first typing a name. Existing rename remains available. Manual selection wording is clearer. Priority joins the existing filters. Department is editable from the task row through the existing permission-checked update. | Notebook project association, inline workspace creation, notebook urgency, completed-task cutoff approval, direct reports, collective review, grouping and expanded workspace editing are open. No broader task permissions or 24-hour hiding rule were introduced. |
| P3 design | Approved notebook geometry, colour and interaction are unchanged. Workspace and Inbox content align left with a wider desktop layout; task search results have their own compact region. | Adaptive right-hand workspace panel and row/detail/thread parity still require review. |
| P4 testing | Targeted Chromium fixture and offline package checks. GitHub Actions is used for the real isolated regression, separately from fixtures and from hosted access. | Remaining P1–P3 gaps still need dedicated two-user evidence. Full R01–R12 and restricted hosted verification are not certified. |

The smallest hosted hands-on path remains an access-controlled preview connected to the existing isolated staging environment with one synthetic reviewer account and workspace membership. The available connector does not support Auth-admin provisioning. No owner-side five-account setup, public authenticated access or real employee data was introduced.

No merge, deployment, production access, paid runner or new infrastructure was used. Draft PR #24 remains the review vehicle.

## Verified build

- Tested application source `1c483b578c1cbd63519a54bdfce14a414d455df0`. Updated ZIP SHA-256 `277e5f022ab600b1d26c775e647ad7fed019c19d39a4d2651bd7a06e1a7d9a9d`. The original ZIP remains at `a43cd4b909db478637c19196efde5066996224ff4c05cbe9206cacd1a060f631`.
- Browser fixtures passed 14 of 14 with `npm --prefix centurian-next test`. The offline business-review smoke passed served over localhost, including drop and local download, and made no HTTP request beyond the initial HTML. Separate browser checks verified department selection and priority filtering.
- Connected Supabase and Chromium CI passed 4 of 4 on the tested source, including automatic task refresh, REST and Storage denial after revocation, stale draft and preview cleanup, and Inbox pagination. This is real disposable CI, with no hosted staging sign-in verification. [Run](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49502535158) · [Sanitized evidence](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49502535158/artifacts/16859729214).
