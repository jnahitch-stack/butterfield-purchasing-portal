# CN-02 visual review

Baseline: CN-01 [PR #15](https://github.com/jnahitch-stack/butterfield-purchasing-portal/pull/15), commit f73499867019e877315f24b8133d39df2a2d6a7e. Branched from the CN-01 review branch. This change is scoped to the synthetic Centurian Next app. No Classic, deployment, authentication, database or external delivery changes.

The two approved concept images were unavailable in the attachment workspace and are not present on issue #16. This implementation follows issue #16's detailed written direction, including its specified pad palette and priority semantics. It cannot be compared against either approved image yet.

## Before and after

Screens were captured from fresh Chromium sessions at 1440×900 and 390×844. The after screens use the additional synthetic examples requested for CN-02.

| View | CN-01 | CN-02 |
| --- | --- | --- |
| Desktop desk | [Before](before-desktop.png) | [After](after-desktop.png) |
| Mobile desk | [Before](before-mobile.png) | [After](after-mobile.png) |

[Palette picker](palette.png) · [Assignment picker](assignment.png) · [Task discussion](discussion.png) · [320px focused view](narrow-focused.png)

## Design system

- **Shell and canvas:** cool off-white desk, low-contrast dot grid, white top bar, crimson primary actions, avatar, search and unread indicator. The canvas still uses arbitrary coordinates, separate touch geometry and continuous resize.
- **Type and spacing:** Inter-like system font stack, 14px task text, 17px pad titles, compact chip text, 4px spacing scale, rounded 8/10/16px components and pill-shaped metadata.
- **Personal colours:** eleven named palettes from the issue, exposed through a single keyboard-accessible picker. The header and body colours are independent of task metadata. Legacy browser state gets a neutral pad colour if missing.
- **Department:** Classic reads configurable hues from the database catalogue. The only checked-in catalogue fallback identified was slate #64748B. The synthetic mapping retains that fallback for General and proposes violet #7047AA for Estimating, blue #2565A9 for Projects and teal #16806F for Procurement. Actual production department settings were not read. Each department cue includes its text name.
- **Priority and date:** Normal keeps a light department wash, Low is subdued, High uses amber and a label, and Urgent uses a pink full-row highlight, dark crimson text and a flame. Completed actions suppress the priority highlight and strike through their title. Overdue is a separate date chip with explicit text. Programme dates remain read-only.
- **Shared components:** semantic CSS tokens in src/tokens.css, data-driven palette and category tokens in src/design.ts, reusable popovers, pickers and avatars in src/Design.tsx. Chat, task details, file cards and inbox share the shell, controls and surfaces. Programme and other future modules can consume the same primitives.
- **Compact mobile controls:** the filter strip folds on mobile and the desk can be focused on one pad. Picker choices use 44px targets with a coarse pointer. Compact inline controls remain smaller. Device and screen-reader checks with people are still outstanding.

## Evidence

Run CN01_SCREENSHOTS=docs/cn02 npm test in centurian-next/. Chromium exercises the built output. The baseline suite rechecks real mouse and touch drag, resize, reorder, cross-pad move/link, tree edits, cycle prevention, undo, capture, workspace/chat and inbox. New checks cover all eleven named colours, selection and keyboard escape, independent geometry/colour persistence, no task mutation on recolour, shared priority/deadline/workspace changes, department and urgency cues, and focusing at 320px. The simulated file lists and downloads use local synthetic references.

Automated WCAG 2.0/2.1 A/AA checks run with axe-core on the default desk after keyboard and picker interaction. Browser-computed task-text contrast is checked against 4.5:1 across the pad palettes and semantic task surfaces represented in the fixture. These checks do not replace manual assistive-tech testing. Real-device and employee density/timing checks are unmeasured.

Open the isolated Cloud preview for interaction. Local alternative: npm ci, npm run build, then npm run preview in centurian-next/. Gate: review the visual changes before merging or connecting live data.
