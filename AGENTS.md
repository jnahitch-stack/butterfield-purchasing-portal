# Centurian development instructions

Centurian is the software platform for Project Bridge. Read the [master brief](docs/PROJECT_BRIDGE_MASTER_BRIEF.md), [roadmap](docs/DEVELOPMENT_ROADMAP.md), [architecture](docs/ARCHITECTURE.md), [known issues](docs/KNOWN_ISSUES.md) and [release history](docs/RELEASE_HISTORY.md) before planning a release.

## Development

- Start with the sponsor-agreed issue or specification. Record the revision, business outcome, acceptance criteria, dependencies, risks and existing behaviour to preserve. Work on a separate branch.
- Preserve one authoritative record per business object. Work Management, the calendar and project spaces must use the same task records. Programme activities own linked deadlines. Preserve standalone tasks and existing data.
- Keep business responsibilities, contractual boundaries, approval gates and permissions intact. Obtain sponsor agreement for changes to these rules. Communications support coordination. Formal instructions, approvals and acceptance require controlled records.
- Keep routine interactions compact and accessible. Prefer inline editing, inherited project context and expandable details. Protect active edits, chat drafts and pending files during Realtime updates.
- Enforce permissions through database and storage policies. Verify access with representative roles and use synthetic or sanitised test data. Keep secrets, employee data and internal commercial figures out of this public repository.
- Prefer incremental, compatible changes. Propose and version any required SQL migrations with deployment order and rollback or recovery steps. Obtain explicit approval before significant live database changes or production deployment.

## Every development release

1. Review all six permanent documents in the release PR. Update the master brief for agreed requirement changes, the roadmap for priority and delivery changes, architecture for implementation and integration changes, and known issues for new findings and fixes. Update these instructions when engineering or release rules change.
2. Add a release history entry with revision, date, commit or PR, changes, migration requirements, validation performed, limitations and deployment status. Note which documents were reviewed and needed no edits in the PR.
3. Report scope, files changed, database and security effects, tests run and deferred, deployment order and rollback. Use a preview where practical. Test affected workflows and relevant permissions before requesting sponsor approval to merge into `main`.
4. After approved deployment, verify the served revision, authentication, existing records, core and changed workflows, permissions and errors. Record the observed result in release history.
