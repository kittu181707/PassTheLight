# Architecture decisions

## Mumbai deployment

The PassTheLightApp stack uses ap-south-1. CDK defines the infrastructure directly so the browser only needs Amplify for events. The client fetches config.json at runtime. The API key is intentionally visible to browsers and restricted to connecting and subscribing. Never include participant secrets or private media URLs in events.

```text
Browser ── HTTPS ── API Gateway ── Lambda ── private S3 site
                                     ├── AppSync Events ── WebSocket ── browsers
                                     ├── DynamoDB
                                     └── private S3 media
```

Lambda signs publications with its IAM role. Only development deployments expose POST /debug/publish. It accepts no user-controlled channel or content and emits a random ping to /circle/DEBUGROOM. Use a production deployment between development sessions to disable it.

## Site delivery

API Gateway and Lambda serve the small built files over HTTPS. S3 remains private. This shares API request limits and incurs Lambda work on page loads. Hashed assets are cacheable. The index and config are not cached. Use direct signed S3 transfers for participant media.

The CDK context flag `-c cloudfront=true` selects a CloudFront distribution with an origin access control. Review cdk diff first. This option has not been verified live. Keep the same hosting flag on future deployments.

## Circle consistency

Each mutation checks the circle revision in a DynamoDB transaction. A catch also checks the flight ID, recipient and star version, writes history and updates the first-time holder’s ornament before publishing. Reads skip history and confirm the revision after the query. The receiving client must reconcile from the snapshot on reconnect. A silent throw carries no previous wish. A participant's first turn creates one ornament regardless of recording permission.

The subscription handler rejects wildcard channel paths. Circle codes are still sensitive. The client should retry transient catch failures with the same transfer ID and reconcile from a snapshot.

The host commits startedAt once. AppSync broadcasts the same start immediately and again after 180 ms. Clients apply the first start without waiting for any pending snapshot and ignore duplicate notices. The host can also use the authenticated Begin response. Visible waiting guests check the snapshot every 650–800 ms in small rooms, scaling up to 2.4–2.55 seconds at capacity to limit traffic. The normal ten-second safety refresh resumes on start. Joining clears readyAt even during play. The room cap is 20. Older rows with a limit of eight remain readable. Active legacy circles use creation time as a fallback start.

## Place search

Opening the picker starts a single download of the Vite-hashed `cities.bin` containing GeoNames cities1000 (172,450 places, 1,890,657 gzip bytes). Static assets are immutable for one year. The API bundle excludes the full dataset and index. Queries stay in the browser.

A worker inflates the file and decodes country and admin1 runs, UTF-8 names, four-decimal coordinates and population byte planes. It builds population-ordered prefix and character-pair lists once. After an 80 ms debounce it returns up to eight results, using the least common query pair for secondary matches. Failed loads can be retried.

A missing place stores the typed name in `city.name`, sets `approximate` to true and saves the nearby place name in `nearest`. Region, country and coordinates come from that selection. Existing locations omit both optional fields. Shared schemas enforce lengths and coordinate bounds and reject control characters and angle brackets without consulting the dataset.

## Shared scene and lighting

A single viewport contains a centered fir, a transparent WebGL star and the controls. Each first catch creates an ornament in the participant's color. Its creation time determines its slot. The browser computes the star anchor and tree tip from the same dimensions.

The host sends an empty lighting request. The API requires a held star and a saved readiness timestamp. DynamoDB guards the revision, host and readiness. The server sets lightAt four seconds ahead. Each client uses the server clock offset and animation frames to display 3, 2 and 1.

The route view loads Three.js and a local night texture on demand. A perspective camera follows great-circle arcs on a sphere. Natural Earth land shapes and GeoNames population data provide the coastline and city lights. No map service is required.

## Private keepsake

The write that sets lightAt also reserves film attempt one. A deterministic Standard execution name deduplicates concurrent dispatch. The workflow waits five seconds, then renders the locked data using a 3,008 MB Lambda, bundled Linux FFmpeg and canvas. Only circle identifier, creation timestamp and attempt number enter Step Functions. The renderer conditionally records completion or failure and publishes a status notification. GET film checks a pending execution and can recover a missed dispatch using the same name. Failed attempts permit a host-only retry capped at three attempts total. Playback and download links expire after 15 minutes. No private links appear in notifications.

## Deploying your own stack

The infrastructure build and deployment automatically prepare the Linux film layer. First use needs access to the npm registry and files.pythonhosted.org. The verified archives are cached in services/api/dist/cache.

Run `npm run doctor` with an authenticated AWS CLI profile to check STS identity and CDK support. Set AWS_PROFILE to select a named profile. The default region is ap-south-1.

Use an authenticated deployment profile with AWS_REGION set to ap-south-1. Confirm the target account and review changes before deploying. AWS usage may incur charges.

- Run `npm run deploy:dev` on a bootstrapped account for a development deployment. Run `npm run pull-config` then `npm run smoke` to check a signed event and reject browser publishing.
- Run `npm run deploy` to turn off debug publishing. Refresh the config, then run `npm run smoke -- --production` to verify subscriptions, debug isolation and browser publish denial.
- Keep config.json out of version control. Rotate the browser key before its 90-day expiry.

For local development against that stack, run `npm run pull-config` and set `VITE_CONNECT_AWS=true` before starting Vite. Use `npm run dev:https` for microphone access on a trusted network. See [Testing](TESTING.md) for the connected race test.

## Rebuilding assets

Run `node scripts/build-cities.mjs` to regenerate the local city index, then `node scripts/build-earth-texture.mjs` with Chrome installed to regenerate the night globe. Both assets are checked in so ordinary builds work without regenerating them. Data attribution is in [Credits](../CREDITS.md).
