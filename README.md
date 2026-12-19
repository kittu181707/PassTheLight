# Pass the Light

Christmas is closer than you think. When the people you love are in different cities, you cannot always be together to light the tree.

**Different places. Same Christmas.**

## How it works

The planned experience lets one person flick a star off their screen and another catch it with an optional voice wish. Each person gets an ornament. The host can bring the group together for a synchronized tree lighting.

P0 provides the development foundation. The browser currently shows the title only.

## AWS architecture

The proposed [technical specification](SPEC.md) uses DynamoDB for ownership, Lambda for transfers and AppSync Events for live updates. The CDK stack is empty at P0.

## Run it

Use Node 24 LTS and npm from the repository root.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Use `npm run dev:https` on a trusted local network for HTTPS testing with a self-signed certificate.

Run `npm run typecheck`, `npm test`, `npm run lint` and `npm run build` for local verification. Build bundles the API, synthesizes CDK locally and compiles the web placeholder. It does not deploy.

Run `npm run doctor` with an authenticated AWS CLI profile to check STS identity and CDK support. Set AWS_PROFILE to select a named profile. The default region is ap-south-1.

## AI tools used

See [AI tools](docs/AI_TOOLS.md) and [third-party credits](CREDITS.md).

## Limitations

Deployment, live synchronization and device interactions are future milestones. Deployment and integration scripts exit with a milestone message until implemented. See the [P0 report](docs/reports/P0.md).
