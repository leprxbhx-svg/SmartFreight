# SmartFreight — Freight Matching & Urban Logistics Platform

SmartFreight is a working local freight marketplace that connects **owners** who need to move goods with **drivers** who have available vehicle capacity. It includes explainable freight matching, booking and delivery tracking, maps, driver earnings, and an administrator console with analytics and reports.

The application runs on a small **Node.js HTTP server with a SQLite database**. Accounts, freight requests, vehicles, bookings and activity are stored on the computer that runs the server. There is **no React, Angular, Firebase or paid API**.

> This is a localhost application, not a public production service. Passwords are hashed with scrypt and sessions use HttpOnly cookies, but the server is intended for use on one trusted machine.

---

## 1. Run the project

Requirements:

- Node.js 18 or later (tested on Node 20)
- A modern browser (Chrome, Edge or Firefox)
- Internet access for map tiles, the public OSRM routing service and web fonts

Install dependencies once:

```bash
cd C:\OpenCode\SmartFeright
npm install
```

Start the server:

```bash
npm start
```

Then open **http://127.0.0.1:8080/**.

The server binds to localhost only. Use `npm run dev` for the same start command during development.

### First-time administrator setup

There are **no demo accounts and no shared demo passwords**. The first administrator is created once:

1. Start the server.
2. Open **http://127.0.0.1:8080/admin-setup.html**.
3. Create the administrator account.

After an administrator exists, the setup page refuses to create another one. The route is closed automatically. Additional administrators can be promoted only by editing the database or extending the code.

### Registration

Public registration offers **Owner** and **Driver** accounts only.

- An **Owner** posts freight, compares vehicles, confirms one application and follows the shipment.
- A **Driver** adds vehicles, applies for freight, manages availability, assigns a driver and advances delivery stages.
- An **Administrator** reviews users, freight, vehicles, bookings, analytics, exports and the sample-data reset.

Passwords must be at least 8 characters and include a letter and a number.

### Optional environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | HTTP port |
| `SF_DB` | `server/smartfreight.db` | Path to the SQLite database file |

Example:

```powershell
$env:PORT=8090
npm start
```

### Data and reset behaviour

- The database file is **`server/smartfreight.db`**.
- The database is seeded with a **sample marketplace** for the administrator's analytics and reports: 5 sample users, 8 vehicles, 27 freight records, 18 bookings, activity and notifications.
- Sample records are **hidden from real owners and drivers**. A newly registered owner or driver starts with an empty workspace and sees only live marketplace activity.
- Sample users cannot sign in: they have no password or password hash and their `.example` addresses are retained only as reporting data.
- **Admin → Settings → Reset all data** restores the sample dataset and **deletes all registered owner and driver accounts and their sessions**. The signed-in administrator is preserved.
- Export a JSON backup before resetting if you need to keep live records.

---

## 2. Pages

### Public
- `index.html` — landing page, workflow and features
- `login.html` — email/password sign-in
- `register.html` — owner or driver registration
- `admin-setup.html` — one-time first administrator creation
- `about.html` — product story, matching method, scope and limitations
- `contact.html` — public contact form stored in the local database

### Owner workspace (`business/`)
- `dashboard.html` — overview, KPIs, recent freight and bookings
- `create-freight.html` — validated freight request form with route preview
- `shipments.html` — freight list, search, status filters and cancellation
- `providers.html` — driver directory and fleet comparison
- `matching.html` — ranked vehicle matches, score breakdown and driver invitations
- `tracking.html` — stage-by-stage booking tracking and simulated map
- `bookings.html` — applications, confirmations and booking history
- `profile.html` — owner profile, contact details and preferences

### Driver workspace (`operator/`)
- `dashboard.html` — fleet and booking overview
- `vehicles.html` — vehicle CRUD, capacity, availability and documents
- `available-freight.html` — open freight board and applications
- `matching.html` — rank open freight against a selected fleet vehicle
- `bookings.html` — applications and confirmed bookings
- `deliveries.html` — assign a driver and advance pickup → transit → delivery
- `earnings.html` — completed revenue, pipeline and route performance
- `profile.html` — driver profile and fleet summary

### Administrator console (`admin/`)
- `dashboard.html` — platform KPIs, charts, moderation queue and activity
- `users.html` — user search, role/status filters, details and deactivation
- `freight.html` — all freight, filters, details and moderation cancellation
- `vehicles.html` — fleet inventory, filters and availability control
- `bookings.html` — all bookings, lifecycle details and audited cancellation
- `analytics.html` — five charts plus sustainability estimates and assumptions
- `reports.html` — CSV exports, JSON backup, printable summary and activity log
- `settings.html` — sample-data reset, export, route cache, profile and password

Internal role keys and URLs remain `business` and `operator`; the visible labels are **Owner** and **Driver**.

---

## 3. End-to-end workflow

Create the administrator first, then register one owner and one driver in separate browser profiles or sign out between sessions.

1. **Owner** registers and posts a freight request under **Create Freight**.
2. The new request appears under **My Shipments** and **Freight Matching**.
3. **Driver** registers, adds at least one available vehicle under **My Vehicles**, then opens **Available Freight** or **Smart Matching**.
4. The driver applies to the owner's freight. A booking is created with status **requested**.
5. The **owner** opens **Booking History → Requests**, reviews the application and confirms it. Competing applications are declined automatically and the freight becomes booked.
6. The **driver** opens **Delivery Management**, assigns a driver, then advances the booking through **Picked Up → In Transit → Delivered**.
7. The **owner** follows the same booking on **Tracking**: Booking Requested → Confirmed → Vehicle Assigned → Picked Up → In Transit → Delivered.
8. The **administrator** can see the live records in **Freight**, **Bookings**, **Analytics**, **Reports** and the activity log.
9. **Admin → Settings → Reset all data** restores the sample dataset and removes the registered owner/driver accounts.

Notes:

- A booking can only be cancelled before pickup. Administrators can cancel a booked freight or booking with an audited reason.
- Confirming one application automatically declines the other applications for that freight.
- Delivery stages cannot be skipped, and an under-capacity or unavailable vehicle cannot be booked.
- Real owners and drivers do not see sample records; only their own data and live marketplace records are scoped to them.

---

## 4. Freight matching method

Each vehicle is scored out of **100** against a freight request:

| Factor | Weight | What is measured |
| --- | --- | --- |
| Capacity fit | 35 | Vehicle capacity relative to freight weight. Under-capacity vehicles are rejected outright. |
| Vehicle type | 25 | Match between the requested vehicle type and the vehicle. |
| Route compatibility | 20 | Whether the vehicle's city/route aligns with the pickup and delivery cities. |
| Availability | 20 | Whether the vehicle is available and not committed to another active booking. |

Bands:

| Score | Label |
| --- | --- |
| 85–100 | **Excellent** |
| 70–84 | **Good** |
| 50–69 | **Possible** |
| below 50 | **Not suitable** |

Safety and integrity rules:

- A vehicle whose capacity is below the freight weight is never matched, regardless of other factors.
- A vehicle already committed to an active booking is shown for context but capped at **Possible** and cannot be booked again.
- The same freight and vehicle cannot be booked twice.
- “Return load” suggestions only indicate **geographic compatibility**; they are not guaranteed backhauls and do not claim live availability.
- Scores are a transparent heuristic, not a machine-learning model.

---

## 5. Booking and tracking lifecycle

```
Booking Requested → Confirmed → Vehicle Assigned → Picked Up → In Transit → Delivered
```

- The driver applies to a freight, creating a **requested** application.
- The owner confirms one application; the booking becomes **confirmed** and competing applications are declined.
- The driver assigns a driver; the booking becomes **vehicle assigned**.
- The driver advances pickup, transit and delivery in order.
- Cancellation is permitted only before pickup (administrator cancellations are recorded with a reason).

Tracking maps use Leaflet and OpenStreetMap. When the public OSRM routing service returns a route, the page labels it as an OSRM road route. When it does not, the page clearly labels the line as a **straight-line estimate**. Vehicle movement along a route is a **simulation** and is labelled as such — it is not live GPS.

Reference cities: Coimbatore, Chennai, Bengaluru, Madurai and Salem.

---

## 6. Analytics and sustainability assumptions

Analytics are computed from the records currently stored in SQLite. They are planning estimates, not verified operational or environmental results.

Sustainability estimates use these explicit assumptions:

- Diesel consumption: **0.28 L/km**
- Diesel CO₂ emission factor: **2.68 kg CO₂ per litre**
- Empty trips avoided are counted as **confirmed return-load matches**
- Monthly views assume a **30-day utilisation window** for utilisation percentages

All analytics pages state these assumptions alongside the figures. “CO₂ avoided” is an estimate derived from avoided empty trips, not a measured value.

---

## 7. Data, authentication and API

### Storage model

- All persistent state is stored in SQLite (`server/smartfreight.db`).
- The database has a `state` table containing the JSON document and a `sessions` table containing hashed session tokens.
- The browser keeps a synchronous in-memory cache hydrated from `GET /api/bootstrap`.
- Writes are applied optimistically in the cache, queued and sent to `POST /api/mutate` in atomic batches.
- Passwords are hashed with Node's **scrypt**. Session cookies are **HttpOnly**, `SameSite=Lax`, and expire after 24 hours by default, or 30 days with “remember me”.

### Main API routes

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Server and database health |
| `GET` | `/api/bootstrap` | Session user, setup state and scoped data |
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/register` | Register an owner or driver |
| `POST` | `/api/auth/admin-setup` | Create the first administrator only |
| `POST` | `/api/auth/logout` | Destroy the session |
| `PATCH` | `/api/auth/profile` | Update the signed-in profile |
| `POST` | `/api/auth/password` | Change the signed-in password |
| `POST` | `/api/contact` | Public contact form |
| `POST` | `/api/mutate` | Authenticated atomic data mutations |
| `POST` | `/api/admin/reset` | Restore sample data and remove registered accounts |

### Backups

The administrator can export CSV reports and a JSON snapshot from **Admin → Reports**. The JSON snapshot contains the scoped platform data, not password hashes. For a complete database backup, stop the server and copy `server/smartfreight.db` (and the adjacent `-wal`/`-shm` files while the server is running).

---

## 8. Tech stack and structure

- HTML5, CSS3 (custom properties, responsive layouts), vanilla JavaScript (classic scripts, `SF` global namespace)
- Node.js `http` server with `better-sqlite3`
- scrypt password hashing and HttpOnly cookie sessions
- Leaflet + OpenStreetMap tiles
- Chart.js for analytics charts
- Lucide icons
- Vendored front-end libraries in `assets/vendor/`

```
SmartFeright/
├── index.html, login.html, register.html, admin-setup.html, about.html, contact.html
├── business/        # 8 owner dashboard pages
├── operator/        # 8 driver dashboard pages
├── admin/           # 8 administrator pages
├── css/             # style.css, dashboard.css, responsive.css
├── js/              # API client, storage cache, auth, matching, bookings, maps, analytics, UI
│   └── pages/       # one script per dashboard page + shared common.js
├── server/
│   ├── index.js     # HTTP server, SQLite state, auth and mutations
│   └── smartfreight.db
├── data/demo-data.js # Node-loadable sample dataset
├── assets/          # vendor libraries, icons
├── tools/generate-pages.js
└── README.md
```

To regenerate the dashboard HTML shells after editing the page manifest:

```bash
node tools/generate-pages.js
```

---

## 9. Known limitations

- The server is designed for **localhost** use, not public deployment. There is no TLS, rate limiting, email verification or password-recovery email.
- Map tiles, fonts and OSRM routing require internet access; straight-line estimates are labelled.
- There is no real payment, invoicing, GST, insurance, e-way bill or document verification.
- Vehicle positions are simulated, not live GPS.
- Matching is a transparent heuristic, not a production optimisation or ML model.
- Analytics and CO₂ figures are estimates based on stated assumptions.
- CSV and JSON exports are generated client-side from the scoped data available to the signed-in user.
