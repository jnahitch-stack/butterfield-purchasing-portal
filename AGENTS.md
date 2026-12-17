# Centurian repository instructions

Read [the functional specification](docs/CENTURIAN_FUNCTIONAL_SPEC.md), [the design standard](docs/CENTURIAN_DESIGN_STANDARD.md) and [the regression register](docs/CENTURIAN_REGRESSION_REGISTER.md) before altering product behaviour. These documents implement the Centurian portion of the Project Bridge master brief. Record gaps in the contract and in the PR.

- Branch from the verified current release baseline. Reuse the connected Next UI, existing canonical tasks, workspace and permissions contracts. Preserve legacy routes and rollback artifacts as required by the release plan.
- Preserve previously approved capabilities. A later issue supplements the functional specification. A removal or incompatible behaviour change requires explicit product-owner approval through the principal Project Bridge conversation.
- Run browser and database regression suites. For release claims, repeat the linked scenarios against isolated authenticated staging, record build SHA, permissions and evidence, and request independent review through the owner’s established channel. Fixture and synthetic evidence must be labelled.
- Consolidate the preview, screenshots, impact, known failures and next decisions in one review PR. Do not treat successful compilation, a demo, review comments or a platform credential as release approval.
- Keep changes additive where feasible. Never broaden RLS to make the UI pass. Keep credentials and confidential example data outside tests and public artifacts. Never write against a live database during a test.
- Do not merge, deploy, alter live infrastructure, enable release automation or run live migrations without the explicit owner decision for that release. Honour platform security approvals independently.
