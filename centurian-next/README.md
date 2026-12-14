# Centurian Next · CN-01

Independent synthetic browser prototype for [issue #14](https://github.com/jnahitch-stack/butterfield-purchasing-portal/issues/14). The baseline was e4f3d2e1d17d42f0f1565840144c56ad11037469 on main. The Classic README and deployment configuration were reviewed, along with the Project Bridge instructions, master brief, roadmap, architecture, known issues and release history on origin/docs/project-bridge-documentation. No AGENTS.md is tracked on the baseline main tree. CN-01 supersedes conflicting notebook presentation decisions in NB-01 and issue #7. Cloudflare serves the classic centurian/ directory.

## Run and review

From this directory, use Node 22.12 or later.

```sh
npm ci
npm run dev
npm test
npm run preview
```

The test command type-checks and builds the app, then serves the build on a loopback port for Chromium. Set CHROMIUM_PATH if the binary is elsewhere. Use CN01_SCREENSHOTS=docs npm test to regenerate screenshots. The build produces dist/ with relative asset URLs so it can be served at a preview path. Serve the directory over HTTP. The prototype uses no remote imports or backend requests. The browser test rejects unexpected network requests.

- Name a notepad and press Enter. The writing line receives focus. Paste several lines and press Enter to capture them. Shift+Enter adds a newline before submission.
- Drag the header grip to position a notepad. Drag its right edge, bottom edge or corner to resize continuously. Arrow keys on the grip and corner are keyboard alternatives. Click the title to rename it and use the header controls to minimise or focus.
- Drag a task by its handle. The insertion line shows where it will land. Set the cross-pad choice to Move or Link same task. Alt during drag requests a link. Escape cancels. Undo or Ctrl/Cmd+Z reverses the last change outside text fields.
- Drop on “Drop to nest under…” inside a notepad to change hierarchy. The regular insertion line changes reference order. On the handle, Alt+Left outdents and Alt+Right indents under the preceding visible sibling. The action menu also provides keyboard-operable move, link and hierarchy controls.
- Open Harbour Retail and Quotes. Both include Check supplier prices. Changing the description, completion or assignee in one updates the other. Workspaces show the same records and simulated general chat.
- Use the inline owner, workspace and date controls. Programme-controlled sample dates are read-only. Open the action details for discussion, an example file download, task metadata and history. Inbox and accountability events are simulated.
- For a saved view, change a notepad's membership to Automatic filters, then select its criteria. Automatically filtered pads reject drops and explain why. The top filters intersect with the pad filters. A child match retains its master context.

Two removable synthetic examples are preloaded. The scope opens on Team for the shared example. No pad is compulsory. Use My Work, My Requests or Unallocated to change scope without leaving the canvas. Browser storage is limited to this origin and device. Desktop and mobile positions are stored independently. The app reports storage failure and still works for the session.

## Architecture and delivery boundary

React and strict TypeScript separate the canvas, gestures, task rows and collaboration. The model has canonical task IDs plus independent notepad references, geometry, and discussion and accountability state. A workspace is an association, while indentation changes the parent relationship. The two operations are explicit and neither makes a task copy. Layout and synthetic records sit behind a local storage adapter. Production identity, permissions, concurrency and programme linkage require a later audited adapter.

The first gate serves a single user's synthetic dataset. There is no role enforcement in the prototype. The drawer's file is generated example data. Inbox read state, chat, follow-up, escalation and review are local simulations. No delivery occurs. The Classic table, calendar, programme, formal approvals and production records remain on the existing application. No migrations, credentials, automation or deployment changes are included.

[Browser evidence](docs/ACCEPTANCE.md) · [Interaction recording](docs/direct-manipulation.mp4) · [Desktop](docs/desktop.png) · [Mobile](docs/mobile.png) · [Proposed handoff](docs/HANDOFF.md)
