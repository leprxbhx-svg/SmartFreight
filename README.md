# SmartFreight

SmartFreight is a **front-end freight marketplace prototype** with two working workspaces:

- **Owner** — post freight, compare driver matches, confirm bookings and track shipments.
- **Driver** — register vehicles, set availability, apply for freight and advance deliveries through six tracking stages.

The app uses plain HTML, CSS and vanilla JavaScript. It has **no backend, no database service and no paid APIs**. All records and the signed-in session are stored in the browser's `localStorage` on the current device.

## Quick demo login

Open the sign-in page and use the ready demo accounts:

- **Owner:** `owner@smartfreight.demo` / `owner123`
- **Driver:** `driver@smartfreight.demo` / `driver123`

You can also register a new owner or driver account from `register.html`.

Because this is a browser prototype, the owner and driver share the same stored data in the same browser. That means freight posted by the owner is visible to the driver, and booking/shipment updates are visible when you switch accounts.

### Switch between Owner and Driver

Every dashboard has a **Switch to Driver / Switch to Owner** button (in the top bar and the sidebar). It instantly signs in as the ready demo account for the other role, so you can move between both sides of the marketplace from one browser without logging out or re-entering a password. The same freight, bookings and tracking updates stay visible on both sides.

## Run locally

Because this is a static site, you can serve the folder with any static file server:

```bash
npm start
```

This runs `npx serve .` and prints the local URL. Any static server also works:

```bash
npx http-server .
python -m http.server 8080
```

## Data storage

- Data key: `smartfreight.data.v1`
- Session key: `smartfreight.session.v1`
- Route cache key: `smartfreight.routecache.v1`

Data is **per browser and per device**. Clearing site data or using a different browser starts fresh.

## Features

- Easy owner/driver demo sign-in (no email verification).
- Owner/driver registration with simple browser-side passwords.
- Freight posting, matching scores, applications, booking confirmation and delivery tracking.
- Driver vehicle CRUD, availability toggles and return-load suggestions.
- Six shipment stages: requested → confirmed → assigned → picked up → in transit → delivered.
- Leaflet/OpenStreetMap tracking map and simulated positions.
- Responsive layouts for phone and desktop.

## Notes

- This is a front-end prototype, not a production marketplace.
- Data is not shared between different browsers/devices.
- No React, Angular, Firebase or paid API is used.

## Deploy to Vercel

Import the GitHub repository into Vercel and deploy with the default static settings. No environment variables, build command or serverless functions are required.
