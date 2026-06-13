# ThriftCycle

ThriftCycle is a Goodwill operations demo for George Hacks 2026. The app supports production-station classification, Goodwill-style tag metadata, Gaylord/container tracking, route recommendations, and a manager dashboard for pickup, staffing, revenue, and diversion signals.

Demo domain: https://thriftcycle.tech

## Development

```bash
npm install
npm run dev
```

The frontend still runs as a browser-first demo, but `src/services/dataService.ts`
now supports an optional API path when `VITE_API_BASE_URL` is set. If the backend
is unavailable or does not expose the expected endpoints yet, the app falls back
to the local mock fixtures.

In backend-connected mode, the production station now creates a same-origin
iPhone capture session automatically. The desktop station shows a QR code,
`/capture/<session_id>?token=...` renders the mobile camera companion, and live
captures are promoted into the queue without leaving the existing station flow.

## Production Build

The production deployment should stay on the apex site and talk to the backend
through the same-origin `/api` path:

```bash
VITE_API_BASE_URL=/api npm run build
```

If `VITE_API_BASE_URL` is omitted, the built bundle stays mock-first by design.

## Mobile Capture Notes

- The mobile companion expects HTTPS so iPhone Safari can grant camera access.
- Live beam uploads lightweight preview frames; the shutter sends a higher
  quality still into the station queue.
- The phone route still uses the frontend-bundled demo API key through
  `dataService.ts`; there is no separate phone-login layer in the shipped repo.

## Verification

```bash
npm run lint
npm run build
```
