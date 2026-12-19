# Pass the Light

Christmas is closer than you think. When the people you love are in different cities, you cannot always be together to light the tree.

**Different places. Same Christmas.**

[Open Pass the Light](https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/) · [Try the guided demo](https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/demo) · [Deployment checks](docs/reports/P9.md)

<p align="center">
  <img src="docs/screens/home.jpg" width="29%" alt="A golden star above a snowy village" />
  <img src="docs/screens/celebration.jpg" width="29%" alt="Two ornaments on the illuminated Christmas tree" />
  <img src="docs/screens/memory.jpg" width="29%" alt="Mira’s ornament with a photograph, written wish and voice player" />
</p>

## How it works

1. Start a journey and invite up to seven people by link, QR or code. The host begins after someone joins.
2. Choose a recipient or Anyone. Personalize the ornament with a color, a wish of up to 140 characters and an optional photo. Record up to 30 seconds of audio or pass silently.
3. Flick the star or use Throw. On the receiving phone, hold, swipe or press Catch. Every first catch adds a new ornament.
4. Open Our tree. Once everyone has held the star and it has landed, the host can start an eight-second countdown. Tap an ornament to revisit its memory.

### Use your hand

Choose a recipient and select **Use camera** on HTTPS or localhost. Hold an open palm in view until the star follows it. Sweep quickly to send. On the receiving device, hold an open palm still to catch. You can switch back to touch or use the buttons. The disconnected development route `/lab` also supports camera throws.

Camera mode loads the MediaPipe runtime from the site and a hand model from Google Storage when requested. The browser runs inference locally. The app does not send camera frames or landmarks to the server. It sends the same edge and spin as a touch throw. Stop camera or switch tabs to end capture. Optional voice notes and selected photos are separate uploads.

### Follow the light

Open **Globe** to rotate the Earth by dragging or using the arrow keys. Step through the completed passes, replay an arc and compare distances. Locations come from chosen cities. No device location is requested.

### Celebrate later

Once everyone has held the star and it has landed, the host can light the tree immediately or choose **Schedule for later**. Select a local time at least three minutes ahead and more than a minute before the circle expires. Check the displayed time and zone before confirming. The decision is final and closes invitations, handoffs and edits. Each guest sees the time in their own zone. Keep the circle open or return to it before that time. The reminder updates connected sessions and does not send push notifications.

### Take the film home

After the lights come on, open **Christmas keepsake**. The host should ask everyone first, confirm their agreement, then select **Create our film**. The film includes names, selected cities, written wishes, the saved photo and voice on each ornament, and the path of the star. It uses no live camera footage. On journeys longer than 14 passes the film groups repeated trips into the trail while keeping first arrivals and the last handoff.

Return on the same device to watch or download the 720p MP4 while the circle is active. Download it before the circle expires seven days after creation. Anyone with a signed link can use it for 15 minutes. A downloaded copy can be kept or shared independently. Keep it private.

The renderer is started on demand. AWS Step Functions calls a dedicated Lambda that draws the scenes, synthesizes a stereo score and uses FFmpeg to encode the private S3 object. See [Part 4](docs/reports/P8.md) and the [architecture notes](docs/ARCHITECTURE.md).

### Try it solo

On a connected deployment choose Experience a demo. Enter your name and city, then throw to Amma. Three labeled simulated friends catch, leave wishes and pass the star using the real API. Keep this tab open. Pair phone shows a QR for another participant. The simulated participants use real AWS resources. Demo credentials stay in memory and session storage in the originating tab.

See the [short writeup and recording script](docs/WALKTHROUGH.md).

The Winter Hacks deployment runs in AWS Asia Pacific (Mumbai). Use a separate browser profile or another device to join your own circle as a second guest.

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

The infrastructure build and deployment automatically prepare the Linux film layer. First use needs access to the npm registry and files.pythonhosted.org. The verified archives are cached in services/api/dist/cache.

Run `npm run doctor` with an authenticated AWS CLI profile to check STS identity and CDK support. Set AWS_PROFILE to select a named profile. The default region is ap-south-1.

## Deployment checks

Use an authenticated deployment profile with AWS_REGION set to ap-south-1. Confirm the target account and review changes before deploying. AWS usage may incur charges.

- Run `npm run deploy:dev` on a bootstrapped account for a development deployment. Run `npm run pull-config` then `npm run smoke` to check a signed event and reject browser publishing.
- Run `npm run deploy` to turn off debug publishing. Refresh the config, then run `npm run smoke -- --production` to verify subscriptions, debug isolation and browser publish denial.
- Keep config.json out of version control. Rotate the browser key before its 90-day expiry.

Run `npm run race-test` with a refreshed config and permission to query the deployed ptl-main table. It creates an expiring test circle, races 25 calls across four catchers and checks one history entry.

City search uses [GeoNames cities15000](https://download.geonames.org/export/dump/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with rounded coordinates and normalized names. Run `node scripts/build-cities.mjs` to rebuild.

## AI tools used

See [AI tools](docs/AI_TOOLS.md) and [third-party credits](CREDITS.md).

## Limitations

The local preview includes the winter homepage and invitation forms. Circle connections are disabled by default in development. The lobby requires a connected session. Try the interactive star at `/lab` in development. Handoffs and optional voice wishes require a connected circle. Preview the lighting locally at `/lab/tree`. The preview uses decorative ornaments. The guided demo requires AWS. See the [Part 2 report](docs/reports/P6.md) and [combined testing plan](docs/TESTING.md). Treat invitation codes as private. Anyone with the code can listen to circle events, including names, cities and written wishes. Signed media links require an authenticated snapshot and expire after an hour. See the [P2 report](docs/reports/P2.md) and [cleanup checklist](docs/CLEANUP.md).
