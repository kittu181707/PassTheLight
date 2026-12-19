# Pass the Light

Read SPEC.md before editing. Stay within the current milestone. Report conflicts and place ideas outside scope under Questions. Stop and report the exact error if credentials, permissions or quotas block you for over 15 minutes. Redact sensitive values.

Use small working commits with meaningful past-tense messages. Never force-push or rewrite history. Never commit secrets, local configuration such as web/public/config.json, or cdk.out. Get explicit human approval before destructive AWS operations, including deleting stacks or buckets.

Record each third-party addition and its license in CREDITS.md. Keep docs/AI_TOOLS.md current. Run npm run typecheck, npm test and npm run lint before reporting.

Commit a report for each prompt at docs/reports/Pn.md using the prompt number. Include the following sections.

1. Work completed
2. Files changed
3. Commands and results
4. Acceptance checklist with PASS, FAIL or NOT-TESTED and evidence
5. Deviations from SPEC and reasons
6. Risks and uncertainties
7. Questions for the human
