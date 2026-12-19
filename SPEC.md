# PASS THE LIGHT — Technical Spec (v1.2)

Tagline: **Different places. Same Christmas.**
Event notes below were supplied during planning. Check official dates and rules before submission.

Event: WeMakeDevs x AWS Builder Center **Winter Hacks** (online, India). Build window Dec 17 08:00 IST to the form closing at **midnight IST, Sun Dec 20 2026**. Judges see ONLY the repo, the writeup and a 3-minute YouTube video.

This file is the single source of truth. Every build prompt in PROMPTS_*.md points at sections here. If code and this file disagree, stop and report; do not silently pick one.

---

## 1. What we are building

A web app (no install) where friends and family in different cities pass one glowing Christmas star between their phones. The star physically leaves one screen and enters another. Every holder gets an ornament. The host starts the shared journey, then lights or schedules the tree after the star lands. Early lighting requires confirmation.

The hard engineering problem underneath: **make a digital object feel like there is only one of it in the world.** AWS is the referee: one owner at a time, enforced server-side, synchronized live, recoverable after disconnects.

### Judging criteria we are optimising for (from the event page)
1. Idea and impact (who it is for, why this season)
2. Built on AWS (the video must SHOW AWS, writeup mentions alone do not count)
3. Design and usability (would an outsider know what to do?)
4. Execution (it works; one working feature beats five half-finished)
5. Demo video (under 3 minutes, no live demo, judges see only the video)

### Hard rules (from the rules page)
- All application code is written during the event window. History must match event dates. No old projects. Do not rewrite or squash history in a way that hides dates.
- Third-party libraries, fonts, binaries are allowed but must be credited with licence in `CREDITS.md`.
- AI coding tools are allowed but must be listed in the writeup. Keep `docs/AI_TOOLS.md` updated.
- Deliverables: public repo, YouTube video (public or unlisted, must open signed-out), short writeup (problem, build, where AWS fits).

---

## 2. Scope layers and cut order

| Layer | Contents | Status if we stop here |
|---|---|---|
| **L1 Core** | Create/join circle, throw and catch star between devices (touch), optional voice wishes, single-owner guarantee on DynamoDB, live sync on AppSync Events, AWS panel overlay | Core verified |
| **L2 Ritual** | Written wishes, photos as ornaments, shared tree, synchronized 3-2-1 lighting, demo mode for judges, README, video | Strong entry |
| **L3 Wow** | Automatic journey globe, scheduled lighting (EventBridge Scheduler) | Contender |
| **L4 Keepsake** | Animated journey video rendered on AWS (Step Functions + Lambda + ffmpeg) | Bonus |

**Never cut:** throw/catch with ownership and optional voice, AWS panel, demo mode, README, video.
**Cut order if time runs out:** L4, then journey globe, then scheduled lighting.
**Code freeze:** Sunday 14:00 IST. After that only bug fixes, README, video, submission.

---

## 3. Architecture

```
 Phone / laptop browser (React + Vite + three.js, no install)
        |  HTTPS                                   |  WSS (subscribe only)
        v                                          v
 API Gateway + Lambda --> private S3 site           AppSync Events API  (namespace "circle")
        |                                          ^   publish (IAM, server only)
        v HTTPS                                    |
 API Gateway (HTTP API) ---> Lambda "api" ---------+
                                |   |
                                |   +--> S3 media bucket (presigned POST/GET)
                                v
                            DynamoDB (single table, on-demand, TTL)

 L3: EventBridge Scheduler --> Lambda "api" (scheduled lighting)
 L4: Step Functions --> Lambda "render" (ffmpeg layer) --> S3 reel
```

Clients **never publish** realtime events. Only the Lambda does, with IAM, after the database write succeeded. Clients subscribe with an API key to one channel per circle.

### AWS services and their real jobs

| Service | Job in this app |
|---|---|
| AppSync Events | Live fan-out of star/tree events to every device in a circle |
| DynamoDB | The authoritative star: owner, version, in-flight state, conditional writes |
| Lambda + API Gateway HTTP API | Validate and execute transfers, join, ornaments, lighting |
| S3 | Private voice notes, photos, (L4) reels; presigned uploads |
| API Gateway site delivery | HTTPS for the site and microphone |
| EventBridge Scheduler (L3) | Light the tree at a chosen future time across time zones |
| Step Functions (L4) | Orchestrate keepsake render |

Do NOT add services for decoration. No Fargate, no Cognito, no Bedrock in v1.

**Region:** prefer `ap-south-1` (Mumbai). First step of infra work is to confirm AppSync Events can be created there. If not, use `us-east-1` and record the decision in `docs/ARCHITECTURE.md`.

**Why plain CDK and not Amplify backend:** AWS docs now push a newer Amplify generation; to avoid version churn we use plain AWS CDK (documented, stable) for everything and use the `aws-amplify` JS package only as the AppSync Events client in the browser.

---

## 4. Repository layout

```
/
  AGENTS.md            rules for coding agents (created in P0)
  SPEC.md              this file
  README.md            problem-first, written for judges
  CREDITS.md           every third-party lib/font/binary + licence
  docs/
    ARCHITECTURE.md    decisions log + diagram
    AI_TOOLS.md        which AI tools were used for what
    reports/           agent reports, one file per prompt (P0.md ...)
  shared/              protocol types + zod schemas (used by api and web)
  services/api/        Lambda code: src/routes, src/domain, src/lib; tests
  infra/               AWS CDK app (TypeScript)
  web/                 Vite + React + TypeScript + Tailwind + three.js
  scripts/             smoke.ts, race-test.ts, pull-config.mjs, doctor.mjs
```

npm workspaces: `shared`, `services/api`, `infra`, `web`. TypeScript strict everywhere. Test runner: vitest. Lint/format: eslint + prettier. Lambda runtime: newest Node runtime offered by the installed CDK `Runtime` enum that is also an LTS (nodejs22.x or nodejs24.x). Bundle Lambdas with CDK `NodejsFunction` using a locally installed `esbuild` (so Docker is NOT required).

---

## 5. Data model (DynamoDB single table `ptl-main`)

Keys: `pk` (S), `sk` (S). On-demand billing. TTL attribute `ttl` (epoch seconds) = created + 7 days on every item.

| Item | pk | sk | Attributes |
|---|---|---|---|
| Circle | `C#{code}` | `META` | name, hostId, revision (internal optimistic lock), status (`gathering` or `lit`), createdAt, startedAt?, lightAt?, readyAt?, scheduledFor?, filmAttempt?, filmStatus?, maxParticipants (20, accepts legacy 8), isDemo |
| Participant | `C#{code}` | `P#{pid}` | name, city{name,region?,country,lat,lon,approximate?,nearest?}, color, isHost, isBot, tokenHash, contributed (bool), joinedAt |
| Star | `C#{code}` | `STAR` | ownerId, state (`held` or `in_flight`), version (number), fromId?, toId? (pid or `ANY`), transferId?, lastTransferId?, hop (number), edge?, spin?, hasVoice?, voiceKey?, thrownAt?, updatedAt |
| Ornament | `C#{code}` | `O#{pid}` | pid, text?, voiceKey?, photoKey?, color, createdAt (one per participant by key design) |
| History | `C#{code}` | `H#{version zero-padded to 6}` | fromId, toId, transferId, at, voiceKey? |

`code`: 8 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, crypto-random. `pid`: 8 chars same alphabet. Participant secret: 32 random bytes, base64url, stored only as SHA-256 hash.

Initial state at circle creation: STAR `{ownerId: hostId, state: held, version: 1, hop: 0}`.

---

## 6. Star state machine and transfer protocol (the heart of the project)

States: `held` (owner has it) and `in_flight` (thrown, waiting for catcher).

Use conditional writes or transactions. The P2 implementation uses transactional puts guarded by the previous metadata revision and the star conditions below. Each successful mutation increments the internal revision, independently of the star version. Guard any read with a version condition at write time.

Store the exit edge (left, right, top or bottom) on each flight. Enter from the opposite edge. Ask for microphone access only on explicit recording. Skipping or declining access permits a silent throw. Validate the sender owns the uploaded key. Set hasVoice from the optional key. Store the wish on the sender's ornament and associate it with this transfer only. Return a signed voiceUrl on catch or retry when present. Offer manual playback if needed. Preserve the key in history and clear flight fields on catch or recall. Silent throws never replay an earlier wish.

**Begin** requires the host, two or more participants and gathering status. Persist startedAt once under the META revision guard. Publish the same committed start twice, 180 ms apart. Apply the first received start immediately even during a snapshot read. Ignore duplicates. Further host calls return the same timestamp. No handoff before begin. Late joins reopen readiness until the host commits lighting.

**Throw** (owner, `held` to `in_flight`)
- Pre-check: recipient is `ANY` or an existing participant other than the thrower.
- UpdateItem on STAR
  - Condition: `ownerId = :me AND #state = :held`
  - Update: `SET #state = :flight, fromId = :me, toId = :to, transferId = :tid, edge = :edge, hasVoice = :hasVoice, thrownAt = :now, updatedAt = :now, version = version + :one`
- `transferId` is a fresh random id generated by the server.

**Catch** (`in_flight` to `held` with a new owner), use `TransactWriteItems` so the history row is atomic
- Update STAR
  - Condition: `#state = :flight AND transferId = :tid AND (toId = :me OR toId = :any) AND fromId <> :me`
  - Update: `SET ownerId = :me, #state = :held, lastTransferId = :tid, hop = hop + :one, updatedAt = :now, version = version + :one REMOVE toId, transferId, fromId, edge, hasVoice, voiceKey, spin, thrownAt`
- Put History row `H#{newVersion}`. The new version is not known before the update, so first Get the STAR version, then condition additionally on `version = :v` and write History `H#{v+1}`. Re-read on conditional failure. Surface infrastructure errors separately.
- **Idempotent retry:** if the condition fails, read STAR; if `ownerId = me AND lastTransferId = tid`, return success with `alreadyCaught: true`.
- Race: with `toId = ANY`, N simultaneous catchers produce exactly one winner; losers get `409` with the current star and the UI shows "Too late, someone caught it".

**Recall** (unblock a stuck flight)
- Allowed for the thrower (`fromId = me`) or the host, only when `in_flight` and the transferId matches. Returns ownership to `fromId`, bumps version.

**Rules**
- A thrown star waits until recall or circle expiry for an offline recipient ("sealed delivery"). When they reconnect, the snapshot shows `in_flight` to them and the arrival animation plays.
- Use `ReturnValuesOnConditionCheckFailure: ALL_OLD` on single-item conditional writes so the failing state can be returned without an extra read.
- Every successful transition bumps `version` by exactly 1. Clients ignore events with `version <= localVersion` and refetch the snapshot when they see a gap.

**Ornament and readiness**

- At creation and first catch, atomically mark the holder as contributed and initialize one ornament keyed by participant ID with their color. Resolve name and city through the participant. Later catches preserve that ornament. Only the current holder can update their own memory. Text, voice and photo are optional.
- Set readyAt once everyone has held the star. Guard against membership changes and clear readiness when a new participant joins before lighting. Publish circle.ready on transition to ready.

**Light** (host only)
- Commit status lit under revision, host and readiness checks with the star held. The host may explicitly set force to bypass readiness only. For immediate lighting set lightAt to serverNow + 4000 ms. For scheduled lighting lock the circle and store scheduledFor. EventBridge triggers the same four-second lead on delivery. The final three seconds show 3, 2, 1 using the offset clock and animation frames. Ignite from bottom to top at the deadline. Reserve film attempt 1 in the same write as lightAt. A deterministic Standard workflow waits five seconds before invoking the renderer.

---

## 7. HTTP API (API Gateway HTTP API to one Lambda with a router)

Auth: `Authorization: Bearer {pid}.{secret}`. Server loads participant `P#{pid}`, compares SHA-256(secret) with `tokenHash` (constant-time).
All responses are JSON and include `serverNow` (epoch ms). Errors: `{ "error": { "code": "...", "message": "..." }, "state"?: <snapshot> }`.

| Method + path | Auth | Body | Result |
|---|---|---|---|
| GET `/time` | no | | `{serverNow}` |
| POST `/circles` | no | `{name, city, circleName?}` | 201 `{code, participantId, token, serverNow}` |
| POST `/circles/{code}/join` | no | `{name, city}` | 201 `{participantId, token}`; 409 if full or lit |
| GET `/circles/{code}/state` | yes | | Snapshot (below) |
| POST `/circles/{code}/begin` | host | `{}` | `{startedAt}` or 403, 409 |
| POST `/circles/{code}/throw` | yes | `{to: pid or "ANY", edge, voiceKey?, spin?: number}` | `{transferId, version}` |
| POST `/circles/{code}/catch` | yes | `{transferId}` | `{version, alreadyCaught?, voiceUrl?}`; 409 with state if lost |
| POST `/circles/{code}/recall` | yes | `{transferId}` | `{version}` |
| POST `/circles/{code}/uploads` | yes | `{kind: "voice" or "photo", contentType}` | presigned POST `{url, fields, key}` |
| POST `/circles/{code}/ornaments` | yes | `{text?, voiceKey?, photoKey?, color}` | `{ornament}` |
| POST `/circles/{code}/light` | yes, host | `{at?,force?:true}` | `{lightAt}` |
| GET `/circles/{code}/film` | member | | status and 15-minute playback and download links once ready |
| POST `/circles/{code}/render` | host | `{}` | retry failed attempt only |
| GET `/circles/{code}/journey` | yes | | `{hops:[{fromId,toId,at}]}` (L3) |
| POST `/demo` | no | `{name, city}` | circle + human token + bot tokens (section 12) |

**Snapshot** = `{ circle:{code,name,status,startedAt?,filmStatus?,lightAt?,readyAt?,isDemo}, participants:[{id,name,city,color,isHost,isBot,contributed}], star:{ownerId,state,version,fromId?,toId?,transferId?,lastTransferId?,hop,edge?,hasVoice?,spin?}, ornaments:[{pid,text?,color,voiceUrl?,photoUrl?,createdAt}], serverNow }`.
`voiceUrl` and `photoUrl` are presigned GET URLs, 1 hour expiry. Never return tokens or hashes.

Validation with zod (schemas live in `shared/`). Name 1-24 chars, text up to 140 chars, city and country names 1–80 characters, optional region up to 80 characters, latitude ±90°, longitude ±180°. Reject control characters and angle brackets in location text. Optional `approximate` is boolean and optional `nearest` is a name of 1–80 characters. The server only checks shape and bounds.

Open the picker to load GeoNames cities1000 (172,450 places, 1,890,657 gzip bytes). Show loading and retry states. Search normalized city, region and country after 80 ms. Return up to eight results by exact name, prefix, word start and substring, with population breaking ties. When a place is missing, preserve the typed name and use a nearby selection for coordinates, region and country. Show “near” in member lists. The globe, ornaments and keepsake read the saved name.

---

## 8. Realtime protocol (AppSync Events)

- Namespace `circle`. One channel per circle: `/circle/{code}`. (AWS docs show paths both with and without a leading slash; the first infra task verifies which form the Amplify `events` client accepts and wraps it in ONE helper.)
- Auth: API key for connect and subscribe; IAM for publish (only the Lambda role has `appsync:EventPublish`). Publishing over HTTP: POST `https://{http-domain}/event` with `{channel, events:[<stringified JSON>]}`, SigV4-signed with service `appsync`. Max 5 events per batch.
- Envelope: `{ "type": string, "circle": code, "version"?: number, "at": serverEpochMs, "data": {...} }`

| type | data | version? |
|---|---|---|
| `circle.begun` | `{startedAt}` | no |
| `tree.scheduled` | `{scheduledFor}` | no |
| `film.started`, `film.ready`, `film.failed` | `{}`, refresh authenticated state | no |
| `participant.joined` | participant public fields | no |
| `star.thrown` | `{transferId, fromId, toId, edge, hasVoice, spin?}` | yes |
| `star.caught` | `{transferId, fromId, toId, hop}` (toId = catcher) | yes |
| `star.recalled` | `{transferId, ownerId}` | yes |
| `ornament.added` | ornament public fields (no signed URLs; clients refetch snapshot for media) | no |
| `circle.ready` | `{}` | no |
| `tree.countdown` | `{lightAt, serverNow}` | no |

Client rules:
1. On entering a circle: subscribe and buffer events, fetch a snapshot, then reconcile buffered events.
2. On reconnect, visibility and every 10 s during play (faster for visible guests waiting in the lobby): refetch snapshot and reconcile (publish can fail after a successful DB write; the database is the truth).
3. Version guard for star events as described in section 6.
4. Estimate clock offset to the server from `serverNow` in responses (median of the last 5 round-trip midpoint samples). All synchronized moments (the countdown) use `lightAt - offset`.

---

## 9. Media

- Voice: max 30 s, max 2 MB. Pick MIME at runtime with `MediaRecorder.isTypeSupported` (prefer `audio/mp4` on Safari, `audio/webm;codecs=opus` elsewhere). Store the content type.
- Photo: client resizes to max 1600 px on the long edge and re-encodes JPEG ~0.8 via canvas (this also strips EXIF/location). Max 1.5 MB.
- Upload: client asks `/uploads`, receives a presigned POST with `content-length-range` and content-type conditions, uploads directly to S3.
- Keys: `c/{code}/{pid}/{uuid}.{ext}`. Bucket: private, block public access, SSE-S3, CORS allowing GET/POST, lifecycle expiry 7 days.
- Playback on catch: the catch gesture is a user gesture, so audio may start (iOS requires a prior user gesture; unlock the AudioContext on the first tap anywhere).
- NO video or camera recording is saved. Hand tracking was removed. Show the shared film notice in the lobby and when contributing.

---

## 10. Frontend

Stack: React 18+, Vite, TypeScript, Tailwind, Zustand for state, react-router, three.js (plain, no react-three-fiber), `aws-amplify` (Events client only), `qrcode`, fonts via `@fontsource` (OFL: Cormorant Garamond for display, Inter for UI).

Routes: `/` home (Start a journey, Join with a code, Experience a demo), `/c/:code` circle, `/join/:code`, `/lab` (dev-only sandbox for the star engine), `/demo`.

Everyone shares one screen at `/c/:code`. Lobby until startedAt. The tree, progress and member marker follow server state. A bell sounds once per throw and an updated ornament sparkles. No gameplay tabs or page scrolling. Use safe areas, visible focus, 44px targets and reduced motion. After ignition show **See our route** and **Our film**. The globe auto-fits great-circle hops, supports drag, replay, pause, steps and overview.

Star UI states for the local participant:

| State | Condition | Experience |
|---|---|---|
| `watching` | not owner, nothing in flight to me | See the journey, who holds it, participant chips |
| `incoming` | `in_flight` and (toId = me or ANY) and fromId <> me | Star enters from the screen edge opposite the exit edge; hovers pulsing at the edge until caught |
| `holding` | ownerId = me, `held` | Star under finger; wish/voice/photo sheet; throw gesture |
| `outgoing` | fromId = me, `in_flight` | Star flies out; shows "Waiting for {name} to catch it"; recall button after 60 s |

Controls (touch is the primary and always-available input):
- **Throw:** flick the star toward an edge. Direction sets `spin`. Recipient chosen from a selector (or "Anyone") before the flick.
- **Catch:** tap-and-hold or swipe-in on the hovering star.
- Every gesture has a visible button alternative (accessibility, reliability).

**AWS panel:** a toggleable overlay (`?aws=1` or long-press the logo) listing the last 20 realtime events (type, star version, latency in ms between server `at` and receipt), the current owner and version, API round-trip times, and the region. It exists so the demo video visibly shows AWS working. It must look tasteful (small, monospace, translucent).

Visual and audio direction:
- Midnight-blue winter night, warm gold light, snow particles, glass ornaments faked with shaders and sprites (no heavy post-processing, no bloom passes on phones).
- Performance budget: 55+ fps on a mid-range Android phone; cap devicePixelRatio at 2; adaptive particle count that degrades automatically when frame time exceeds budget.
- All sound is synthesized with the Web Audio API (chimes, shimmer, whoosh, bell, crescendo). No external music or sample files, so no licensing risk.
- `prefers-reduced-motion`: fewer particles, no camera shake, no flashing; the lighting moment becomes a gentle fade.
- Haptics via `navigator.vibrate` where available (not iOS Safari; never depend on it).
- Supported: iOS Safari 17+, Chrome Android, current Chrome/Edge/Firefox desktop. Microphones require HTTPS (API Gateway supplies this, for local phone testing use the Vite basic-ssl plugin).

---

## 11. Security and privacy

- Participant tokens only in `Authorization` headers (no cookies), stored in `localStorage` per circle code.
- API Gateway stage throttling enabled (e.g. 20 req/s steady, 50 burst). Lambda validates everything with zod. Circle size cap 20. Content caps in section 9.
- Realtime API key can only connect and subscribe. Circle codes are 8 random chars, so channel names are unguessable capabilities. Known limitation (state it honestly in the README): anyone holding a code can listen to that circle's event stream; media is only reachable via short-lived signed URLs returned to authenticated participants.
- Locations are city-level only, chosen from the bundled list or approximated using a nearby place chosen by the participant. No GPS, no IP geolocation.
- Logs are structured JSON (route, circle, outcome, condition result, latency) with no tokens, names or text content.
- Never commit secrets, API keys, `web/public/config.json`, or `cdk.out`.
- Everything expires: DynamoDB TTL 7 days, S3 lifecycle 7 days.

---

## 12. Demo mode (a judge must experience it alone)

Home offers three options: **Start a journey - Join with a code - Experience a demo**.

`POST /demo` creates a circle with `startedAt` already set and flagged `isDemo` with the visitor as host plus 3 bot participants (Amma in Vijayawada, Priya in Bengaluru, Arjun in London, with scripted wishes). The server returns the human token and the bot tokens. The browser drives the bots by calling the same public API with bot tokens: when the star is thrown to a bot, the client waits 2.5 to 4 s, catches as the bot, adds its scripted ornament, then throws to the next participant. All state changes are real DynamoDB writes and real AppSync events. A persistent banner identifies the three simulated friends and offers QR pairing during the journey.

QR pairing: demo screen shows a QR to `/join/{code}`. A judge scanning it with a phone joins as a real participant and can throw the star from the phone into the laptop.

---

## 13. Testing strategy

- **Unit (vitest):** domain functions with mocked DynamoDB client (`aws-sdk-client-mock`), zod schemas, envelope version guard, clock-offset estimator.
- **Race test (`scripts/race-test.ts`, runs against the deployed stack):** create a circle with 5 participants, host throws to `ANY`, 25 concurrent catch calls from 4 participants (retries included). Assert exactly one ownership change, duplicate requests by the winner return alreadyCaught and other participants receive 409, `version` incremented exactly once, one History row, and that a retried winning catch returns `alreadyCaught: true`.
- **Realtime smoke (`scripts/smoke.ts`):** subscribe with the API key via WebSocket, trigger a throw, assert the event arrives within 2 s.
- **Manual device matrix** (recorded in each report): iPhone Safari, Android Chrome, laptop Chrome; two devices on different networks (mobile data plus Wi-Fi).

---

## 14. Configuration

- Frontend loads `/config.json` at runtime: `{apiUrl, eventsHttpUrl, eventsRealtimeUrl?, region, eventsApiKey}`. In production CDK deploys it with `Source.jsonData` next to the site. For local dev `npm run pull-config` writes `web/public/config.json` from CloudFormation outputs (git-ignored).
- Amplify Events client config shape (from AWS docs): `Amplify.configure({ API: { Events: { endpoint: '<https events endpoint ending in /event>', region, defaultAuthMode: 'apiKey', apiKey } } })`, then `events.connect(channelPath)`, `channel.subscribe({next, error})`, `channel.close()`.
- Lambda environment: `TABLE_NAME`, `MEDIA_BUCKET`, `EVENTS_HTTP_ENDPOINT`, `EVENTS_NAMESPACE=circle`, `STAGE`.

---

## 15. Conventions

- Small commits with real messages (`Added the catch transaction`). Commit after every working step, push often. Never force-push.
- Keep functions short; pure domain logic separate from AWS clients so it is testable.
- No scope growth. If something not in this spec seems necessary, write it under "Questions" in the report instead of building it.
- Every prompt ends with a REPORT (template in AGENTS.md). Save it to `docs/reports/Pn.md` and commit.

---

## 16. Definition of done per layer

**L1 done:** two real phones on different networks: A throws, B catches and hears the attached wish, a second silent throw works without microphone permission, ownership flips exactly once; double-catch race returns one winner; refreshing mid-flight keeps state; AWS panel shows versions changing; deployed over HTTPS.
**L2 done:** wishes/voice/photo become ornaments visible and playable by others; shared tree lights simultaneously on 3 devices (within about 150 ms by logged timestamps); judge-alone demo works on one laptop; README complete; video recorded.
**L3 done:** touch and buttons work without a camera, the globe plays near and far hops, and scheduled lighting works.
**L4 done:** automatic shared rendering (28–34 seconds for 2–8 people, at most 45 seconds for 20, voice excerpts with full wishes on ornaments) of the animated globe, ornaments, photos and optional voice wishes without camera footage produces a playable MP4 within about 2 minutes; failures show a friendly message and never break the circle.
