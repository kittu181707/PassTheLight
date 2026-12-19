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
