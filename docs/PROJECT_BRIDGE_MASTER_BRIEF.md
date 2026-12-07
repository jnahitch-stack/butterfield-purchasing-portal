# Project Bridge master brief

Project Bridge is Butterfield Signs Ltd's business transformation programme. Centurian is its shared operating platform for signage projects, from enquiry and tender to delivery, invoicing and final account. The Commercial Director sponsors the programme. This repository edition summarises the supplied **Project Bridge – Centurian Master Project Brief and Software Development Specification**. Internal financial targets, recovery rates, allowances and other commercial figures remain in the supplied brief.

## Business objectives

Improve estimating and cost recovery, protect margins, reduce rekeying and abortive work, control contractual and technical risks, and improve accountability and forecasting. Support sustainable turnover and track client and sector concentration. Use operational records for management reporting.

## Design requirements

- Enter information once and reuse it across departments. Carry the enquiry reference into the quote and retain traceability into the project. Where practical, configure rules and commercial rates with effective dates, revisions and approvals.
- Make the programme authoritative for linked deadlines. Support dependencies, milestones, date changes and concurrent activities across pre-construction, design, purchasing, manufacturing and installation. Keep standalone actions available.
- Surface exceptions such as missing information, overdue work, unallocated actions, delayed purchases, quality failures and unresolved approvals. Capture ownership, department, dates, status, supporting evidence and change history.
- Use compact, responsive tables, calendars and workspaces. Prefer inline edits, clear errors, defaults and expandable details.
- Preserve personnel records independently of login accounts. Later provisioning must retain existing assignments. Support role, department, ownership, project membership and action-level permissions. Enforce access at the database and storage layers. Restrict initial access to authorised employees.

## Functional scope

| Area | Requirements |
| --- | --- |
| Sales and enquiries | Capture customer, contractual payee, end client, framework, site, salesperson, value, probability, risk, tender date, scope, assumptions, exclusions and documents. Provide commercial review, quotation continuity and project folder creation. |
| Estimating and commercial | Build quantities and product detail from controlled material and labour data. Include supplier quotes, subcontract, setup, technical work, installation, access, logistics and provisional sums. Track RFIs, qualifications, revisions, margin, framework rates, rebates and tender approval. |
| Contract and order | Compare the client instruction and PO to the accepted quotation and revision. Review payment, credit, insurance, design obligations and contractual qualifications. Freeze scope at acceptance and record approved, proposed and uninstructed changes separately. |
| Projects and programme | Handover agreed scope, outstanding information, assumptions and allowances. Manage surveys, RFIs, technical work, approvals, procurement, factory and site dependencies. Provide Gantt and resource views. Generate linked actions and requests with traceable, programme-controlled dates. |
| Tasks and workspaces | Use one action register for ownership, department, priority, dates, status, parent, programme source, requests, evidence and audit history. Derive master status from child actions. Provide personal, departmental and exception views, private tasks, inline entry, calendar and filtering. Project Chat, Tasks, Files, Programme and Members share project context. Support persistent messages, task discussions, unread indicators, mentions, search and conversion to tasks. |
| Files | Support direct uploads and chat attachments, including multiple files, drag and drop, pending selections, previews and explicit downloads. Store a chat file once, link it to its message and show it in Files. Project membership controls shared files and chat while task access follows task permissions. |
| Purchasing and master data | Link RFQs and requests for purchase to operational needs. Compare suppliers, approve spend, place orders, track delivery and receipts, match invoices, and report commitments and performance. Apply the no PO, no order, no payment policy with agreed exceptions. Maintain materials, suppliers, labour, processes, components, rates and approved alternatives centrally. Use category → family → baseline specification → supplier variant → stock unit for materials. |
| Design and technical | Capture briefs, surveys, design intent, RFIs, drawings, revisions and approvals. Track draft, on hold, omitted, approved and as-built states. Verify inputs and approvals before release. Explicitly assign electrical, structural and specialist responsibilities. |
| Factory and manufacturing | Plan labour, capacity, materials and production dependencies. Release route cards with approved drawings and instructed scope. Capture actual labour and materials, work in progress, rework, quality checks and dispatch readiness. |
| Installation and handover | Check readiness and schedule crews, access, logistics and permits. Capture RAMS, installation evidence, defects, abortive visits, completion and sign-off. Coordinate site dependencies before committing resources. |
| HSQE and quality | Use G1–G5 risk grading and risk-based approvals. Maintain competence and subcontractor records, inspections, incidents, non-conformance, corrective actions and completion evidence. Trace defects and rework to products, processes, suppliers and project costs. |
| Finance and reporting | Track contract value, variations, commitments, actual costs, WIP, forecasts, payments, retentions and final accounts. Report pipeline, conversion, workload, capacity, recovery, quality, installation, cash flow and risk. Confirm integration requirements with Finance before selecting interfaces. |

## Contractual and engineering controls

The normal specialist signage scope covers the product and agreed fixing interface. Treat wider obligations such as primary structures, foundations, groundworks and building remediation as requiring express agreement. Configure review for electrical and structural work, building-envelope or fire-rated interfaces, intrusive surveys, hazardous materials, specialist access, at-risk installation and credit exposure. Record formal change orders and show original value, approved change, outstanding change and revised contract value. Chat discussions may inform these records. Approval and release must follow the formal workflow.

Rev 3.9.10 is the current documented beta baseline. See [architecture](ARCHITECTURE.md) for observed implementation and [roadmap](DEVELOPMENT_ROADMAP.md) for development order.
