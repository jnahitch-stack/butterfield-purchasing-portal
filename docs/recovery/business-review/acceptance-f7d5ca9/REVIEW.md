# Centurian Next — independent technical review

Open **Centurian Business Review.html** in Chromium or another current browser. The HTML is self-contained. Its data and actions are synthetic, and file exercises use dummy documents. It has no backend connection. If a managed browser blocks local files, serve the folder on loopback without changing the HTML.

Source revision `f7d5ca9eeeadcf1e0ea18d386a77360cd9151f40`. The evidence README and archive are deliverables for that revision. Use `SHA256SUMS` to verify the supplied HTML and screenshots.

| Evidence | Desk at 1440 px | Phone at 390 px | What to look for |
| --- | --- | --- | --- |
| My Work | [Desktop](visuals/01-my-work-desktop.png) | [Mobile](visuals/05-my-work-mobile.png) | Free notebook positioning and consistent priority chips. On mobile the navigation stays in reach above the scrollable notebook canvas. |
| Person-led meeting | [Desktop](visuals/02-team-review-desktop.png) | [Mobile](visuals/06-team-review-mobile.png) | Alex Morgan’s visible tasks are grouped by project. The selected person scope and topic sit above the register. |
| Project register and task panel | [Desktop](visuals/03-workspace-details-desktop.png) | [Mobile](visuals/07-workspace-details-mobile.png) | Client/site context and hierarchy stay on the left of the desktop panel. The phone uses a bottom panel with the project still visible underneath. The row’s chevron opens details and the speech bubble opens discussion. |
| Inbox | [Desktop](visuals/04-inbox-desktop.png) | [Mobile](visuals/08-inbox-mobile.png) | Unread cards and actions share the same visual language as the other destinations. The standalone Inbox is simulated. |

## Reproduction

1. At the source revision, install the locked repository dependencies and the pinned Chromium required by the workflow.
2. Run `npm test` and `npm --prefix centurian-next test`.
3. Run `npm --prefix centurian-next run build:business-review` and `node centurian-next/scripts/package-business-review.mjs /tmp/centurian-review`.
4. Run `node centurian-next/scripts/check-business-review.mjs '/tmp/centurian-review/Centurian Business Review.html'`. Set `CENTURIAN_REVIEW_SCREENSHOTS` to capture both viewport sizes. The script accepts a loopback URL when an enterprise browser policy blocks local-file navigation.
5. Review the nine passing connected cases for authenticated application, permission, delivery and Storage evidence. [Connected results](CONNECTED-RESULTS.txt)

## Release gate

Independent PM review is pending. Hosted business acceptance remains deferred. Following independent review, use the existing isolated environment and restricted route with synthetic participants. Verify access and revocation, then compare the tested SHA and run the connected walkthrough. Production access and rollout require their separate approval.

The preceding connected screenshots are retained in the draft’s earlier recovery evidence for comparison. [Earlier screenshots](https://github.com/jnahitch-stack/butterfield-purchasing-portal/tree/9abe4e2bb607bea4e96b5efefcc03e930e0f08df/docs/recovery/screenshots)
