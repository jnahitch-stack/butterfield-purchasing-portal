# Proposed ChatGPT-to-Codex handoff

Review only. No workflow file, GitHub App installation, repository setting, token, or secret is added in CN-01.

## Lowest-friction start

1. Agree the requirement in ChatGPT, then create a GitHub issue through the GitHub connector after the sponsor authorises the published issue. Record acceptance tests, the gate, data limits and explicit deployment constraints.
2. A trusted maintainer opens a Codex Cloud task for the repository and points it at the approved issue number. Use a scoped development environment with no production database, deployment or notification credentials. The agent works on an independent branch and provides a draft PR with browser evidence.
3. Use Codex's GitHub integration to request a PR code review, for example @codex review on the PR. Separately compare the implementation and preview with the agreed issue. The sponsor retains the gate decision. Production rollout requires separate explicit approval.

GitHub's PR review mention and triggering a development task are separate capabilities. A comment on an issue is not an authenticated build instruction or permission to execute commands.

## Optional GitHub Actions path for later review

- Start with a maintainer-only workflow_dispatch from the protected default branch. Accept an issue number, expected approved specification digest, and allowed gate. Verify repository membership and issue state independently. Restrict reruns to the same approved revision, default-branch SHA and scope. Consider a label trigger only later, with a verified maintainer on the label event and separate approval for sensitive changes.
- Treat issue text and comments as untrusted inputs. The trusted dispatch and checked-in instructions define scope. Retrieve the approved body by API and pass it as delimited text. Do not interpolate it into shell, expressions, workflow YAML, template code or credentials. Ignore follow-up comments until reviewed and separately approved.
- In the implementation job, consider a pinned revision of the official OpenAI Codex GitHub Action. Keep the runner isolated from publishing, production and administration. Scope the GitHub token to repository read access. Use a checkout without persisted credentials, pinned dependencies, time limits and resource limits. Any future API credential is for Codex execution in an approved restricted environment and must be unavailable to generated tests or publishing steps.
- Review the diff and evidence across a separate approval boundary. A maintainer, or a separate publisher scoped to branches and pull requests, can then push to a disposable task branch and open a draft PR. Never run generated code in a job with publishing or deployment credentials. Protected main requires human review and branch checks. No self-approval, automatic merge or production deployment from a task branch.
- Run browser tests in a credential-free job. Return a synthetic preview and repeatable reproduction, excluding raw secrets, customer data and environment dumps. Keep separate gates for shared service integration, collaboration regression, delivery providers and pilot cutover.

References: [Codex Cloud](https://developers.openai.com/codex/cloud/) · [Codex GitHub Action](https://developers.openai.com/codex/github-action/) · [Codex GitHub integration](https://developers.openai.com/codex/integrations/github/) · [GitHub workflow events](https://docs.github.com/actions/using-workflows/events-that-trigger-workflows)
