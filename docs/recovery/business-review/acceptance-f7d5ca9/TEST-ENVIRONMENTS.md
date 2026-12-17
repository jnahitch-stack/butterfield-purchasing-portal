# Test environments

- **Standalone review artifact:** Synthetic data with no backend connection. The Chromium walkthrough checks keyboard and pointer interactions, navigation, inline assignment, the person and project registers, discussion and file operations, and Inbox. Screenshots cover 1440 × 930 and 390 × 844.
- **Connected regression:** Chromium signs in through disposable Supabase Auth. PostgREST, row-level permissions, SQL audit, Storage and inbox queries run against the disposable services. For expiry and reconciliation cases, Playwright advances the browser clock while the Auth and database services retain their actual clock.
- **Existing regression suites:** Classic project-browser and PostgreSQL-compatible fixture tests, plus the Next Chromium suite. The Next fixture suite includes the staging adapter’s production-target rejection.
- **Hosted business acceptance:** Deferred separately on PR #24. No production database credentials or live records are used in engineering tests.
