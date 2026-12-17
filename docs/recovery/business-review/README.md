# Centurian Next business review · 15 December

[Download the review ZIP](Centurian-15-December-Review.zip). Extract it and open **Centurian Business Review.html** in Chrome or Edge. If your browser blocks local HTML, run `python -m http.server 4186 --bind 127.0.0.1` in the extracted folder and open [the local review file](http://127.0.0.1:4186/Centurian%20Business%20Review.html). Use `python3` if needed. The ZIP includes these steps in **START-HERE.txt**.

The header reads **Business review · Synthetic data · This browser only**. There is no login, server connection, shared session or production data. Review work survives reload where browser storage is available. Dummy attachments clear on reload. Use invented information and dummy documents.

| Area | Exercise |
| --- | --- |
| My Work | Drag, resize or recolour a notebook. Add an action, allocate it inline and check the same action in another notebook. Work through master and child actions. |
| Workspaces | Choose Harbour Retail, post in Chat, reference an action, then add, download and remove a dummy file under Files. |
| Inbox | Open an unread item and follow the linked task. Record a simulated follow-up, escalation or review from the task discussion and check the Inbox again. |

For feedback, capture the starting view, the action taken, what you expected and what happened. Include a screenshot if it helps and only use synthetic data.

## Review evidence

- Packaged source `e7ebfc2503fccf2a786398be9cbecb3f3bd73260`. ZIP SHA-256 `a43cd4b909db478637c19196efde5066996224ff4c05cbe9206cacd1a060f631`.
- The ZIP passed integrity validation. Chromium over localhost passed the synthetic mode label, three navigation destinations, dragging, inline allocation, workspace chat, local file add/download/remove and Inbox. This Cloud browser blocks `file://` navigation, so the localhost method is the verified launch path.
- The package contains a single HTML application and excludes the connected client. It enforces a Content Security Policy that denies network connections. The smoke test supplied `?mode=staging` and observed only the local HTML request.
- The existing Next browser fixture suite passed 13 of 13. The connected regression workflow separately passed four of four scenarios on package commit `89d89b6be97bfbf849bb3b1ebf62c727808d5b82` against disposable Supabase. It verified anonymous denial, task and file access, automatic cross-session refresh, revocation and draft/preview cleanup, and Inbox pagination. [GitHub Actions run](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49396131275) · [Test evidence](https://github.com/jnahitch-stack/butterfield-purchasing-portal/actions/runs/49396131275/artifacts/16810839548).

## Connected review and next priorities

The testing package exercises the approved layout and day-to-day workflows with synthetic data. It does not validate permissions, cross-user synchronization or authenticated upload. Hosted connected business testing requires a healthy existing isolated staging project, one explicitly authorized synthetic reviewer account for initial walkthrough, synthetic workspace membership, and an access-controlled preview pointing only to that isolated backend. The existing staging connection exposes database administration and publishable configuration but not supported Auth account administration. The restricted preview and one reviewer account require that platform capability. A five-account manual setup for the owner is unnecessary. No public unrestricted route, credential distribution in chat or production data copy is part of this handoff.

The next connected recovery work is canonical reparenting and detachment. It needs an additive version-checked transaction with cycle protection, separate verification of old and new project access, an explicit decision for programme-linked children and linked references, and auditable permission denials. Validate first in the disposable CI stack. Then extend the real Inbox follow-up, escalation and review lifecycles while preserving recipient filtering and task ownership. Programme, calendar, table, admin, archive and formal approvals still require parity work.

The existing Cloud preview port serves another build. It was left in place. This checkpoint provides a portable download without provisioning a new public site or changing Cloudflare. Keep PR #24 in draft and keep hosted staging verification and production approval separate.
