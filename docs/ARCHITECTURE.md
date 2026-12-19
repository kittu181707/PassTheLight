# Architecture decisions

- P0 shares TypeScript and Zod contracts directly between Vite and the Lambda bundle. The API returns a health stub. The stack is empty.
- The planned device path is browser → HTTP API → Lambda → DynamoDB. After a successful write, Lambda publishes to AppSync Events. Browsers subscribe and reconcile from snapshots. See [SPEC.md](../SPEC.md).
- A transfer carries the exit edge and optional wish reference. A participant’s ornament survives subsequent silent throws. Private object keys stay out of events.
- Region selection and deployment remain unverified until P1.
