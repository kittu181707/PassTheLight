# Pass the Light

Christmas is closer than you think. When the people you love are in different cities, you cannot always be together to light the tree.

**Different places. Same Christmas.**

## How it works

The planned experience lets one person flick a star off their screen and another catch it with an optional voice wish. Each person gets an ornament. The host can bring the group together for a synchronized tree lighting.

The P2 backend is live in Mumbai. The deployed page still shows the title. The P3 frontend is available locally.

## AWS architecture

The [backend](SPEC.md) uses DynamoDB for ownership, Lambda for transfers and AppSync Events for live updates. The [deployment notes](docs/ARCHITECTURE.md) explain the HTTPS fallback and the two realtime clients.

## Run it

Use Node 24 LTS and npm from the repository root.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Use `npm run dev:https` on a trusted local network for HTTPS testing with a self-signed certificate.

Run `npm run typecheck`, `npm test`, `npm run lint` and `npm run build` for local verification. Build bundles the API, synthesizes CDK locally and compiles the web placeholder. It does not deploy.

Run `npm run doctor` with an authenticated AWS CLI profile to check STS identity and CDK support. Set AWS_PROFILE to select a named profile. The default region is ap-south-1.

## Deployment checks

Use an authenticated deployment profile with AWS_REGION set to ap-south-1. Confirm the target account and review changes before deploying. AWS usage may incur charges.

- Run `npm run deploy:dev` on a bootstrapped account for a development deployment. Run `npm run pull-config` then `npm run smoke` to check a signed event and reject browser publishing.
- Run `npm run deploy` to turn off debug publishing. Refresh the config, then run `npm run smoke -- --production` to verify subscriptions, debug isolation and browser publish denial.
- Keep config.json out of version control. Rotate the browser key before its 90-day expiry.

Run `npm run race-test` with a refreshed config and permission to query the deployed ptl-main table. It creates an expiring test circle, races 25 calls across four catchers and checks one history entry.

## AI tools used

See [AI tools](docs/AI_TOOLS.md) and [third-party credits](CREDITS.md).

## Limitations

The local preview includes the winter homepage and invitation forms. Circle connections are disabled by default in development. The lobby requires a connected session. The interactive star and guided demo are planned. See the [P3 report](docs/reports/P3.md) and [combined testing plan](docs/TESTING.md). Treat invitation codes as private. Anyone with the code can listen to circle events, including names, cities and written wishes. Signed media links require an authenticated snapshot and expire after an hour. See the [P2 report](docs/reports/P2.md) and [cleanup checklist](docs/CLEANUP.md).
