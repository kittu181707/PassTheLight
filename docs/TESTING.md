# P11 city verification

Use `node scripts/build-cities.mjs` to compare three archives. For an offline rebuild pass a directory holding all three ZIPs, countryInfo.txt and admin1CodesASCII.txt. The checked-in asset uses GeoNames cities1000 (172,450 places, 1,890,657 gzip bytes). Upstream counts can change.

Run `npm test` for ranking, normalization, validation, approximate locations and existing snapshots. Run `npm run check:layout` for six touch viewports including a held download, failure and Retry, eight results, keyboard selection and a missing place. With the production build in Chrome, enable 4× CPU and Slow 4G, open the picker with a cold cache and search for Tenali Andhra. Separate time to first result from warm worker time and DOM updates.

Use three synthetic participants to check Mumbai, Pippara and a made-up village near Tenali. Reload each lobby, check the names and make two passes. Do not light a live tree for city tests. To inspect the route, override the returned snapshot in the test browser only, setting status to lit and lightAt in the past. Block lighting and render requests. Use real journey data.

# P10 verification

Run npm run typecheck, npm test, npm run lint, npm run build and npm run check:layout. Set CHROME_PATH if Chrome is installed elsewhere. The layout script starts its own local Vite server, blocks microphone capture, and supplies mock API responses. The dev fixture is /lab/layout with a phase hash such as #stage20. Test touch centers and target sizes, page overflow, film controls, route replay and a throttled frame sample.

After an approved deployment use npm run pull-config, npm run smoke -- --production and npm run race-test. Confirm one catch and history row and a final 20-person snapshot. Never log tokens, codes or temporary media links.

For live tests use disposable circles with synthetic data. Every lighting including a demo incurs render charges. Check synchronized entry, a reload mid-flight, the throw bell, Anyone contention, recovery, the three countdown beats and route zoom. Verify one execution per lighting, inspect Lambda duration and peak memory and decode downloads. Use the P10 report to distinguish measured cases from follow-up work.

On physical phones check iOS Safari and Android touch, audio unlock, soft keyboards, landscape, reduced motion, real cellular latency, and the long-session film link refresh. Verify expiry separately after seven days.
