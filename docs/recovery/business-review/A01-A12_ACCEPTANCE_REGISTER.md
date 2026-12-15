# 15 December engineering acceptance and independent review

For the second 15 December walkthrough and the controlled-beta decision, see the [corrective traceability and exact-source evidence](second-walkthrough-175c687/BETA-READINESS.md). The earlier evaluation below describes its own immutable candidate.


This record is for the technical PM. Independent acceptance and hosted business testing are separate gates. PR #24 remains draft. No merge, production deployment, live database changes or new infrastructure were undertaken.

| Requirement | Engineering verification | Evidence and scope |
| --- | --- | --- |
| A01 Notebook setup | Engineering PASS | Chromium exercises unnamed creation, inline rename, optional workspace, urgency independent of task priority and inherited capture. Connected checks cover inline creation from notebook and legacy task, authorized name reuse, inactive denial and preservation of existing task IDs, description and hierarchy. |
| A02 Daily planning | Engineering PASS | Chromium links three masters from a saved filter, verifies order independent of priority, moves a reference and reloads with the same child identity. Connected checks canonical reparent and detach, version conflicts, cycle rejection, denied nonmember mutation and audit. |
| A03 Completed visibility | Engineering PASS | The connected Chromium clock advances 25 hours against an actual committed completion timestamp. The user restores visibility and reopens the original record. Audit remains readable. |
| A04 Person-led review | Engineering PASS | Meeting review organizes tasks by project for explicitly selected people, with optional topic and shared task controls. The scope uses existing task permissions. HR reporting lines are unavailable and this feature makes no direct-report claim. |
| A05 Project-led review | Engineering PASS | Project management uses the notebook row controls for allocation and status, filterable hierarchy, quick capture and separate discussion and details entry points. Connected Chromium resolves the exact same task from the person review, project review and discussion. |
| A06 Threads and mentions | Engineering PASS | One task thread opens from Workspaces or the notebook. The connected scenario checks individual and department recipients, deduplication, Inbox link and explicit per-user read state, and a canonical reply from the meeting surface to a message sent from Workspaces. New mention delivery uses the database task or workspace access rules. |
| A07 Attachments | Engineering PASS | Standalone browser verifies drop, picker, submit, retrieve and remove. Connected Storage verifies unpublished isolation, authorized file download, deny for nonmember, retry idempotency and removal of an unpublished upload. Legacy files remain accessible through their existing bucket. |
| A08 Accountability | Engineering PASS | Independent follow-up, escalation and review records contain a recipient, reason and status. Disposable Supabase verifies duplicate submission handling, access denial, acknowledgement and resolution. The original task owner and completion status are unchanged. |
| A09 Search and undo | Engineering PASS | Search results use RLS-visible workspace, task, message and published attachment metadata, then open the selected target in context. Up to 20 personal notebook edits are undoable. Shared writes are excluded from the undo control and recorded in audit. |
| A10 Desktop and mobile design | Engineering PASS | Eight 1440 px and 390 px comparisons show My Work, person-led review, project panel and Inbox. The desktop panel docks beside the register and the compact panel stacks on mobile. Keyboard, touch and contrast tests cover the retained notebook experience. |
| A11 Regression and security | Engineering PASS | Repository SQL and Classic browser suites, Next browser suite, disposable authenticated regression and standalone Chrome. Programme-controlled dates remain read-only in task controls. |
| A12 Review package | Engineering PASS | Exact application revision, immutable HTML and ZIP, checksums, annotated screenshot index, and test results. Restricted hosted hands-on review is deferred following the PM decision on PR #24. |

## Acceptance boundaries

- Connected shared-task mutations rely on version checking or idempotent submissions according to the operation. Undo applies to browser-local notebook layout and references. Task history remains the shared audit trail.
- The person view uses visible tasks and explicitly selected people. Department mentions use the existing department entitlements intersected with conversation access. Reporting-line data is outside those permissions.
- The current attachment limits in the standalone exercise are intentionally lower than the connected allowance. The standalone exercise does not represent authorization or delivery.
- The hosted isolated Auth provisioning decision remains deferred. It does not affect either the offline walkthrough or disposable connected test evidence.

## Test and artifact provenance

- The connected workflow passed all nine cases on `f7d5ca9eeeadcf1e0ea18d386a77360cd9151f40` using disposable Supabase. [GitHub Actions run](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49511155090) · [Sanitized results artifact](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49511155090/artifacts/16864223367)
- The Classic and database suites, 16 Next Chromium cases and standalone walkthrough passed. The Next and standalone runs used `b5125ab7c4e482dd267a4753fbc1ade0e1898ec1`. The recorded source revision added connected tests and specification updates only. Application, packaging scripts, Next fixtures and migrations were identical.
- The standalone HTML digest is `bc302c0d533f44acde246328d3c7c8eaf1db6075212ae8c52ca9ea6a9c813334`. Its Chromium walkthrough made one loopback request for the HTML and no outbound requests. [Annotated screenshot index](acceptance-f7d5ca9/REVIEW.md) · [HTML and screenshot digests](acceptance-f7d5ca9/SHA256SUMS) · [Archive digest](acceptance-f7d5ca9/ZIP-SHA256.txt)
