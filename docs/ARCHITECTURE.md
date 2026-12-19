# Architecture decisions

## Mumbai deployment

The PassTheLightApp stack uses ap-south-1. CDK defines the infrastructure directly so the browser only needs Amplify for events. The client fetches config.json at runtime. The API key is intentionally visible to browsers and restricted to connecting and subscribing. Never include participant secrets or private media URLs in events.

```text
Browser ── HTTPS ── API Gateway ── Lambda ── private S3 site
                                     ├── AppSync Events ── WebSocket ── browsers
                                     ├── DynamoDB
                                     └── private S3 media
```

Lambda signs publications with its IAM role. Only development deployments expose POST /debug/publish. It accepts no user-controlled channel or content and emits a random ping to /circle/DEBUGROOM. Remove the route at P12. Use a production deployment between development sessions to disable it.

## Site delivery

The original stack failed when CloudFront returned HTTP 403 requiring account verification. API Gateway and Lambda now serve the small built files over HTTPS. S3 remains private. This shares API request limits and incurs Lambda work on page loads. Hashed assets are cacheable. The index and config are not cached. Use direct signed S3 transfers for participant media.

After AWS Support verifies the account, the CDK context flag `-c cloudfront=true` selects a CloudFront distribution with an origin access control. Review cdk diff first. This option has not been verified live. Keep the same hosting flag on future deployments.

## Circle consistency

Each mutation checks the circle revision in a DynamoDB transaction. A catch also checks the flight ID, recipient and star version, writes history and updates the first-time holder’s ornament before publishing. Reads skip history and confirm the revision after the query. The receiving client must reconcile from the snapshot on reconnect. A silent throw carries no previous wish. A participant's first turn creates one ornament regardless of recording permission.

The subscription handler rejects wildcard channel paths. Circle codes are still sensitive. The client should retry transient catch failures with the same transfer ID and reconcile from a snapshot. The account has ten concurrent Lambda executions in Mumbai.

## Scheduled lighting

The host confirms a UTC instant through the existing authenticated light endpoint. The service checks host identity, readiness, flight state and expiry. For future times it creates a one-time EventBridge Scheduler invocation 90 seconds before the target, then conditionally commits the frozen circle and absolute lighting time. A failed scheduler request leaves the circle open. A losing transaction may leave a redundant one-time reminder, which checks the committed time before publishing and is automatically deleted after invocation.

The invocation role is scoped to the lighting group and API Lambda. The API can create prefixed schedules in that group and pass that role to Scheduler. The browser has no scheduling credentials. The Lambda checks the saved time and repeats the same countdown event. Clients use the committed target, corrected by the estimated server clock offset. [EventBridge schedule precision](https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html) is one minute, so delivery time cannot drive the final frame.

## Private keepsake

GET /circles/{code}/film authenticates a circle member. POST /circles/{code}/render also requires the host, confirmed agreement and a committed lighting time in the past. The API checks up to three deterministic Standard workflow execution names based on circle code, creation timestamp and attempt number. Concurrent requests use the same name and input. Only a failed execution permits another attempt. No token, raw wish, photo or signed URL is put in workflow input.

A dedicated x86-64 Lambda with 6144 MB memory, 1536 MB temporary storage and a six-minute timeout reads the frozen circle and its ordered history. The renderer reads only participant media in the circle, decodes bounded JPEG and audio inputs, draws 24 frames per second and streams raw RGBA to FFmpeg with the stereo score. Music recedes during speech. The renderer writes a single fast-start MP4 under reels/ and removes its temporary working directory. The workflow has a seven-minute timeout.

The bucket remains private. The API signs playback and attachment requests separately for 15 minutes only after success. Clients can request new links until circle expiry. The bucket lifecycle applies to films. The host controls when billable rendering begins.

The infra workspace prebuild and predeploy scripts assemble the layer under services/api/dist. The layer contains the native Linux canvas binding, FFmpeg and typefaces, independent of the computer used to deploy. The main API and the browser do not load the encoder.
