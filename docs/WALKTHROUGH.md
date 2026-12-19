# Different places. Same Christmas.

## Short project writeup

A family spread across cities can share a group call and still miss the moment when everyone gathers around the same tree. Pass the Light gives each person a turn in that moment.

The host shares an invitation. A friend flicks a star off one phone and another catches it on theirs. Each holder gets a glass ornament. They can leave it simple or add a wish, voice note and photo. When everyone has held the star, the host brings the group together for a countdown. Afterwards, opening each ornament brings back the voice or memory that came with it.

The browser renders the star with Three.js and synthesizes the sounds with Web Audio. API Gateway and Lambda handle each pass. DynamoDB transactions decide who caught the star and preserve the path it took. AppSync Events notify the circle of each handoff and distribute a single lighting time. Photos and recordings stay in a private S3 bucket. A guided mode lets one visitor try the same flow with three labeled simulated participants and invite another phone by QR.

The shared tree shows who has held the star. A host can confirm early lighting or schedule a celebration through EventBridge Scheduler. When the tree lights, Step Functions starts a Lambda and FFmpeg workflow. The circle can explore the route while the private film renders.

Claude helped draft the specification. OpenAI Codex helped implement, test and deploy the project. See [AI tools](AI_TOOLS.md) and [credits](../CREDITS.md).

## Walkthrough script

Use only synthetic participants. Hide invitations, signed links, AWS identifiers and credentials.

| Time | Action and narration |
| --- | --- |
| 0–15 s | Open the lobby on three screens. “What if our family could light the same Christmas tree from different cities?” |
| 15–30 s | The host begins. The other screens show the tree immediately. “We all share one star.” |
| 30–65 s | Add a holiday wish. Flick to a friend. Let the jingle play, follow the star between names, catch and watch a glass ornament appear. |
| 65–85 s | Throw to Anyone. Show the AWS panel. “DynamoDB decides who caught it. AppSync sends that result to everyone.” |
| 85–105 s | The host lights the tree. Show 3, 2, 1 and the shared greeting. |
| 105–130 s | Open See our route. Watch the globe zoom between nearby cities, then out across continents. |
| 130–155 s | Open Our film. “While we explored, AWS turned our journey into a keepsake.” Show playback and download. End with “Different places. Same Christmas.” |
