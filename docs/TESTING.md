# Combined testing session

Reserve 60 minutes after the build. This is a proposed time box. Record failures and any work that needs a second session. Keep AWS disconnected until the live checks start.

| Minutes | Checks                                                                                                                                                                                                                         |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0–10    | Run the local test suite, type checks, lint and builds. Review the homepage, keyboard navigation, small screens and reduced motion.                                                                                            |
| 10–20   | Verify the target account and region. Deploy the combined build once. Check HTTPS, configuration, deep links and production smoke checks.                                                                                      |
| 20–30   | Create a circle on a laptop. Join by phone QR and by code using separate profiles. Check both lists within one second, refresh, go offline and reconnect. Inspect participant.joined using ?aws=1 or hold the logo for 700 ms. |
| 30–45   | Test touch and button controls on two networks, silent and voiced transfers, media playback, wrong recipients, recall, refresh in flight and a competing catch. Check the owner and version before and after each pass.        |
| 45–55   | Verify the completed celebration features on multiple devices, including accessibility fallbacks, host controls, synchronized timing and the solo demo.                                                                        |
| 55–60   | Capture evidence, close active circles to stop polling, check for remaining debug endpoints and log out of temporary CLI credentials.                                                                                          |

Use synthetic media for testing. Keep tokens and private URLs out of recordings and reports. During active development, npm run dev stays disconnected. To opt into a local AWS integration run, refresh the ignored config and set VITE_CONNECT_AWS=true only for that process. Production builds load their runtime configuration automatically.

### P4 scene checks

During the local block, open /lab on the disconnected dev server. Check all four throws, arrivals, catches, tier and tint controls, quality changes, mute, every cue and the quiet reduced-motion scene. Check the home fallback with WebGL unavailable. Inspect the quality log in ?aws=1. Record sustained FPS on a midrange phone (target at least 55) and desktop Chrome with 4× CPU throttling. Compare heap and GPU allocations after warmup and 200 hold, throw, arrive and catch cycles, then unmount. Capture any growth and context restoration issues. Run these offline alongside the other checks and record unfinished items if the time box expires.

### P5 two-phone script for the live block

1. After the combined deployment, use the same HTTPS site on phone A over Wi-Fi and phone B over mobile data. Open the diagnostics panel by holding the logo. Use test names and a synthetic wish. Keep invitations, codes and signed URLs out of public footage.
2. A creates a circle. B scans the QR code. Check the roster and enable Begin the journey on A when B appears. Verify only A can throw.
3. On A record, stop, preview and attach a short wish. Select B and flick right. B should see the star enter from the left. Immediately hold to catch. Time release to the ownership change on both screens, aiming for under two seconds. Record the measured latency and versions for star.thrown at N and star.caught at N+1 on each device. Check the single new hop and B’s ornament in the authenticated state.
4. B plays the message and refreshes. Check playback is recoverable and ownership unchanged. Return the star using Throw without recording. Refresh A mid-flight. Catch via the button and double tap it. Verify a single transition and no previous audio. Repeat with microphone permission declined and a discarded draft.
5. Take B offline, send from A and reconnect B. Confirm arrival and swipe to catch. On another pass leave the star waiting, reload the sender at 45 seconds and check recall becomes available at 60 seconds from the throw. Recall and verify the original sender holds it again.
6. Add a third profile C. Throw to Anyone and have B and C catch simultaneously. Expect one winner, one Too late message, one history entry and consecutive versions. Compare the observer trail with the actual passes. Repeat with a narrow screen and reduced motion.
7. Save a roughly 20-second two-screen clip with consent. Record failures separately. Close the circles after the session to end client polling.

### Part 2 · Ritual and guided demo

- In the disconnected block, inspect /lab/tree at phone and laptop dimensions. Try reduced motion and two lighting cycles. Check that the tree, star and decorations remain aligned.
- In a connected circle edit an ornament. Check that only the holder can save. Confirm text, color, photo and optional voice in another participant’s viewer. Verify long edge at most 1600 px, JPEG at most 1.5 MB and absence of location metadata. Check draft cancellation, permission denial, upload failure and retry.
- Use three devices with ?aws=1. Verify the host has no lighting control while a friend has yet to hold the star or during a flight. Check late join, then complete every turn. Start the countdown once. Record each device’s lighting frame offset and compare the visible frames in a single camera shot. Target a spread of at most 150 ms. Frame offsets depend on estimated clocks and do not independently prove display sync. Reload during countdown and after lighting. Confirm the final tree remains available and no further throws are allowed.
- Run the guided demo alone through all three simulated participants. Check their wishes, the visible disclosure and return pass. Repeat with Pair phone and a real catch. Verify bot credentials do not appear in the public snapshot, events or invitation. Keep the original host tab open.
- Capture the actual demonstration using [the storyboard](WALKTHROUGH.md) after the checks. Reserve a separate recording block if needed.

### Part 3 · Camera, globe and scheduled lighting

- With AWS disconnected, use /lab to try a palm throw. Verify that no camera opens until requested. Check permission denial, a slow model download, hand loss, a second hand, a fast sweep, backgrounding and immediate switch to touch. Verify the camera indicator turns off and inspect network payloads for absence of frames and landmarks.
- With two devices, try an open palm catch, then a touch return. Confirm one ownership transition per throw, and verify the controls remain usable without a camera. Check mobile Safari, Android Chrome and desktop.
- Compare globe routes to the authenticated journey. Check repeated cities, an ocean crossing, drag, arrow keys, replay, reduced motion, and a pass arriving while viewing the globe.
- During the live block, start a separate ready circle early enough for a scheduled lighting at least five minutes later. Check non-host denial, times in the past and beyond expiry, a final confirmation from the host, and local display in two time zones. Verify one schedule, the advance AppSync reminder and automatic schedule deletion. Confirm a refresh preserves the target and late clients show the lit tree. Compare actual frames across devices. Confirm immediate lighting still works in another circle.

### Part 4 · Private film

- Run the queued storyboard and access cases with the local suite. Before using AWS, review film-layer size, Lambda quotas and expected render charges.
- Use consenting test participants and staged media. Check pre-lighting and non-host denial, missing agreement and repeated clicks. Confirm there is only one execution and that state input excludes tokens and media.
- Time a representative render from request to download readiness. Target roughly two minutes. Record Lambda duration, memory and errors. Confirm failure leaves the tree usable. Reopen the same circle while rendering.
- Review the opening, passes, glass ornaments, full portraits, long names, supported scripts, voice waveform and lighting sequence. Check the mix using headphones. Include silent holders, a 30-second wish, WebM Opus, Safari MP4, repeated cities, portrait and landscape photos. Check for missing glyphs and clipped speech.
- Verify H.264/AAC playback, seeking and MP4 downloads in phone and desktop browsers. Verify anonymous S3 denial, expired links, new links, and a different circle’s isolation. Keep signed links, personal media and credentials out of recordings.
