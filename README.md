# SmartFreight

SmartFreight is a **front-end freight marketplace demo** with three workspaces:

- **Owner** — post freight, compare driver matches, confirm bookings and track shipments.
- **Driver** — register vehicles, set availability, apply for freight and advance deliveries through six tracking stages.
- **Administrator** — review users, freight, bookings and analytics, export CSV/JSON reports and reset the sample dataset.

The app uses plain HTML, CSS and vanilla JavaScript. It has **no backend, no Node server, no database service and no paid APIs**. All records and the signed-in session are stored in the browser's `localStorage` on the current device.

## Run locally

Because this is a static site, you can open `index.html` directly or serve the folder with any static file server. A convenient option:

```bash
npm start
```

This runs `npx serve .` and prints the local URL. If you prefer another static server, any of these work:

```bash
npx http-server .
python -m http.server 8080
```

> Use a real static server rather than `file://` if your browser blocks local scripts or storage.

## First administrator

1. Open `admin-setup.html`.
2. Create the first administrator account.
3. The setup page closes automatically once an administrator exists.
4. Sign in and open the admin console.

Owner and driver accounts register from `register.html`. The registration form only offers those two roles.

## Data storage

- Key: `smartfreight.data.v1`
- Session key: `smartfreight.session.v1`
- Route cache key: `smartfreight.routecache.v1`

Data is **per browser and per device**. Clearing site data or using a different browser starts a fresh sample dataset. There is no cross-device sync and no shared multi-user server.

Use **Admin → Reports → Export JSON** for a backup. The administrator can also reset the dataset from **Admin → Settings**; this restores the sample records and removes non-administrator accounts while keeping the current administrator signed in.

## Sample records

The starter dataset in `data/demo-data.js` provides fictional users, vehicles, freight, bookings, activities and notifications for the administrator's analytics and reports. Sample accounts use `.example` emails, have no password hash and **cannot sign in**.

Real owner/driver accounts start with an empty workspace and only see live marketplace records relevant to them. The administrator sees both the sample dataset and live records.

## Features

- Owner/driver registration and sign-in with hashed passwords stored in the browser.
- Role-based page guards and scoped data views.
- Freight posting, matching scores, applications, booking confirmation, driver assignment and six delivery stages.
- Driver vehicle CRUD, availability toggles and return-load suggestions.
- Freight tracking with Leaflet/OpenStreetMap maps and simulated positions.
- Administrator dashboards and Chart.js analytics.
- CSV exports, JSON backup and sample-data reset.
- Responsive layouts for phone and desktop.
- Lucide icons and burgundy premium styling.

## Project structure

```text
admin/                  administrator pages
business/               owner workspace pages
operator/               driver workspace pages
assets/                 vendor libraries and images
css/                    styles
data/demo-data.js       starter sample dataset
js/                     app logic and page scripts
pages/                  public auth/legal pages
index.html              public landing page
login.html              sign-in
register.html           owner/driver registration
admin-setup.html        first administrator setup
```

## Notes and limitations

- This is a front-end demonstration, not a production marketplace.
- Passwords are hashed in the browser, but browser storage is not a secure server-side identity store.
- Data is not shared between visitors or devices; each browser has its own copy.
- Distances, matching scores, revenue, fuel and CO₂ figures are illustrative decision aids, not verified measurements.
- Vehicle positions are simulated; no live GPS is used.
- Maps use OpenStreetMap/Leaflet and optionally the public OSRM demo routing service.
- No React, Angular, Firebase or paid API is used.

## Deploy to Vercel

Import the GitHub repository into Vercel and deploy with the default static settings. No environment variables, build command or serverless functions are required.
