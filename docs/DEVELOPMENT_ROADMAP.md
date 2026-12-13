# Development roadmap

## Rev 3.9.11 — Workspace usability and stability

Improve the existing beta before expanding the platform. Scope comes from the supplied [master brief](PROJECT_BRIDGE_MASTER_BRIEF.md). Record acceptance evidence in the release PR.

| Priority | Work | Acceptance |
| --- | --- | --- |
| First | Establish a safe test environment and document current schema, policy and deployment dependencies. | Test identities cover admin, employee, participant, non-participant, deactivated user and differing department permissions. Use sanitised data. Verify direct API access for restricted messages, files and tasks. |
| First | Investigate reported upload failures and stabilise chat and files. | Exercise file picker and drop, single and multiple files, direct and chat paths, size limits, mobile, interrupted delivery, retries, previews, downloads, persistence and project access. A chat file appears in Chat and Files from one stored object. |
| First | Add task and subtask creation in Project Spaces. | Inline entry inherits project context and accepts personnel, dates, priority and department. Work Management and the calendar show the same task. Expand subtasks, show completed tasks separately, allow details and completion, retain linking and preserve audit and permissions. |
| First | Protect active work during Realtime updates. | Two employees can work concurrently without losing drafts, pending files, selected views or unsaved edits. Test stale status, completion, allocation, reschedule and archive operations. |
| Next in this revision | Refine calendar and chat interactions. | Compact rolling calendar, show/hide subtasks, overdue and undated visibility, detail access and standalone rescheduling on desktop and mobile. Check live and persistent messages, task discussion, unread indicators, mentions, member management and message-to-task conversion. Verify programme deadline restrictions before enabling edits to linked dates. |

## After workspace stabilisation — Programme integration

Locate and inspect the existing programme prototype described in the brief. Confirm its repo, environment and data model before designing integration. The intended chain is project → phase → activity → operational action → assigned responsibility. Agree date derivation, lead time and dependency rules with the sponsor. Preserve a stable source reference for generated tasks, RFIs, RFQs, purchase requests, approvals, manufacturing and installation requirements. Test changes in source dates and standalone rescheduling.

## Future modules

Scope and sequencing require sponsor agreement. Business dependencies suggest building controlled master data and Sales, Estimating and Contract handoffs ahead of downstream cost and scope controls. Develop Project Management, Design, Procurement, Manufacturing, Installation, HSQE and Quality around programme dependencies and approval gates. Build Finance and management reporting on operational records and confirm finance-system interfaces separately.

Version migrations and add syntax, browser, integration, regression and access-policy coverage incrementally. Modularise the frontend where it supports reliable delivery and preserves working behaviour. See [known issues](KNOWN_ISSUES.md).
