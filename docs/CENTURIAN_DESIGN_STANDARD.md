# Centurian design standard

The approved CN-02 visual direction is the design reference. Use the existing [tokens](../centurian-next/src/tokens.css), [design primitives](../centurian-next/src/Design.tsx) and [action rows](../centurian-next/src/TaskRows.tsx) in each new module. Keep My Work as a notebook canvas with independently movable, resizable, colourful notepads and compact rows. Keep Workspaces and Inbox as separate main views within the same shell. No Classic styling in Next.

- Use a bright background, rounded controls, readable typography and compact metadata. Name-only capture comes first and optional properties stay close to the action.
- Personal notepad colours apply to the notepad. Shared department and task priority styling conveys task context independent of the notepad colour. Urgent uses red or pink, stronger weight and a flame. High uses amber. Completed is muted and overdue dates are explicit. Always provide text or icons alongside colour.
- Keep identity, primary navigation, search, notifications and status predictable. Use responsive layout, visible focus, labelled controls and accessible alternatives to pointer gestures. Check desktop and narrow mobile with keyboard, touch and contrast checks.
- Retain input and selection when switching views or processing background updates. Preserve task identity across linked references. Surface failed requests and inaccessible links in context.
- Review visual comparisons against issue #16 and the preceding approved notebook experience. A synthetic screenshot can validate styling. Connected screenshots and browser interactions are required to validate the release.
