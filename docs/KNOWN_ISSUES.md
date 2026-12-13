# Known issues and technical limitations

Baseline Rev 3.9.10. Findings marked **Code-confirmed** were observed in [the tracked frontend](../centurian/index.html) or Git tree. **Reported** comes from the master brief. **Unverified** identifies a runtime validation gap.

| ID | Status | Impact and follow-up |
| --- | --- | --- |
| PB-01 | Code-confirmed | Project Spaces can link, open, complete and unlink existing visible tasks. Direct task and subtask creation within the space is missing. Implement and verify shared task identity and access in 3.9.11. |
| PB-02 | Reported | The sponsor reported upload problems after the recent file changes. Exact symptoms and root cause remain open. Trace selection, upload, RPC registration, cleanup and retrieval. Test membership and mobile use. |
| PB-03 | Code-confirmed | The chat list fetches the most recent 100 messages with no older-message navigation. Unread chat state, mentions, search and message-to-task conversion are absent from the workspace implementation. Assignment notifications are a separate feature. |
| PB-04 | Code-confirmed | The Programme tab is a placeholder. Dependent deadlines and action generation require prototype discovery and agreed rules. |
| PB-05 | Code-confirmed | Archive/restore updates filter by task ID alone. Other paths, including space completion, compare `updated_at`. Verify concurrency across all write paths. |
| PB-06 | Code-confirmed, runtime unverified | Workspace refresh can rebuild the DOM when focus is outside the content panel. Chat drafts and selected attachments live in that DOM and its handlers. Verify draft preservation when focus leaves the composer during a remote update. |
| PB-07 | Code-confirmed, runtime unverified | Project file previews are limited to recognised image and PDF extensions and use browser-generated object URLs. Validate browser and mobile behaviour, downloads, interrupted uploads, retry safety and object cleanup. |
| PB-08 | Code-confirmed | The frontend is concentrated in one HTML file. No automated test suite, CI workflow or versioned schema migrations are tracked on `main`. Add coverage and modularise incrementally as implementation proceeds. |
| PB-09 | Unverified | Multi-user behaviour, database and Storage access rules, Realtime configuration and invitation deployment need runtime verification. Test access with representative employee roles and direct API requests in an authorised test environment. |
| PB-10 | Code-confirmed | GitHub reports the repository is public. Review visibility with the sponsor before adding proprietary details or internal business data. |

Track fixes with a PR, verification evidence and release history entry. Retain reported issues until investigated and either resolved or closed with evidence.
