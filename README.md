<h1 align="center">Pass the Light</h1>

<p align="center">
  <strong>Different places. Same Christmas.</strong><br>
  Pass one star between phones, light a tree together and take home a film of the journey.
</p>

<p align="center">
  <a href="https://youtu.be/K0COwA12yK4"><strong>Watch the demo · 2:56</strong></a> &nbsp; · &nbsp;
  <a href="https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/"><strong>Open the live app</strong></a> &nbsp; · &nbsp;
  <a href="https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/demo"><strong>Try it solo</strong></a> &nbsp; · &nbsp;
  <a href="#aws-architecture"><strong>AWS architecture</strong></a>
</p>

[![Seven people in seven cities have lit the same Christmas tree. Watch the Pass the Light demo on YouTube.](docs/pass-the-light.jpg)](https://youtu.be/K0COwA12yK4)

<p align="center"><em>Seven people. Seven cities. One Christmas tree.</em> &nbsp; · &nbsp; Winter Hacks 2026 with WeMakeDevs and AWS Builder Center</p>

## When getting home takes three flights, two trains and a miracle

You're away at college. Your sister's abroad. Mom keeps sending pictures of the Christmas tree back home.

**You love getting those pictures. You just wish you were in one of them.**

In Pass the Light, everyone gets a turn decorating the same tree. In the demo, I leave a wish from Bengaluru asking Mom to save me a slice of Christmas cake. Sis catches the star in London, then [flicks it from her phone to Mom's in Delhi](https://youtu.be/K0COwA12yK4?t=65). After we light the tree, I open Mom's ornament and find her reply.

| [My message · 0:58](https://youtu.be/K0COwA12yK4?t=58) | [Mom's ornament · 2:07](https://youtu.be/K0COwA12yK4?t=127) |
| --- | --- |
| ![The Add a memory form with the wish “Mom, save me a slice of Christmas cake!”](docs/demo/wish.jpg) | ![Mom's ornament in Delhi reads “First slice is yours. Come home soon.”](docs/demo/reply.jpg) |

## Try a handoff

**On your own** — [Open the guided demo with AWS diagnostics](https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/demo?aws=1). Enter a name and city, then choose **Enter the demo**. You'll start with the star. Select **Amma** and flick the star or tap **Throw**. Keep the tab open while Amma, Priya and Arjun take their turns. These three guests are simulated by [the host's browser](web/src/useCast.ts) and use the same deployed API as human participants.

**With family or friends** — [Start a journey](https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/) and invite up to 19 others by QR code, link or invitation code. Once someone joins, the host can choose **Begin the journey**. Every holder gets an ornament. A photo, a message and a voice wish of up to 30 seconds are optional. Once everyone has held the star and the last catch lands, the host can choose **Light the tree**.

> [!NOTE]
> Lighting the tree automatically starts a billable film render on AWS, including in the guided demo. You can explore the handoff and diagnostics without lighting the tree.

## AWS architecture

**How do you make a star on seven screens behave like one object?** DynamoDB decides who owns it. AppSync Events tells the circle what changed. A phone that misses a message can recover from the saved state.

The [AWS CDK stack](infra/lib/ptl-stack.ts) runs in **Mumbai (`ap-south-1`)**. API Gateway routes HTTPS requests to a Node.js 24 Lambda that serves the React app from a private S3 bucket and handles circle actions. Photos, voice wishes and films travel directly between the browser and a separate media bucket using signed requests.

```mermaid
flowchart TB
    Web(["Browser · React + Three.js"]) -->|HTTPS| Gateway["API Gateway"]
    Gateway --> API["API Lambda"]
    API -->|Transaction| DB[("DynamoDB")]
    API -->|After commit| Events["AppSync Events"]
    Events -->|WebSocket| Web
    API -->|Site files| Site[("Private S3 site")]
    API -->|Start film| Flow["Step Functions"]
    Flow --> Render["Film Lambda"]
    Render -->|History and status| DB
    Render -->|Film status| Events
    Render -->|Memories and film| Media[("Private S3 media")]
    Web <-->|Signed requests| Media
    classDef client fill:#102642,stroke:#5e8db6,color:#ffffff
    classDef compute fill:#fff0cd,stroke:#cb8620,color:#613b00
    classDef data fill:#e5f1ff,stroke:#5084b6,color:#143967
    classDef events fill:#d8f6ec,stroke:#298572,color:#105244
    class Web client
    class API,Render compute
    class DB,Site,Media data
    class Events,Flow,Gateway events
```

[API routes](services/api/src/routes/circles.ts) · [Shared request and event schemas](shared/src/protocol.ts) · [Architecture decisions](docs/ARCHITECTURE.md)

### 1. One throw, one winner

The host starts with the star at version 1. Each accepted throw, catch or recall advances its version. The circle also has a separate revision so a concurrent join or memory update cannot silently overwrite another change.

| [Two taps on one phone · 1:09](https://youtu.be/K0COwA12yK4?t=69) | [Four people racing to catch · 1:18](https://youtu.be/K0COwA12yK4?t=78) |
| --- | --- |
| ![A throw travels from Sis through API Gateway and Lambda to DynamoDB. The second tap cannot start a second flight.](docs/demo/throw.jpg) | ![The deployed test recorded 18 conflicts, 6 safe retries and 1 winning catch.](docs/demo/race.jpg) |

- **Throw.** Lambda checks that the sender holds the star. A [conditional DynamoDB transaction](services/api/src/lib/db.ts) changes `held` to `in_flight`, recording the transfer ID, recipient and exit edge. The [incoming animation](web/src/StarStage.tsx) starts on the opposite edge of the next screen. A second tap cannot reuse the old version.
- **Catch.** The transaction checks the flight ID, version and recipient. For a throw to **Anyone**, any participant except the sender can win. Ownership, the history entry and a first-time holder's ornament commit together.
- **Retry.** If the winner still holds the star and retries the same transfer, the API returns `alreadyCaught: true`. A competing catcher gets HTTP 409. If a recipient goes offline, the sender or host can recall the flight.

In the [deployed race test](scripts/race-test.ts) shown above, **25 requests produced one handoff**. Six repeats came from the winner and 18 requests conflicted. The test checked the star version and read DynamoDB to verify that the transfer appeared exactly once in the journey.

### 2. Keeping every screen in sync

[![The AWS diagnostics panel shows star.thrown v4, star.caught v5 and Mom as owner. The participant list shows three of seven people have held the star.](docs/demo/diagnostics.jpg)](https://youtu.be/K0COwA12yK4?t=99)

*At [1:39](https://youtu.be/K0COwA12yK4?t=99), the left panel shows `star.thrown v4` followed by `star.caught v5`. The right panel shows Mom holding the star. Hold the Pass the Light logo to toggle diagnostics.*

Lambda publishes committed changes to the circle's AppSync channel using IAM. Browsers subscribe over WebSocket. The [client](web/src/lib/realtime/reconcile.ts) ignores old versions and fetches a fresh snapshot on a version gap. It also [refreshes after reconnecting](web/src/lib/realtime/circle.ts).

**One countdown across devices.** If someone joins late, the tree waits for them to get a turn. When the host lights the tree, the [server](services/api/src/domain/circle.ts) sets one deadline four seconds ahead. Each phone [estimates its clock offset](web/src/lib/api.ts) by taking the median of up to five server time measurements and counts down to that deadline. [See the two phones light up together.](https://youtu.be/K0COwA12yK4?t=114)

### 3. From a shared tree to a private film

| [Replay the route · 2:12](https://youtu.be/K0COwA12yK4?t=132) | [Watch the keepsake · 2:37](https://youtu.be/K0COwA12yK4?t=157) |
| --- | --- |
| ![The 3D globe traces the first handoff from Bengaluru to London.](docs/demo/globe.jpg) | ![The private film viewer with playback, Download MP4 and social sharing controls.](docs/demo/film.jpg) |

The same catch history powers two views. In the browser, [Three.js](web/src/Globe.tsx) traces great-circle arcs between the cities people chose. On AWS, a separate renderer turns the route and ornaments into a downloadable film.

[![The keepsake pipeline shows Step Functions starting a job, Lambda drawing frames and mixing sound, FFmpeg encoding an MP4 and S3 storing the result.](docs/demo/render.jpg)](https://youtu.be/K0COwA12yK4?t=149)

1. **Reserve the film.** The lighting transaction reserves the first render attempt. [Step Functions](services/api/src/lib/film.ts) uses a unique name per attempt. If dispatch is interrupted, the API can safely retry the same attempt.
2. **Build the scenes.** After a five-second wait, a separate Lambda reads the journey and private media. The [storyboard](services/api/src/film/timeline.ts) gives each person one portrait, even if they caught the star several times.
3. **Render and deliver.** [Canvas and FFmpeg](services/api/src/film/render.ts) draw and encode a **720p, 24 fps MP4** with an [original score and voice excerpts](services/api/src/film/score.ts). Lambda saves the result to private S3 and publishes the status. Members can request fresh playback and download links.

*The demo combines real two-phone footage with a seven-person sample circle. The seven-person film was generated locally using the same rendering code.*

## Privacy and sharing

- **Keep the invite private.** Anyone with the circle code can subscribe to its events, including shared text. Media links require an authenticated request and stay out of event payloads. Anyone with a valid signed link can use it until it expires.
- **Choose what to share.** The app uses a city you select. It needs no GPS or camera access. Full voice notes stay on the tree. The film can include names, cities, photos, wishes and short voice excerpts.
- **Share the celebration.** The [WhatsApp and X buttons](web/src/Keepsake.tsx) share the circle title and app homepage. The invitation code and private MP4 link stay out of the post.
- **Save a copy.** Circles expire after seven days. S3 has a seven-day lifecycle rule for media. Film links expire after 15 minutes. Downloaded copies remain on your device.

## Run locally

Use Node.js 24 and npm from the repository root.

```sh
npm ci
npm run dev
```

Open the Vite URL and visit `/lab/layout#holding` to preview a handoff or `/lab/layout#lit` to explore the celebration. These local fixtures run without AWS credentials. Live circles and guided guests require a [deployed stack](docs/ARCHITECTURE.md#deploying-your-own-stack).

```sh
npm run typecheck
npm test
npm run lint
```

[Testing and live checks](docs/TESTING.md) · [Deployment guide](docs/ARCHITECTURE.md#deploying-your-own-stack) · [Credits and development tools](CREDITS.md) · [License](LICENSE)
