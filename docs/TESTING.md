# Testing

Use Node 24, npm and Chrome. Set CHROME_PATH if the browser is installed outside a standard path.

```sh
npm run typecheck
npm test
npm run lint
npm run build
npm run check:layout
```

The layout check runs a local Vite server with synthetic participants and fixture responses. It blocks microphone capture. It checks document and panel overflow, visible bounds, HUD placement, tree edges, star transparency and touch targets. It also exercises picker retry, keyboard selection and nearby places. The screenshots in `docs/screens/p12/` are local review artifacts. Set LAYOUT_WORKERS=1 on slower machines.

For visual checks open `/lab/layout#holding` in development. Other fixtures include `memory`, `incoming`, `stage20`, `guest-ready`, `host-ready`, `countdown`, `lit`, `route-near`, `route-far`, `generating` and `ready`. Inspect soft keyboard behavior, assistive technology and reduced motion on physical devices separately.

## Connected checks

After deployment run `npm run pull-config`, `npm run smoke -- --production` and `npm run race-test`. The race needs DynamoDB read permission and creates a temporary circle. It races 25 requests from four catchers, checks ownership, event order and a single history entry, then fills the circle to 20. Keep participant tokens, invitation codes and signed media URLs private.

Use synthetic names and disposable circles. Test the picker with Mumbai, Pippara and an unlisted village near Tenali. Reload to verify persisted names. Confirm that Begin moves all sessions into the scene, that one recipient wins a catch and that the lighting button only appears for the host after everyone has held the star. A live lighting automatically starts a billable render. Use local fixtures for countdown, route and film checks when renders are out of scope.
