# Pass the Light

Christmas is closer than you think. When the people you love are in different cities, you cannot always be together to light the tree.

**Different places. Same Christmas.**

## How it works

1. Start a journey and invite up to seven people by link, QR or code. The host begins after someone joins.
2. Choose a recipient or Anyone. Personalize the ornament with a color, a wish of up to 140 characters and an optional photo. Record up to 30 seconds of audio or pass silently.
3. Flick the star or use Throw. On the receiving phone, hold, swipe or press Catch. Every first catch adds a new ornament.
4. Open Our tree. Once everyone has held the star and it has landed, the host can start an eight-second countdown. Tap an ornament to revisit its memory.

### Try it solo

On a connected deployment choose Experience a demo. Enter your name and city, then throw to Amma. Three labeled simulated friends catch, leave wishes and pass the star using the real API. Keep this tab open. Pair phone shows a QR for another participant. The simulated participants use real AWS resources. Demo credentials stay in memory and session storage in the originating tab.

See the [short writeup and recording script](docs/WALKTHROUGH.md).

The P2 backend is live in Mumbai. The deployed page still shows the title. The frontend, handoffs, shared tree and guided demo are in source. The combined deployment and device checks are pending.

## AWS architecture

The [backend](SPEC.md) uses DynamoDB for ownership, Lambda for transfers and AppSync Events for live updates. The [deployment notes](docs/ARCHITECTURE.md) explain the HTTPS fallback and the two realtime clients.

## Run it

Use Node 24 LTS and npm from the repository root.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Use `npm run dev:https` on a trusted local network for HTTPS testing with a self-signed certificate.

Run `npm run typecheck`, `npm test`, `npm run lint` and `npm run build` for local verification. Build bundles the API, synthesizes CDK locally and compiles the web app. It does not deploy.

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

The local preview includes the winter homepage and invitation forms. Circle connections are disabled by default in development. The lobby requires a connected session. Try the interactive star at `/lab` in development. Handoffs and optional voice wishes require a connected circle. Preview the lighting locally at `/lab/tree`. The preview uses decorative ornaments. The guided demo requires AWS. See the [Part 2 report](docs/reports/P6.md) and [combined testing plan](docs/TESTING.md). Treat invitation codes as private. Anyone with the code can listen to circle events, including names, cities and written wishes. Signed media links require an authenticated snapshot and expire after an hour. See the [P2 report](docs/reports/P2.md) and [cleanup checklist](docs/CLEANUP.md).
