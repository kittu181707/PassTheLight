# Pass the Light

Christmas is closer than you think. When the people you love are in different cities, you cannot always be together to light the tree.

**Different places. Same Christmas.**

[Open Pass the Light](https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/) · [Try the guided demo](https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/demo) · [Deployment checks](docs/reports/P10.md)

## How it works

1. Invite up to 19 friends by QR, link or code. The host selects **Begin the journey**. Everyone leaves the lobby together. A late guest joins the current stage.
2. Watch the star travel between names. A check means someone has held it. Each holder gets an ornament and can add a wish, photo or up to 30 seconds of voice. Choose a person or Anyone. Flick or tap Throw. Hold, swipe or tap Catch. No camera is used.
3. When the star has landed, the host can light the tree, schedule a time after everyone has had a turn, or confirm **Light anyway** if a friend is away. Scheduling closes the circle. Allow up to one minute for the scheduled countdown to start. Everyone sees **3, 2, 1, Merry Christmas**.
4. **See our route** follows each pass on the globe. Pause, drag, replay or switch to overview. **Our film** shows progress, playback and download. Both are available to everyone.
5. To try it solo, use the guided demo, throw to Amma and leave the tab open. Three simulated friends pass the star back through the real API.

### Privacy and cost

Wishes, photos and voice notes you add are shown to everyone in this circle and are included in the circle's keepsake film. The film uses names, cities and brief voice excerpts. Full recordings remain on the tree. No camera footage or device location is collected. Keep the code private. Anyone with the code can subscribe to circle events. S3 objects are private. Anyone with a temporary signed link can use it until expiry. Film links last 15 minutes and downloads can outlive the seven-day circle.

Lighting automatically starts a billable render, including in guided demos. A host can retry a failed film up to two times. Download the 720p MP4 before the circle expires.

## AWS architecture

```mermaid
flowchart LR
  Browser -->|HTTPS| Gateway[API Gateway] --> API[Lambda]
  API --> DB[DynamoDB]
  API --> Events[AppSync Events] --> Browser
  API --> Scheduler[EventBridge Scheduler] --> API
  API --> Workflow[Step Functions] --> Render[Lambda + FFmpeg]
  Render --> DB
  Render --> Events
  Render --> Bucket[Private S3]
  API --> Bucket
  Browser <-->|Signed media links| Bucket
```

| Service | Role |
| --- | --- |
| API Gateway and Lambda | Serve the HTTPS site and validate authenticated actions. |
| DynamoDB | Guard ownership, membership and lighting with conditional transactions. |
| AppSync Events | Deliver changes to subscribed browsers. |
| S3 | Store assets, photos, audio and films privately and support signed media links. |
| EventBridge Scheduler | Trigger a future lighting for the host. |
| Step Functions | Start a uniquely named workflow for each reserved film attempt. |
| Lambda and FFmpeg | Draw the route and memories, mix the score and encode the MP4. |

Read the [walkthrough](docs/WALKTHROUGH.md), [architecture](docs/ARCHITECTURE.md) and [verification report](docs/reports/P10.md).

## Run it

Use Node 24 LTS and npm from the repository root.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Use `npm run dev:https` on a trusted local network for HTTPS testing with a self-signed certificate.

Run `npm run check:layout` with installed Chrome, then `npm run typecheck`, `npm test`, `npm run lint` and `npm run build` for local verification. Build bundles the API, synthesizes CDK locally and compiles the web app. It does not deploy.

The infrastructure build and deployment automatically prepare the Linux film layer. First use needs access to the npm registry and files.pythonhosted.org. The verified archives are cached in services/api/dist/cache.

Run `npm run doctor` with an authenticated AWS CLI profile to check STS identity and CDK support. Set AWS_PROFILE to select a named profile. The default region is ap-south-1.

## Deployment checks

Use an authenticated deployment profile with AWS_REGION set to ap-south-1. Confirm the target account and review changes before deploying. AWS usage may incur charges.

- Run `npm run deploy:dev` on a bootstrapped account for a development deployment. Run `npm run pull-config` then `npm run smoke` to check a signed event and reject browser publishing.
- Run `npm run deploy` to turn off debug publishing. Refresh the config, then run `npm run smoke -- --production` to verify subscriptions, debug isolation and browser publish denial.
- Keep config.json out of version control. Rotate the browser key before its 90-day expiry.

Run `npm run race-test` with a refreshed config and permission to query the deployed ptl-main table. It creates an expiring test circle, races 25 calls across four catchers and checks one history entry before expanding the circle to 20.

City search uses [GeoNames cities1000](https://download.geonames.org/export/dump/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with rounded coordinates and normalized names. Opening the picker downloads `web/src/cities.bin` (172,450 places, 1,890,657 gzip bytes). Search by city, region or country. If your town is missing, type its name and choose a nearby place for the globe. Never enter a home address. Run `node scripts/build-cities.mjs` to rebuild.

## AI tools used

See [AI tools](docs/AI_TOOLS.md) and [third-party credits](CREDITS.md).

## Limitations

The local preview includes the winter homepage and invitation forms. Circle connections are disabled by default in development. The lobby requires a connected session. Try the interactive star at `/lab` in development. Handoffs and optional voice wishes require a connected circle. Preview the lighting locally at `/lab/tree`. The preview uses decorative ornaments. The guided demo requires AWS. See the [Part 2 report](docs/reports/P6.md) and [combined testing plan](docs/TESTING.md). Treat invitation codes as private. Anyone with the code can listen to circle events, including names, cities and written wishes. Signed ornament media links require an authenticated snapshot and expire after an hour. Film links expire after 15 minutes. See the [P2 report](docs/reports/P2.md) and [cleanup checklist](docs/CLEANUP.md).
