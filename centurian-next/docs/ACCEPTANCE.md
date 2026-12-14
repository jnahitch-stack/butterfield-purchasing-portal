# CN-01 verification

Run npm test in centurian-next/. This compiles the TypeScript, builds the static app, and runs Chromium against that build using Playwright. The browser does not use Classic or authenticated services. The tested viewport sizes were 1440×930 and 390×844.

| Interaction | Browser evidence |
| --- | --- |
| Notepad layout | Pointer drag moves the pad in both axes. Dragging the corner changes width and height. Reload preserves geometry and stacking. Keyboard movement, minimise, restore and focus are exercised. |
| Quick capture | New pad focuses its first writing line. Enter saves and refocuses. Shift+Enter and a real clipboard paste create multiple actions. Rename persists in the current desk. |
| Task drag | Real pointer events reorder in place, move across pads, link via Alt and use the insertion target. Escape leaves the order intact. Undo restores the prior reference placement. A separate long-list test verifies autoscroll. |
| Hierarchy | Pointer drop nests a task under a master. Dropping the master beneath its descendant is rejected. Keyboard outdent and inline child capture are exercised. Master rows show derived progress from leaf actions. |
| Single task identity | Both notebooks reference the same ID. Completion, reopen, edited description, assignment and discussion are checked across views. Removing a reference leaves its task in the canonical local store. |
| Filters | Person, workspace, department, status, deadline and search combine. The matching child remains under its master. Clear resets the filters. My Requests shows outgoing allocations. An automatic pad rejects a drop with an explanation. |
| Drawer and communications | The drawer keeps a draft through close/reopen, publishes a synthetic task reply, downloads a sample file and displays history. Workspace chat can reference an existing action. A simulated review appears in Inbox. |
| Touch and keyboard | Chromium touch input moves and resizes a pad and reorders a task. Keyboard movement, resize, link, outdent, capture and reference removal are exercised. The mobile screen has no horizontal page overflow. |
| Containment | The tests check browser console errors and reject non-preview requests. Production build, credentials, data, permissions and deployment files are outside this change. |

## Remaining checks

- This is browser automation on synthetic records. Employee timing targets for capture (3–5 seconds), assignment (under 10 seconds) and children (under 5 seconds) are unmeasured. Completion is a single checkbox action in the prototype.
- Mobile evidence is Chromium touch emulation. Run real-device and screen-reader walkthroughs before approving a pilot. The desk stores separate mobile and desktop coordinates on one device. Cloud sync, production identity, permission verification and multiple-device conflict handling are outside CN-01.
- Files and notifications are simulated. Escalation and review requests exercise the interaction model, without invoking formal production workflow or external delivery. Programme date protection is represented in the model and UI.
- The scoped prototype navigation omits the Classic programme, table and calendar. Future integration is a separate gate.
