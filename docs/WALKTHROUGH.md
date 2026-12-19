# Different places. Same Christmas.

## Short project writeup

A family spread across cities can share a group call and still miss the moment when everyone gathers around the same tree. Pass the Light gives each person a turn in that moment.

The host shares an invitation. A friend flicks a star off one phone and another catches it on theirs. Each holder gets a glass ornament. They can leave it simple or add a wish, voice note and photo. When everyone has held the star, the host brings the group together for a countdown. Afterwards, opening each ornament brings back the voice or memory that came with it.

The browser renders the star with Three.js and synthesizes the sounds with Web Audio. API Gateway and Lambda handle each pass. DynamoDB transactions decide who caught the star and preserve the path it took. AppSync Events notify the circle of each handoff and distribute a single lighting time. Photos and recordings stay in a private S3 bucket. A guided mode lets one visitor try the same flow with three labeled simulated participants and invite another phone by QR.

When the last person has held the star, the host can light the tree right away or schedule it with EventBridge Scheduler. Each screen uses the same target time. With the group’s permission, Step Functions starts a Lambda renderer that combines the route, ornaments, voices and an original score in a downloadable MP4.

[Try the guided demo](https://unewmfe0xa.execute-api.ap-south-1.amazonaws.com/demo). Choose a name and city, pass to Amma and keep the tab open. Catch the returning star and choose **Tree ready**.

Claude helped draft the specification. OpenAI Codex helped implement, test and deploy the project. See [AI tools](AI_TOOLS.md) and [credits](../CREDITS.md).

## Optional two-phone recording plan · 2 minutes 40 seconds

For a separate physical-device recording, check both phones first. Use consenting participants, disposable circles and a staged photograph. Crop out QR codes, invitation links, tokens, signed media addresses and AWS account details. Keep the two-screen handoff and final countdown in continuous shots.

| Time      | Picture                                                                                                                                  | Suggested narration                                                                                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–12 s    | Two rooms and two phones, then the winter sky                                                                                            | “We can send a Christmas message across the world. But how do we hang something on the same tree?”                                                                         |
| 12–28 s   | Host creates a circle. Second phone joins.                                                                                               | “I invite my family with one link. Everyone gets a turn with the same star.”                                                                                               |
| 28–51 s   | Pick an ornament color, add a short wish and photo, record and attach a voice note                                                       | “I’m sending this little piece of home. I could also pass the star without recording anything.”                                                                            |
| 51–73 s   | Show both phones. Flick, catch and play the wish. Leave room for the original voice.                                                     | “Watch the right edge of my phone and the left edge of hers.”                                                                                                              |
| 73–99 s   | Open the actual diagnostics overlay. Show a silent return. Cut to a redacted AWS view of the deployed services and transaction evidence. | “Lambda checks each pass. A DynamoDB transaction decides who catches it. AppSync sends the new version to the circle. Our photo and recording live in private S3 storage.” |
| 99–116 s  | Show the labeled guided simulation briefly. Return to the real group.                                                                    | “You can also try it on your own. Three simulated friends take their turns through the same API.”                                                                          |
| 116–141 s | Show the last catch, the host starting the countdown and all devices lighting together. Let the music play.                              | “Everyone’s here. Let’s light the tree.”                                                                                                                                   |
| 141–160 s | Open two ornaments and linger on the tree                                                                                                | “Every ornament belongs to someone who held the light. Different places. Same Christmas.”                                                                                  |

This is a script. Capture the actual service activity and timings in the recording session.
