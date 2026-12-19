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
