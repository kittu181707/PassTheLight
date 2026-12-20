# Pass the Light

**Different places. Same Christmas.** A shared tree for families and friends spending the holidays apart.

[Open the app](https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/) · [Try the guided demo](https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/demo) · [Explore the AWS architecture](docs/ARCHITECTURE.md)

Imagine flicking a star off your phone in Bengaluru and watching your mum catch it in Delhi. She leaves a voice wish and passes it on. Each person adds an ornament just by taking a turn. When everyone has held the star, the host starts a countdown and the tree lights up on every screen.

![Eight people in different cities have passed the star. Their ornaments glow beneath it on a snowy Christmas tree.](docs/pass-the-light.jpg)

*The shared celebration in a sample circle of eight. Built for Winter Hacks by WeMakeDevs and AWS Builder Center.*

## Try a handoff

**On your own** — Open the [guided demo with AWS diagnostics](https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/demo?aws=1). Choose your name and city, begin the journey and throw to **Amma**. Keep the tab open. Three simulated guests use the same API as real participants. Watch the owner, version and AppSync events change as the star travels. Hold the **Pass the Light** logo to toggle the panel.

**With family** — Start a circle and share the QR code, link or invitation code with up to 19 guests. No app install or camera required.

1. **Pass the star.** Pick a person or choose **Anyone**. Flick or tap **Throw**. The recipient can hold, swipe or tap **Catch**.
2. **Leave a memory.** Add a message, photo or voice wish of up to 30 seconds before passing. Every holder gets an ornament, even if they skip this step.
3. **Light the tree.** Once everyone has held the star and the last catch lands, the host can start the shared countdown.
4. **Follow the journey.** Replay the passes on a 3D globe, revisit the ornaments or download the circle’s 720p keepsake film.

> Lighting the tree starts a billable film render, including in the guided demo. To explore without rendering, stop before **Light the tree** or use the local preview below.

## How AWS keeps one star in play

What happens if two people catch the same star at the same time? The first valid catch changes ownership in DynamoDB. A retry from the winner returns the same result. Other attempts cannot take the star or add a second history entry.

In a [deployed race test](scripts/race-test.ts), four participants sent **25 catch requests**. One won, six were retries from the winner and 18 returned a conflict. DynamoDB contained **one handoff**.

```mermaid
flowchart LR
  Browser[Phones and laptops] -->|HTTPS| Gateway[API Gateway]
  Gateway --> API[Lambda]
  API -->|Conditional writes| DB[(DynamoDB)]
  API -->|Publish| Events[AppSync Events]
  Events -->|WebSocket| Browser
  API -->|Start film attempt| Workflow[Step Functions]
  Workflow --> Render[Lambda + FFmpeg]
  Render --> DB
  Render --> Events
  Render --> S3[(Private S3)]
  Browser <-->|Signed media links| S3
  API --> S3
```

| Moment | What happens on AWS |
| --- | --- |
| The star leaves a screen | API Gateway routes the throw to Lambda. DynamoDB checks the current owner and records the flight. |
| Someone catches it | A transaction updates ownership, history and the first-time holder’s ornament. AppSync Events broadcasts the result. Reconnecting clients fetch the latest snapshot. |
| Everyone counts down | Lambda checks host permissions and participation, then sets one deadline four seconds ahead. Each device uses its measured server clock offset. |
| The family takes home a film | Step Functions coordinates a named execution for each reserved attempt. A separate Lambda draws the journey, mixes the audio and encodes the MP4 with FFmpeg. S3 stores the result privately. |

[Read the design decisions](docs/ARCHITECTURE.md) · [Inspect the AWS CDK stack](infra/lib/ptl-stack.ts) · [See the handoff rules](services/api/src/domain/circle.ts)

## Run locally

Use Node.js 24 and npm from the repository root.

```sh
npm ci
npm run dev
```

Open the Vite URL and visit `/lab/layout#holding` for a sample handoff screen or `/lab/layout#lit` for the celebration. Development starts with AWS disconnected. Real handoffs and guided guests require a deployment.

| Directory | Contents |
| --- | --- |
| [web](web/src/) | React interface, Three.js scenes, audio, city search and realtime client |
| [services/api](services/api/src/) | Lambda handlers, circle rules, media access and film renderer |
| [shared](shared/src/) | Request and event schemas, shared types and tree geometry |
| [infra](infra/) | AWS CDK stack for Mumbai (`ap-south-1`) |
| [scripts](scripts/) | Asset generation, deployment helpers and verification |

See [testing](docs/TESTING.md) and [deployment](docs/ARCHITECTURE.md#deploying-your-own-stack) for commands and prerequisites.

## Privacy and sharing

Keep invitations private. Anyone with the code can subscribe to circle events. Circle members can see shared memories, and the film can include names, cities, photos, wishes and short voice excerpts. Full voice notes remain on the tree. Participants choose a city manually. The app does not collect device location or camera footage.

Signed film links expire after 15 minutes. Anyone with a valid link can use it. Downloaded copies can outlive the seven-day circle.

[Credits and data sources](CREDITS.md) · [License](LICENSE)
